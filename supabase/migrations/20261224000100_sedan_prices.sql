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
