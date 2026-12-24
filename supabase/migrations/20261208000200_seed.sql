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
