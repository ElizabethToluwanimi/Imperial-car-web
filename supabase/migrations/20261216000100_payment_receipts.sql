-- =========================================================
-- LNK Imperial Logistics: payment receipts and pickup receipts
-- 1. Customers must upload their transfer receipt before a payment is reported.
-- 2. Staff confirm the payment; the system issues a booking receipt with a pickup code.
-- 3. At the office, staff verify the pickup code and hand over the car.
-- Safe to run more than once.
-- =========================================================

-- New booking fields
alter table public.bookings add column if not exists receipt_path text check (char_length(receipt_path) <= 300);
alter table public.bookings add column if not exists amount_paid_kobo bigint check (amount_paid_kobo is null or amount_paid_kobo between 0 and 100000000000);
alter table public.bookings add column if not exists pickup_code text;
alter table public.bookings add column if not exists receipt_issued_at timestamptz;
create unique index if not exists bookings_pickup_code_key on public.bookings (pickup_code) where pickup_code is not null;

-- Private storage for customers' transfer receipts (images or PDF, max 5 MB)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-receipts', 'payment-receipts', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- A receipt may only be uploaded into the folder of a booking that is waiting for payment.
-- File names look like: LNK-261216-AB12C/1734300000000.jpg
create or replace function public.receipt_upload_allowed(p_name text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.bookings
     where reference = split_part(p_name, '/', 1)
       and service_type = 'vehicle-hiring'
       and payment_status in ('awaiting_payment', 'payment_submitted', 'failed')
       and status not in ('cancelled', 'completed')
  ) and p_name ~ '^LNK-[A-Z0-9-]{4,40}/[0-9]{10,16}\.(jpg|jpeg|png|webp|heic|heif|pdf)$';
$$;
revoke all on function public.receipt_upload_allowed(text) from public;
grant execute on function public.receipt_upload_allowed(text) to anon, authenticated;

drop policy if exists "customers upload payment receipts" on storage.objects;
create policy "customers upload payment receipts" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'payment-receipts' and public.receipt_upload_allowed(name));
drop policy if exists "admins read payment receipts" on storage.objects;
create policy "admins read payment receipts" on storage.objects for select to authenticated
  using (bucket_id = 'payment-receipts' and public.is_admin());
drop policy if exists "admins delete payment receipts" on storage.objects;
create policy "admins delete payment receipts" on storage.objects for delete to authenticated
  using (bucket_id = 'payment-receipts' and public.is_admin());

-- Customer reports a transfer: needs the booking reference, the booking phone number AND an uploaded receipt.
-- It only flags the booking for staff to check; it never marks anything as paid.
drop function if exists public.report_bank_transfer(text, text, text);
create or replace function public.report_bank_transfer(p_reference text, p_phone text, p_payer_name text, p_receipt_path text, p_amount_naira numeric default null)
returns jsonb
language plpgsql volatile security definer set search_path = public
as $$
declare v_id uuid; v_status text; v_ref text := upper(btrim(coalesce(p_reference, '')));
        v_payer text := nullif(btrim(coalesce(p_payer_name, '')), ''); v_path text := btrim(coalesce(p_receipt_path, ''));
begin
  if v_payer is null or char_length(v_payer) < 2 or char_length(v_payer) > 120 then
    raise exception 'Please enter the name on the account you paid from.' using errcode = '22023'; end if;
  if p_amount_naira is not null and (p_amount_naira < 1000 or p_amount_naira > 50000000) then
    raise exception 'Please enter the amount you transferred.' using errcode = '22023'; end if;
  select id, payment_status into v_id, v_status from public.bookings
   where reference = v_ref and phone = public.normalise_ng_phone(btrim(coalesce(p_phone, '')))
     and service_type = 'vehicle-hiring' and status not in ('cancelled', 'completed');
  if v_id is null then raise exception 'We could not find that booking. Please check the reference and phone number.' using errcode = '22023'; end if;
  if v_status = 'paid' then return jsonb_build_object('payment_status', 'paid'); end if;
  if v_status not in ('awaiting_payment', 'payment_submitted', 'failed') then
    raise exception 'This booking is not waiting for a payment. Please contact us.' using errcode = '22023'; end if;
  if split_part(v_path, '/', 1) <> v_ref or not exists (select 1 from storage.objects where bucket_id = 'payment-receipts' and name = v_path) then
    raise exception 'Please upload your payment receipt first.' using errcode = '22023'; end if;
  update public.bookings
     set payment_status = 'payment_submitted', payer_name = v_payer, payment_reported_at = now(), receipt_path = v_path,
         amount_paid_kobo = case when p_amount_naira is null then amount_paid_kobo else round(p_amount_naira * 100) end
   where id = v_id;
  return jsonb_build_object('payment_status', 'payment_submitted');
end $$;
revoke all on function public.report_bank_transfer(text, text, text, text, numeric) from public;
grant execute on function public.report_bank_transfer(text, text, text, text, numeric) to anon, authenticated;

-- Staff confirm a payment (after checking the bank app). Issues the pickup code. Admins only.
create or replace function public.admin_confirm_payment(p_booking_id uuid, p_amount_naira numeric default null)
returns public.bookings
language plpgsql volatile security definer set search_path = public
as $$
declare b public.bookings; v_code text; v_try int := 0;
begin
  if not public.is_admin() then raise exception 'Only staff can confirm payments.' using errcode = '42501'; end if;
  select * into b from public.bookings where id = p_booking_id for update;
  if not found then raise exception 'Booking not found.' using errcode = '22023'; end if;
  if b.status = 'cancelled' then raise exception 'This booking was cancelled.' using errcode = '22023'; end if;
  if p_amount_naira is not null and p_amount_naira <= 0 then raise exception 'Enter a valid amount.' using errcode = '22023'; end if;
  v_code := b.pickup_code;
  while v_code is null loop
    v_try := v_try + 1;
    -- 6 characters without look-alikes (no 0/O, 1/I/L)
    select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '') into v_code from generate_series(1, 6);
    if exists (select 1 from public.bookings where pickup_code = v_code) then v_code := null; end if;
    if v_try > 20 then raise exception 'Could not create a pickup code, please try again.'; end if;
  end loop;
  update public.bookings
     set payment_status = 'paid',
         status = case when status in ('on_hire', 'completed') then status else 'confirmed' end,
         payment_confirmed_at = coalesce(payment_confirmed_at, now()),
         quoted_amount_kobo = coalesce(round(p_amount_naira * 100)::bigint, quoted_amount_kobo, amount_paid_kobo),
         pickup_code = v_code,
         receipt_issued_at = coalesce(receipt_issued_at, now())
   where id = b.id
  returning * into b;
  return b;
end $$;
revoke all on function public.admin_confirm_payment(uuid, numeric) from public;
grant execute on function public.admin_confirm_payment(uuid, numeric) to authenticated;

-- The customer's booking receipt (the page they show at the office). Needs the reference AND the pickup code.
create or replace function public.get_booking_receipt(p_reference text, p_code text)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'reference', reference, 'pickup_code', pickup_code, 'full_name', full_name, 'phone', phone,
    'vehicle_category', vehicle_category, 'notes', notes, 'pickup_location', pickup_location, 'destination', destination,
    'preferred_date', preferred_date, 'preferred_time', preferred_time, 'return_date', return_date, 'passengers', passengers,
    'driver_required', driver_required, 'amount_kobo', coalesce(quoted_amount_kobo, amount_paid_kobo), 'payer_name', payer_name,
    'paid_at', payment_confirmed_at, 'issued_at', receipt_issued_at, 'status', status)
  from public.bookings
  where reference = upper(btrim(coalesce(p_reference, ''))) and pickup_code = upper(btrim(coalesce(p_code, '')))
    and payment_status = 'paid' and status <> 'cancelled'
  limit 1;
$$;
revoke all on function public.get_booking_receipt(text, text) from public;
grant execute on function public.get_booking_receipt(text, text) to anon, authenticated;
