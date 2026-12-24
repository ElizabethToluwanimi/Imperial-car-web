-- LNK Imperial Logistics: full database setup. Copy ALL of this, paste it in Supabase SQL Editor (New query), then Run.
-- Safe to run more than once.
-- =====================================================================
-- LNK Imperial Logistics Ltd — database schema, security and functions
-- Run in Supabase: SQL Editor (or `supabase db push`).
-- =====================================================================
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- Administrator profiles (linked to Supabase Auth users)
-- ---------------------------------------------------------------------
create table if not exists public.admin_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  role text not null default 'admin' check (role in ('owner', 'admin', 'staff')),
  created_at timestamptz not null default now()
);

-- Is the current request made by a signed-in administrator?
create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.admin_profiles where id = auth.uid());
$$;

create or replace function public.is_owner()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.admin_profiles where id = auth.uid() and role in ('owner', 'admin'));
$$;

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- Unambiguous characters only (no 0/O, 1/I/L)
create or replace function public.generate_reference(prefix text)
returns text language plpgsql volatile set search_path = public, extensions
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  bytes bytea := gen_random_bytes(5);
  suffix text := '';
  i int;
begin
  for i in 0..4 loop
    suffix := suffix || substr(alphabet, (get_byte(bytes, i) % length(alphabet)) + 1, 1);
  end loop;
  return prefix || '-' || to_char(now() at time zone 'Africa/Lagos', 'YYMMDD') || '-' || suffix;
end $$;

create or replace function public.normalise_ng_phone(p text)
returns text language sql immutable as $$
  select regexp_replace(coalesce(p, ''), '[\s\-().]', '', 'g');
$$;

create or replace function public.valid_ng_phone(p text)
returns boolean language sql immutable as $$
  select public.normalise_ng_phone(p) ~ '^(0[1-9][0-9]{9}|\+?234[1-9][0-9]{9})$';
$$;

-- ---------------------------------------------------------------------
-- Bookings
-- ---------------------------------------------------------------------
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  service_type text not null check (service_type in ('vehicle-hiring', 'freight-logistics', 'car-detailing', 'supply-chain', 'general')),
  status text not null default 'new' check (status in ('new', 'under_review', 'confirmed', 'on_hire', 'completed', 'cancelled')),
  full_name text not null check (char_length(full_name) between 2 and 120),
  phone text not null check (char_length(phone) between 7 and 20),
  email text check (email is null or char_length(email) <= 160),
  vehicle_category text check (char_length(vehicle_category) <= 80),
  company_name text check (char_length(company_name) <= 160),
  enquiry_category text check (char_length(enquiry_category) <= 120),
  detailing_package text check (char_length(detailing_package) <= 120),
  vehicle_details text check (char_length(vehicle_details) <= 160),
  pickup_location text check (char_length(pickup_location) <= 240),
  destination text check (char_length(destination) <= 240),
  goods_description text check (char_length(goods_description) <= 2000),
  preferred_date date,
  preferred_time time,
  return_date date,
  passengers smallint check (passengers between 1 and 60),
  driver_required text check (driver_required in ('Yes', 'No', 'Not sure')),
  notes text check (char_length(notes) <= 2000),
  response_method text not null default 'Phone call' check (response_method in ('Phone call', 'WhatsApp', 'Email')),
  source_page text check (char_length(source_page) <= 200),
  -- staff-only fields
  admin_notes text,
  quoted_amount_kobo bigint check (quoted_amount_kobo is null or quoted_amount_kobo > 0),
  payment_status text not null default 'not_required' check (payment_status in ('not_required', 'awaiting_payment', 'payment_submitted', 'paid', 'failed', 'refunded')),
  -- bank transfer: customer says "I've paid", staff check the bank app, then confirm
  payment_method text check (payment_method in ('bank_transfer', 'paystack')),
  payer_name text check (char_length(payer_name) <= 120),
  payment_reported_at timestamptz,
  payment_confirmed_at timestamptz,
  confirmation_email_sent_at timestamptz,
  -- hire tracking: which actual car and driver went out, and when it came back
  assigned_vehicle text check (char_length(assigned_vehicle) <= 120),
  driver_name text check (char_length(driver_name) <= 120),
  driver_phone text check (char_length(driver_phone) <= 30),
  hired_out_at timestamptz,
  returned_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint return_after_pickup check (return_date is null or preferred_date is null or return_date >= preferred_date)
);
create index if not exists bookings_created_idx on public.bookings (created_at desc);
create index if not exists bookings_status_idx on public.bookings (status);
create index if not exists bookings_phone_idx on public.bookings (phone, created_at desc);
drop trigger if exists bookings_updated on public.bookings;
create trigger bookings_updated before update on public.bookings for each row execute function public.set_updated_at();

create table if not exists public.booking_status_history (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  from_status text,
  to_status text not null,
  changed_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create or replace function public.log_booking_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.booking_status_history (booking_id, from_status, to_status, changed_by)
    values (new.id, case when tg_op = 'UPDATE' then old.status end, new.status, auth.uid());
  end if;
  return new;
end $$;
drop trigger if exists bookings_status_log on public.bookings;
create trigger bookings_status_log after insert or update of status on public.bookings for each row execute function public.log_booking_status();

-- ---------------------------------------------------------------------
-- Contact enquiries
-- ---------------------------------------------------------------------
create table if not exists public.contact_enquiries (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  full_name text not null check (char_length(full_name) between 2 and 120),
  phone text not null check (char_length(phone) between 7 and 20),
  email text not null check (char_length(email) <= 160),
  category text not null check (char_length(category) <= 80),
  message text not null check (char_length(message) between 2 and 4000),
  status text not null default 'new' check (status in ('new', 'responded', 'closed')),
  admin_notes text,
  source_page text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists enquiries_created_idx on public.contact_enquiries (created_at desc);
drop trigger if exists enquiries_updated on public.contact_enquiries;
create trigger enquiries_updated before update on public.contact_enquiries for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Vehicles (fleet page + moving carousel). Managed in Admin > Vehicles.
-- (Table name kept as vehicle_categories for compatibility.)
-- ---------------------------------------------------------------------
create table if not exists public.vehicle_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  name text not null,                               -- e.g. Toyota RAV4
  type_label text,                                  -- e.g. SUV, Saloon, Family, Luxury, Commercial
  filter_group text not null default 'cars' check (filter_group in ('cars', 'suv', 'luxury', 'family', 'commercial')),
  description text,
  image_url text not null,
  image_alt text not null,
  is_illustrative boolean not null default false,
  model text,
  passenger_capacity smallint check (passenger_capacity between 1 and 80),
  transmission text,
  air_conditioning boolean,
  price_amount numeric(12, 2) check (price_amount is null or price_amount >= 0),   -- booking price in Naira
  price_unit text not null default 'per day' check (price_unit in ('per day', 'per trip', 'per hour', 'per week')),
  price_display text,                               -- optional free-text price, e.g. "From ₦...
  sort_order int not null default 100,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists vehicle_categories_updated on public.vehicle_categories;
create trigger vehicle_categories_updated before update on public.vehicle_categories for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Route price list (e.g. sedan hire from Ibadan). Managed in Admin > Price list.
-- ---------------------------------------------------------------------
create table if not exists public.route_prices (
  id uuid primary key default gen_random_uuid(),
  vehicle_class text not null default 'Sedan' check (char_length(vehicle_class) between 2 and 60),
  route text not null check (char_length(route) between 3 and 120),          -- e.g. Ibadan to Lagos Island
  destination text not null check (char_length(destination) between 2 and 80), -- e.g. Lagos Island (pre-fills the booking form)
  price_min numeric(12, 2) not null check (price_min >= 0),
  price_max numeric(12, 2) check (price_max is null or price_max >= price_min),
  sort_order int not null default 100,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists route_prices_updated on public.route_prices;
create trigger route_prices_updated before update on public.route_prices for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Gallery
-- ---------------------------------------------------------------------
create table if not exists public.gallery_images (
  id uuid primary key default gen_random_uuid(),
  image_url text not null,
  storage_path text,
  alt_text text not null check (char_length(alt_text) between 3 and 200),
  caption text,
  category text not null default 'transport' check (category in ('luxury', 'transport', 'freight', 'commercial', 'detailing', 'interiors', 'logistics')),
  is_illustrative boolean not null default true,
  sort_order int not null default 100,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Testimonials (only verified ones can ever be published)
-- ---------------------------------------------------------------------
create table if not exists public.testimonials (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  customer_context text,
  quote text not null check (char_length(quote) between 5 and 800),
  is_verified boolean not null default false,
  verification_note text,
  is_published boolean not null default false,
  sort_order int not null default 100,
  created_at timestamptz not null default now(),
  constraint publish_requires_verification check (not is_published or is_verified)
);

-- ---------------------------------------------------------------------
-- Website settings & editable content
-- ---------------------------------------------------------------------
create table if not exists public.website_settings (
  key text primary key,
  value text not null default '',
  is_public boolean not null default true,
  description text,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id)
);
create table if not exists public.site_content (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id)
);

-- ---------------------------------------------------------------------
-- Payments (Paystack) — prepared, inactive until enabled
-- ---------------------------------------------------------------------
create table if not exists public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete restrict,
  reference text not null unique,               -- our reference sent to Paystack (prevents duplicates)
  amount_kobo bigint not null check (amount_kobo > 0),
  currency text not null default 'NGN',
  status text not null default 'initialized' check (status in ('initialized', 'success', 'failed', 'abandoned', 'reversed')),
  authorization_url text,
  access_code text,
  channel text,
  paystack_transaction_id bigint unique,
  paid_at timestamptz,
  last_event jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists payments_booking_idx on public.payment_transactions (booking_id);
drop trigger if exists payments_updated on public.payment_transactions;
create trigger payments_updated before update on public.payment_transactions for each row execute function public.set_updated_at();

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.admin_profiles enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_status_history enable row level security;
alter table public.contact_enquiries enable row level security;
alter table public.vehicle_categories enable row level security;
alter table public.gallery_images enable row level security;
alter table public.route_prices enable row level security;
alter table public.testimonials enable row level security;
alter table public.website_settings enable row level security;
alter table public.site_content enable row level security;
alter table public.payment_transactions enable row level security;

-- Customers (anon) can NEVER read or write bookings/enquiries directly.
-- Public submissions go through the validated SECURITY DEFINER functions below.
revoke all on public.bookings, public.contact_enquiries, public.booking_status_history, public.payment_transactions, public.admin_profiles from anon;

drop policy if exists "admins read own profile" on public.admin_profiles;
create policy "admins read own profile" on public.admin_profiles for select to authenticated using (id = auth.uid() or public.is_admin());

drop policy if exists "admins manage bookings" on public.bookings;
create policy "admins manage bookings" on public.bookings for select to authenticated using (public.is_admin());
drop policy if exists "admins update bookings" on public.bookings;
create policy "admins update bookings" on public.bookings for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins read history" on public.booking_status_history;
create policy "admins read history" on public.booking_status_history for select to authenticated using (public.is_admin());

drop policy if exists "admins read enquiries" on public.contact_enquiries;
create policy "admins read enquiries" on public.contact_enquiries for select to authenticated using (public.is_admin());
drop policy if exists "admins update enquiries" on public.contact_enquiries;
create policy "admins update enquiries" on public.contact_enquiries for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "public reads active vehicles" on public.vehicle_categories;
create policy "public reads active vehicles" on public.vehicle_categories for select to anon, authenticated using (is_active or public.is_admin());
drop policy if exists "admins write vehicles" on public.vehicle_categories;
create policy "admins write vehicles" on public.vehicle_categories for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "public reads active prices" on public.route_prices;
create policy "public reads active prices" on public.route_prices for select to anon, authenticated using (is_active or public.is_admin());
drop policy if exists "admins write prices" on public.route_prices;
create policy "admins write prices" on public.route_prices for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "public reads published gallery" on public.gallery_images;
create policy "public reads published gallery" on public.gallery_images for select to anon, authenticated using (is_published or public.is_admin());
drop policy if exists "admins write gallery" on public.gallery_images;
create policy "admins write gallery" on public.gallery_images for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "public reads verified testimonials" on public.testimonials;
create policy "public reads verified testimonials" on public.testimonials for select to anon, authenticated using ((is_published and is_verified) or public.is_admin());
drop policy if exists "admins write testimonials" on public.testimonials;
create policy "admins write testimonials" on public.testimonials for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "public reads public settings" on public.website_settings;
create policy "public reads public settings" on public.website_settings for select to anon, authenticated using (is_public or public.is_admin());
drop policy if exists "owners write settings" on public.website_settings;
create policy "owners write settings" on public.website_settings for all to authenticated using (public.is_owner()) with check (public.is_owner());

drop policy if exists "public reads content" on public.site_content;
create policy "public reads content" on public.site_content for select to anon, authenticated using (true);
drop policy if exists "admins write content" on public.site_content;
create policy "admins write content" on public.site_content for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins read payments" on public.payment_transactions;
create policy "admins read payments" on public.payment_transactions for select to authenticated using (public.is_admin());
-- Payment rows are written only by Edge Functions using the service role (bypasses RLS).

-- =====================================================================
-- Public submission functions (server-side validation)
-- =====================================================================
create or replace function public._clean(p jsonb, k text, maxlen int default 240)
returns text language plpgsql immutable as $$
declare v text := nullif(btrim(coalesce(p ->> k, '')), '');
begin
  if v is not null and char_length(v) > maxlen then
    raise exception 'The field "%" is too long.', replace(k, '_', ' ') using errcode = '22023';
  end if;
  return v;
end $$;

create or replace function public.submit_booking(payload jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = public, extensions
as $$
declare
  today date := (now() at time zone 'Africa/Lagos')::date;
  svc text := public._clean(payload, 'service_type', 40);
  v_name text := public._clean(payload, 'full_name', 120);
  v_phone text := public.normalise_ng_phone(public._clean(payload, 'phone', 25));
  v_email text := lower(public._clean(payload, 'email', 160));
  v_pickup text := public._clean(payload, 'pickup_location', 240);
  v_dest text := public._clean(payload, 'destination', 240);
  v_goods text := public._clean(payload, 'goods_description', 2000);
  v_vehicle text := public._clean(payload, 'vehicle_category', 80);
  v_pkg text := public._clean(payload, 'detailing_package', 120);
  v_vdetails text := public._clean(payload, 'vehicle_details', 160);
  v_enqcat text := public._clean(payload, 'enquiry_category', 120);
  v_date date; v_time time; v_return date; v_pass int;
  v_driver text := public._clean(payload, 'driver_required', 10);
  v_resp text := coalesce(public._clean(payload, 'response_method', 20), 'Phone call');
  v_ref text; recent int; attempts int := 0;
begin
  if svc is null or svc not in ('vehicle-hiring', 'freight-logistics', 'car-detailing', 'supply-chain', 'general') then
    raise exception 'Please choose a valid service.' using errcode = '22023';
  end if;
  if v_name is null or char_length(v_name) < 2 then raise exception 'Please enter your full name.' using errcode = '22023'; end if;
  if v_phone is null or not public.valid_ng_phone(v_phone) then raise exception 'Please enter a valid Nigerian phone number.' using errcode = '22023'; end if;
  if v_email is not null and v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then raise exception 'Please enter a valid email address.' using errcode = '22023'; end if;
  if v_resp not in ('Phone call', 'WhatsApp', 'Email') then v_resp := 'Phone call'; end if;
  if v_resp = 'Email' and v_email is null then raise exception 'Please add an email address to receive an email response.' using errcode = '22023'; end if;
  if svc = 'vehicle-hiring' and v_email is null then raise exception 'Please add your email address so we can send your booking confirmation.' using errcode = '22023'; end if;
  if v_driver is not null and v_driver not in ('Yes', 'No', 'Not sure') then v_driver := null; end if;

  begin
    v_date := nullif(payload ->> 'preferred_date', '')::date;
    v_return := nullif(payload ->> 'return_date', '')::date;
    v_time := nullif(payload ->> 'preferred_time', '')::time;
    v_pass := nullif(payload ->> 'passengers', '')::int;
  exception when others then
    raise exception 'Please check the dates, time and number of passengers.' using errcode = '22023';
  end;
  if v_date is not null and v_date < today then raise exception 'The preferred date cannot be in the past.' using errcode = '22023'; end if;
  if v_return is not null and v_return < today then raise exception 'The return date cannot be in the past.' using errcode = '22023'; end if;
  if v_return is not null and v_date is not null and v_return < v_date then raise exception 'The return date cannot be before the pickup date.' using errcode = '22023'; end if;
  if v_pass is not null and (v_pass < 1 or v_pass > 60) then raise exception 'Number of passengers must be between 1 and 60.' using errcode = '22023'; end if;

  -- Service-specific requirements
  if svc <> 'general' and v_date is null then raise exception 'Please choose a preferred date.' using errcode = '22023'; end if;
  if svc = 'vehicle-hiring' and (v_vehicle is null or v_pickup is null or v_return is null) then
    raise exception 'Vehicle hiring requests need a vehicle category, pickup location and return date.' using errcode = '22023'; end if;
  if svc = 'freight-logistics' and (v_pickup is null or v_dest is null or v_goods is null) then
    raise exception 'Freight requests need a collection location, destination and description of goods.' using errcode = '22023'; end if;
  if svc = 'car-detailing' and (v_pkg is null or v_vdetails is null or v_pickup is null) then
    raise exception 'Detailing requests need a service type, vehicle details and location.' using errcode = '22023'; end if;
  if svc = 'supply-chain' and v_enqcat is null then
    raise exception 'Please choose your supply chain requirement.' using errcode = '22023'; end if;

  -- Basic abuse protection: max 5 requests per phone number per hour
  select count(*) into recent from public.bookings where phone = v_phone and created_at > now() - interval '1 hour';
  if recent >= 5 then raise exception 'Too many requests from this phone number. Please call or WhatsApp us instead.' using errcode = '22023'; end if;

  loop
    attempts := attempts + 1;
    v_ref := public.generate_reference('LNK');
    begin
      insert into public.bookings (
        reference, service_type, full_name, phone, email, vehicle_category, company_name, enquiry_category,
        detailing_package, vehicle_details, pickup_location, destination, goods_description,
        preferred_date, preferred_time, return_date, passengers, driver_required, notes, response_method, source_page,
        payment_status, payment_method)
      values (
        v_ref, svc, v_name, v_phone, v_email,
        case when svc = 'vehicle-hiring' then v_vehicle end,
        case when svc = 'supply-chain' then public._clean(payload, 'company_name', 160) end,
        case when svc = 'supply-chain' then v_enqcat end,
        case when svc = 'car-detailing' then v_pkg end,
        case when svc = 'car-detailing' then v_vdetails end,
        v_pickup, v_dest, v_goods, v_date,
        case when svc in ('vehicle-hiring', 'freight-logistics', 'car-detailing') then v_time end,
        case when svc = 'vehicle-hiring' then v_return end,
        case when svc = 'vehicle-hiring' then v_pass end,
        case when svc = 'vehicle-hiring' then v_driver end,
        public._clean(payload, 'notes', 2000), v_resp, public._clean(payload, 'source_page', 200),
        case when svc = 'vehicle-hiring' then 'awaiting_payment' else 'not_required' end,
        case when svc = 'vehicle-hiring' then 'bank_transfer' end);
      exit;
    exception when unique_violation then
      if attempts > 5 then raise; end if;
    end;
  end loop;

  return jsonb_build_object('reference', v_ref, 'status', 'new');
end $$;

create or replace function public.submit_contact_enquiry(payload jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = public, extensions
as $$
declare
  v_name text := public._clean(payload, 'full_name', 120);
  v_phone text := public.normalise_ng_phone(public._clean(payload, 'phone', 25));
  v_email text := lower(public._clean(payload, 'email', 160));
  v_cat text := public._clean(payload, 'category', 80);
  v_msg text := public._clean(payload, 'message', 4000);
  v_ref text; recent int; attempts int := 0;
begin
  if v_name is null or char_length(v_name) < 2 then raise exception 'Please enter your full name.' using errcode = '22023'; end if;
  if v_phone is null or not public.valid_ng_phone(v_phone) then raise exception 'Please enter a valid Nigerian phone number.' using errcode = '22023'; end if;
  if v_email is null or v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then raise exception 'Please enter a valid email address.' using errcode = '22023'; end if;
  if v_cat is null then raise exception 'Please choose an enquiry category.' using errcode = '22023'; end if;
  if v_msg is null or char_length(v_msg) < 2 then raise exception 'Please enter your message.' using errcode = '22023'; end if;

  select count(*) into recent from public.contact_enquiries where phone = v_phone and created_at > now() - interval '1 hour';
  if recent >= 5 then raise exception 'Too many messages from this phone number. Please call or WhatsApp us instead.' using errcode = '22023'; end if;

  loop
    attempts := attempts + 1;
    v_ref := public.generate_reference('ENQ');
    begin
      insert into public.contact_enquiries (reference, full_name, phone, email, category, message, source_page)
      values (v_ref, v_name, v_phone, v_email, v_cat, v_msg, public._clean(payload, 'source_page', 200));
      exit;
    exception when unique_violation then
      if attempts > 5 then raise; end if;
    end;
  end loop;
  return jsonb_build_object('reference', v_ref);
end $$;

revoke all on function public.submit_booking(jsonb) from public;
revoke all on function public.submit_contact_enquiry(jsonb) from public;
grant execute on function public.submit_booking(jsonb) to anon, authenticated;
grant execute on function public.submit_contact_enquiry(jsonb) to anon, authenticated;

-- Customer reports a bank transfer for their booking ("I've made the transfer").
-- Needs the booking reference AND the phone number used on the booking, so nobody can
-- mark someone else's booking. It only flags the booking for staff to check; it never
-- marks anything as paid or confirmed.
create or replace function public.report_bank_transfer(p_reference text, p_phone text, p_payer_name text)
returns jsonb
language plpgsql volatile security definer set search_path = public
as $$
declare v_id uuid; v_status text; v_payer text := nullif(btrim(coalesce(p_payer_name, '')), '');
begin
  if v_payer is null or char_length(v_payer) < 2 or char_length(v_payer) > 120 then
    raise exception 'Please enter the name on the account you paid from.' using errcode = '22023'; end if;
  select id, payment_status into v_id, v_status from public.bookings
   where reference = upper(btrim(coalesce(p_reference, ''))) and phone = public.normalise_ng_phone(btrim(coalesce(p_phone, '')))
     and service_type = 'vehicle-hiring' and status not in ('cancelled', 'completed');
  if v_id is null then raise exception 'We could not find that booking. Please check the reference and phone number.' using errcode = '22023'; end if;
  if v_status = 'paid' then return jsonb_build_object('payment_status', 'paid'); end if;
  if v_status not in ('awaiting_payment', 'payment_submitted', 'failed') then
    raise exception 'This booking is not waiting for a payment. Please contact us.' using errcode = '22023'; end if;
  update public.bookings set payment_status = 'payment_submitted', payer_name = v_payer, payment_reported_at = now() where id = v_id;
  return jsonb_build_object('payment_status', 'payment_submitted');
end $$;
revoke all on function public.report_bank_transfer(text, text, text) from public;
grant execute on function public.report_bank_transfer(text, text, text) to anon, authenticated;
revoke all on function public.generate_reference(text) from public, anon, authenticated;

-- =====================================================================
-- Storage bucket for admin-uploaded gallery & fleet photos
-- =====================================================================
insert into storage.buckets (id, name, public) values ('site-media', 'site-media', true)
on conflict (id) do nothing;

drop policy if exists "public read site media" on storage.objects;
create policy "public read site media" on storage.objects for select to anon, authenticated using (bucket_id = 'site-media');
drop policy if exists "admins upload site media" on storage.objects;
create policy "admins upload site media" on storage.objects for insert to authenticated with check (bucket_id = 'site-media' and public.is_admin());
drop policy if exists "admins update site media" on storage.objects;
create policy "admins update site media" on storage.objects for update to authenticated using (bucket_id = 'site-media' and public.is_admin());
drop policy if exists "admins delete site media" on storage.objects;
create policy "admins delete site media" on storage.objects for delete to authenticated using (bucket_id = 'site-media' and public.is_admin());

-- =====================================================================
-- Default settings (verified company details only)
-- =====================================================================
insert into public.website_settings (key, value, is_public, description) values
  ('phone_primary', '07075127282', true, 'Primary telephone number'),
  ('phone_secondary', '09114741712', true, 'Secondary telephone number'),
  ('whatsapp_number', '2347075127282', true, 'Primary WhatsApp number in international format without +. Verify it is WhatsApp-enabled.'),
  ('address', 'Block 3, Jeje Bus Stop, Beside Total Gas Station, Ife-Ibadan Express Road, Alakia, Ibadan, Oyo State, Nigeria.', true, 'Physical business address'),
  ('email', 'info@lnkimperial.net', true, 'Public business email'),
  ('opening_hours', '', true, 'Opening hours text (leave empty until confirmed)'),
  ('facebook_url', 'https://www.facebook.com/share/1G5R4eoVVA/', true, 'Facebook page URL (https://...)'),
  ('instagram_url', 'https://www.instagram.com/lnk_imperiallogistics', true, 'Instagram profile URL (https://...)'),
  ('tiktok_url', 'https://www.tiktok.com/@lnkimperial.logis', true, 'TikTok profile URL (https://...)'),
  ('linkedin_url', '', true, 'LinkedIn page URL (https://...)'),
  ('paystack_enabled', 'false', true, 'Set to true only after Paystack credentials are configured and the payment workflow is approved'),
  ('admin_notify_email', '', false, 'Email address that receives new-request notifications (private)'),
  ('bank_name', 'OPay', true, 'Bank for vehicle-hire payments by transfer'),
  ('bank_account_number', '6162208787', true, 'Account number customers pay into (shown after booking)'),
  ('bank_account_name', 'Tokunbo Florence Oladele', true, 'Account name customers pay into')
on conflict (key) do nothing;

-- Seed data generated from build/content.mjs
insert into public.vehicle_categories (slug, name, type_label, filter_group, description, image_url, image_alt, price_display, is_illustrative, sort_order) values
('sedan','Sedan Cars','Sedan','cars','Toyota Camry, Toyota Avalon, Hyundai Elantra, Hyundai Sonata, Honda Accord, Honda Civic and similar (2012–2015 models).','/assets/img/fleet/economy.jpg','Silver saloon car of the kind used for sedan hire','From ₦80,000',false,10),
('mini-suv','Mini SUVs','Mini SUV','suv','Toyota RAV4, Toyota Venza, Honda CR-V, Hyundai Tucson, Hyundai Santa Fe and similar.','/assets/img/fleet/rav4.jpg','White Toyota RAV4 compact SUV parked outside a modern glass building','From ₦75,000',false,20),
('suv','SUVs','SUV','suv','Toyota Highlander, Toyota Prado, Lexus GX460, Kia Sorento and similar.','/assets/img/fleet/suv.jpg','SUV parked at sunset','From ₦110,000',false,30),
('space-bus','Space Bus','Space Bus','family','Toyota Sienna, Honda Odyssey, Kia Carnival and similar: roomy minivans for families and groups.','/assets/img/fleet/family.jpg','White Toyota Sienna minivan driving along a coastal road at sunset','From ₦100,000',false,40),
('bentley-bentayga','Bentley Bentayga','Luxury','luxury','A premium luxury SUV for weddings, VIP movement, events and special occasions.','/assets/img/services/luxury-bentley.jpg','Dark Bentley Bentayga luxury SUV driving on a highway at sunset',null,false,50),
('foton-bus','Foton High-Roof Bus','Commercial','commercial','Passenger buses for staff transport, group movement and events.','/assets/img/fleet/commercial-bus.jpg','Two white Foton high-roof passenger buses parked side by side',null,false,60)
on conflict (slug) do nothing;

insert into public.gallery_images (image_url, alt_text, category, is_illustrative, sort_order)
select * from (values
('/assets/img/services/hiring-bmw.jpg','Black luxury saloon car on a city road at night','luxury',true,10),
('/assets/img/services/luxury-bentley.jpg','Dark luxury SUV driving on a highway at sunset','luxury',true,20),
('/assets/img/services/executive-lincoln.jpg','Black executive saloon parked outside a modern hotel at night','luxury',true,30),
('/assets/img/services/freight-truck.jpg','White articulated truck on a highway at sunset','freight',true,40),
('/assets/img/services/detailing-team.jpg','Two detailers cleaning and polishing a white luxury car','detailing',true,50),
('/assets/img/services/detailing-foam.jpg','Black sports car covered in cleaning foam in a detailing studio','detailing',true,60),
('/assets/img/fleet/rav4.jpg','White Toyota RAV4 SUV parked outside a modern glass building','transport',true,70),
('/assets/img/services/detailing-interior.jpg','Gloved hand cleaning a tan leather car interior with a brush','interiors',true,80),
('/assets/img/services/supply-dock.jpg','Forklift loading pallets at a distribution centre','logistics',true,90),
('/assets/img/fleet/family.jpg','White Toyota Sienna minivan on a coastal road at sunset','transport',true,100),
('/assets/img/services/detailing-gwagon.jpg','Black luxury SUV being pressure-washed in a detailing bay','detailing',true,110),
('/assets/img/fleet/commercial-bus.jpg','Two white high-roof passenger buses parked side by side','commercial',true,120),
('/assets/img/services/freight-highway.jpg','White curtain-sider truck on a highway under a blue sky','freight',true,130),
('/assets/img/services/detailing-seat.jpg','Gloved detailer vacuuming a cream leather car seat','interiors',true,140),
('/assets/img/services/supply-dock-2.jpg','Palletised goods at a warehouse loading dock','logistics',true,150),
('/assets/img/services/detailing-exterior.jpg','Detailer pressure-washing a foam-covered black SUV','detailing',true,160),
('/assets/img/fleet/suv.jpg','Blue Mitsubishi compact SUV parked at sunset','transport',true,170),
('/assets/img/services/detailing-carpet.jpg','Detailer vacuuming the carpet of a car interior','interiors',true,180),
('/assets/img/fleet/family-grey.jpg','Grey Toyota Sienna minivan parked on a paved driveway','transport',true,190),
('/assets/img/fleet/economy.jpg','Silver Honda Civic saloon car','transport',true,200)
) as v(image_url, alt_text, category, is_illustrative, sort_order)
where not exists (select 1 from public.gallery_images);

insert into public.route_prices (vehicle_class, route, destination, price_min, price_max, sort_order)
select * from (values
('Sedan','Ibadan to Ibadan','Within Ibadan',80000,80000,110),
('Sedan','Ibadan to Lagos Mainland','Lagos Mainland',120000,120000,120),
('Sedan','Ibadan to Lagos Island','Lagos Island',150000,150000,130),
('Sedan','Ibadan to Ilorin','Ilorin',160000,160000,140),
('Sedan','Ibadan to Ogbomoso / Oyo','Ogbomoso / Oyo',130000,130000,150),
('Sedan','Ibadan to Ilesa / Osogbo / Ile-Ife','Ilesa / Osogbo / Ile-Ife',120000,120000,160),
('Sedan','Ibadan to Akure / Ondo','Akure / Ondo',140000,140000,170),
('Sedan','Ibadan to Ado-Ekiti','Ado-Ekiti',180000,180000,180),
('Sedan','Within Ibadan, per hour','Hourly',20000,20000,195),
('Mini SUV','Ibadan to Ibadan','Within Ibadan',75000,80000,210),
('Mini SUV','Ibadan to Lagos Mainland','Lagos Mainland',145000,165000,220),
('Mini SUV','Ibadan to Lagos Island','Lagos Island',160000,180000,230),
('Mini SUV','Ibadan to Ilorin','Ilorin',150000,160000,240),
('Mini SUV','Ibadan to Ogbomoso','Ogbomoso',122000,130000,250),
('Mini SUV','Ibadan to Ilesha','Ilesha',140000,150000,260),
('Mini SUV','Ibadan to Akure','Akure',160000,160000,270),
('Mini SUV','Ibadan to Ekiti','Ekiti',170000,170000,280),
('Mini SUV','Ibadan to Ado-Ekiti','Ado-Ekiti',180000,190000,290),
('SUV','Ibadan to Ibadan','Within Ibadan',110000,140000,310),
('SUV','Ibadan to Lagos Mainland','Lagos Mainland',190000,250000,320),
('SUV','Ibadan to Lagos Island','Lagos Island',220000,250000,330),
('SUV','Ibadan to Ilorin','Ilorin',200000,220000,340),
('SUV','Ibadan to Ogbomoso','Ogbomoso',170000,200000,350),
('SUV','Ibadan to Ilesha','Ilesha',200000,230000,360),
('SUV','Ibadan to Akure','Akure',215000,250000,370),
('SUV','Ibadan to Ekiti','Ekiti',215000,280000,380),
('SUV','Ibadan to Ado-Ekiti','Ado-Ekiti',250000,300000,390),
('Space Bus','Ibadan to Ibadan','Within Ibadan',100000,180000,410),
('Space Bus','Ibadan to Lagos Mainland','Lagos Mainland',200000,250000,420),
('Space Bus','Ibadan to Lagos Island','Lagos Island',220000,250000,430),
('Space Bus','Ibadan to Ilorin','Ilorin',150000,200000,440),
('Space Bus','Ibadan to Ogbomoso','Ogbomoso',200000,250000,450),
('Space Bus','Ibadan to Ilesha','Ilesha',210000,250000,460),
('Space Bus','Ibadan to Akure','Akure',215000,250000,470),
('Space Bus','Ibadan to Ekiti','Ekiti',280000,300000,480),
('Space Bus','Ibadan to Ado-Ekiti','Ado-Ekiti',300000,350000,490)
) as v(vehicle_class, route, destination, price_min, price_max, sort_order)
where not exists (select 1 from public.route_prices);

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

-- =========================================================
-- LNK Imperial Logistics: new Sedan price list (Dec 2026)
-- One exact price per route, per day, plus ₦20,000 per hour within Ibadan.
-- Replaces the old Sedan price ranges. Other classes are not changed.
-- Safe to run more than once.
-- =========================================================
begin;
delete from public.route_prices where vehicle_class = 'Sedan';
insert into public.route_prices (vehicle_class, route, destination, price_min, price_max, sort_order) values

('Sedan', 'Ibadan to Ibadan', 'Within Ibadan', 80000, 80000, 110),
('Sedan', 'Ibadan to Lagos Mainland', 'Lagos Mainland', 120000, 120000, 120),
('Sedan', 'Ibadan to Lagos Island', 'Lagos Island', 150000, 150000, 130),
('Sedan', 'Ibadan to Ilorin', 'Ilorin', 160000, 160000, 140),
('Sedan', 'Ibadan to Ogbomoso / Oyo', 'Ogbomoso / Oyo', 130000, 130000, 150),
('Sedan', 'Ibadan to Ilesa / Osogbo / Ile-Ife', 'Ilesa / Osogbo / Ile-Ife', 120000, 120000, 160),
('Sedan', 'Ibadan to Akure / Ondo', 'Akure / Ondo', 140000, 140000, 170),
('Sedan', 'Ibadan to Ado-Ekiti', 'Ado-Ekiti', 180000, 180000, 180),
('Sedan', 'Within Ibadan, per hour', 'Hourly', 20000, 20000, 195);
commit;

-- =========================================================
-- LNK Imperial Logistics: booking tracking, return countdown and reminders
-- 1. Bookings record a return time (or hours for hourly hire); when staff hand over
--    the car, the system sets the exact due-back time.
-- 2. Customers track their booking with reference + phone (status, countdown, receipt).
-- 3. Reminder emails (pickup day, return tomorrow, 2 hours left, 1 hour left, overdue)
--    are sent by the send-reminders Edge Function, run every 15 minutes.
-- Safe to run more than once.
-- =========================================================

alter table public.bookings add column if not exists return_time time;
alter table public.bookings add column if not exists hire_hours int check (hire_hours is null or hire_hours between 1 and 24);
alter table public.bookings add column if not exists due_back_at timestamptz;
alter table public.bookings add column if not exists reminders_sent jsonb not null default '{}'::jsonb;
create index if not exists bookings_due_back_idx on public.bookings (due_back_at) where status = 'on_hire';

insert into public.website_settings (key, value, is_public, description) values
  ('late_fee_per_hour', '', true, 'Late return fee per extra hour in Naira (leave empty to hide). Shown to customers on the tracking page and in overdue reminders'),
  ('default_return_time', '18:00', true, 'Return time used when a customer does not choose one (24-hour, e.g. 18:00)')
on conflict (key) do nothing;

-- Booking form now sends a return time and, for hourly hire, the number of hours
create or replace function public.submit_booking(payload jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = public, extensions
as $$
declare
  today date := (now() at time zone 'Africa/Lagos')::date;
  svc text := public._clean(payload, 'service_type', 40);
  v_name text := public._clean(payload, 'full_name', 120);
  v_phone text := public.normalise_ng_phone(public._clean(payload, 'phone', 25));
  v_email text := lower(public._clean(payload, 'email', 160));
  v_pickup text := public._clean(payload, 'pickup_location', 240);
  v_dest text := public._clean(payload, 'destination', 240);
  v_goods text := public._clean(payload, 'goods_description', 2000);
  v_vehicle text := public._clean(payload, 'vehicle_category', 80);
  v_pkg text := public._clean(payload, 'detailing_package', 120);
  v_vdetails text := public._clean(payload, 'vehicle_details', 160);
  v_enqcat text := public._clean(payload, 'enquiry_category', 120);
  v_date date; v_time time; v_return date; v_pass int; v_rtime time; v_hours int;
  v_driver text := public._clean(payload, 'driver_required', 10);
  v_resp text := coalesce(public._clean(payload, 'response_method', 20), 'Phone call');
  v_ref text; recent int; attempts int := 0;
begin
  if svc is null or svc not in ('vehicle-hiring', 'freight-logistics', 'car-detailing', 'supply-chain', 'general') then
    raise exception 'Please choose a valid service.' using errcode = '22023';
  end if;
  if v_name is null or char_length(v_name) < 2 then raise exception 'Please enter your full name.' using errcode = '22023'; end if;
  if v_phone is null or not public.valid_ng_phone(v_phone) then raise exception 'Please enter a valid Nigerian phone number.' using errcode = '22023'; end if;
  if v_email is not null and v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then raise exception 'Please enter a valid email address.' using errcode = '22023'; end if;
  if v_resp not in ('Phone call', 'WhatsApp', 'Email') then v_resp := 'Phone call'; end if;
  if v_resp = 'Email' and v_email is null then raise exception 'Please add an email address to receive an email response.' using errcode = '22023'; end if;
  if svc = 'vehicle-hiring' and v_email is null then raise exception 'Please add your email address so we can send your booking confirmation.' using errcode = '22023'; end if;
  if v_driver is not null and v_driver not in ('Yes', 'No', 'Not sure') then v_driver := null; end if;

  begin
    v_date := nullif(payload ->> 'preferred_date', '')::date;
    v_return := nullif(payload ->> 'return_date', '')::date;
    v_time := nullif(payload ->> 'preferred_time', '')::time;
    v_pass := nullif(payload ->> 'passengers', '')::int;
    v_rtime := nullif(payload ->> 'return_time', '')::time;
    v_hours := nullif(payload ->> 'hire_hours', '')::int;
  exception when others then
    raise exception 'Please check the dates, time and number of passengers.' using errcode = '22023';
  end;
  if v_date is not null and v_date < today then raise exception 'The preferred date cannot be in the past.' using errcode = '22023'; end if;
  if v_return is not null and v_return < today then raise exception 'The return date cannot be in the past.' using errcode = '22023'; end if;
  if v_return is not null and v_date is not null and v_return < v_date then raise exception 'The return date cannot be before the pickup date.' using errcode = '22023'; end if;
  if v_hours is not null and (v_hours < 1 or v_hours > 24) then raise exception 'Number of hours must be between 1 and 24.' using errcode = '22023'; end if;
  if v_pass is not null and (v_pass < 1 or v_pass > 60) then raise exception 'Number of passengers must be between 1 and 60.' using errcode = '22023'; end if;

  -- Service-specific requirements
  if svc <> 'general' and v_date is null then raise exception 'Please choose a preferred date.' using errcode = '22023'; end if;
  if svc = 'vehicle-hiring' and (v_vehicle is null or v_pickup is null or v_return is null) then
    raise exception 'Vehicle hiring requests need a vehicle category, pickup location and return date.' using errcode = '22023'; end if;
  if svc = 'freight-logistics' and (v_pickup is null or v_dest is null or v_goods is null) then
    raise exception 'Freight requests need a collection location, destination and description of goods.' using errcode = '22023'; end if;
  if svc = 'car-detailing' and (v_pkg is null or v_vdetails is null or v_pickup is null) then
    raise exception 'Detailing requests need a service type, vehicle details and location.' using errcode = '22023'; end if;
  if svc = 'supply-chain' and v_enqcat is null then
    raise exception 'Please choose your supply chain requirement.' using errcode = '22023'; end if;

  -- Basic abuse protection: max 5 requests per phone number per hour
  select count(*) into recent from public.bookings where phone = v_phone and created_at > now() - interval '1 hour';
  if recent >= 5 then raise exception 'Too many requests from this phone number. Please call or WhatsApp us instead.' using errcode = '22023'; end if;

  loop
    attempts := attempts + 1;
    v_ref := public.generate_reference('LNK');
    begin
      insert into public.bookings (
        reference, service_type, full_name, phone, email, vehicle_category, company_name, enquiry_category,
        detailing_package, vehicle_details, pickup_location, destination, goods_description,
        preferred_date, preferred_time, return_date, passengers, driver_required, notes, response_method, source_page,
        payment_status, payment_method, return_time, hire_hours)
      values (
        v_ref, svc, v_name, v_phone, v_email,
        case when svc = 'vehicle-hiring' then v_vehicle end,
        case when svc = 'supply-chain' then public._clean(payload, 'company_name', 160) end,
        case when svc = 'supply-chain' then v_enqcat end,
        case when svc = 'car-detailing' then v_pkg end,
        case when svc = 'car-detailing' then v_vdetails end,
        v_pickup, v_dest, v_goods, v_date,
        case when svc in ('vehicle-hiring', 'freight-logistics', 'car-detailing') then v_time end,
        case when svc = 'vehicle-hiring' then v_return end,
        case when svc = 'vehicle-hiring' then v_pass end,
        case when svc = 'vehicle-hiring' then v_driver end,
        public._clean(payload, 'notes', 2000), v_resp, public._clean(payload, 'source_page', 200),
        case when svc = 'vehicle-hiring' then 'awaiting_payment' else 'not_required' end,
        case when svc = 'vehicle-hiring' then 'bank_transfer' end,
        case when svc = 'vehicle-hiring' then v_rtime end,
        case when svc = 'vehicle-hiring' then v_hours end);
      exit;
    exception when unique_violation then
      if attempts > 5 then raise; end if;
    end;
  end loop;

  return jsonb_build_object('reference', v_ref, 'status', 'new');
end $$;

-- When a car is handed over (status becomes On Hire), stamp the time and work out when it is due back:
-- hourly hire = handover + hours; daily hire = return date at the return time (Lagos time).
create or replace function public.set_due_back()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_def time;
begin
  if new.status = 'on_hire' and (tg_op = 'INSERT' or old.status is distinct from 'on_hire') then
    new.hired_out_at := coalesce(new.hired_out_at, now());
    if new.due_back_at is null then
      if new.hire_hours is not null then
        new.due_back_at := new.hired_out_at + make_interval(hours => new.hire_hours);
      elsif new.return_date is not null then
        select coalesce(nullif(value, '')::time, '18:00') into v_def from public.website_settings where key = 'default_return_time';
        new.due_back_at := ((new.return_date + coalesce(new.return_time, v_def, '18:00'::time))::timestamp at time zone 'Africa/Lagos');
      end if;
    end if;
  end if;
  if new.status = 'completed' and old.status = 'on_hire' then new.returned_at := coalesce(new.returned_at, now()); end if;
  return new;
end $$;
drop trigger if exists bookings_due_back on public.bookings;
create trigger bookings_due_back before insert or update of status on public.bookings
  for each row execute function public.set_due_back();

-- Customer tracking: needs the booking reference AND the phone number used to book.
create or replace function public.track_booking(p_reference text, p_phone text)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'reference', b.reference, 'service_type', b.service_type, 'status', b.status, 'payment_status', b.payment_status,
    'full_name', b.full_name, 'email', b.email, 'phone', b.phone, 'vehicle_category', b.vehicle_category, 'notes', b.notes,
    'pickup_location', b.pickup_location, 'destination', b.destination,
    'preferred_date', b.preferred_date, 'preferred_time', b.preferred_time, 'return_date', b.return_date, 'return_time', b.return_time,
    'hire_hours', b.hire_hours, 'hired_out_at', b.hired_out_at, 'due_back_at', b.due_back_at, 'returned_at', b.returned_at,
    'amount_kobo', coalesce(b.quoted_amount_kobo, b.amount_paid_kobo), 'payment_reported_at', b.payment_reported_at,
    'pickup_code', case when b.payment_status = 'paid' then b.pickup_code end,
    'assigned_vehicle', case when b.payment_status = 'paid' then b.assigned_vehicle end,
    'late_fee_per_hour', (select nullif(value, '') from public.website_settings where key = 'late_fee_per_hour'),
    'default_return_time', (select nullif(value, '') from public.website_settings where key = 'default_return_time'),
    'server_now', now())
  from public.bookings b
  where b.reference = upper(btrim(coalesce(p_reference, ''))) and b.phone = public.normalise_ng_phone(btrim(coalesce(p_phone, '')))
  limit 1;
$$;
revoke all on function public.track_booking(text, text) from public;
grant execute on function public.track_booking(text, text) to anon, authenticated;

