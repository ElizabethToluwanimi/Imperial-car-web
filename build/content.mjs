// Central business data + media for the LNK Imperial Logistics website.
// Only verified details supplied by the client live here. Do not add unverified facts.

export const company = {
  name: 'LNK Imperial Logistics Ltd',
  shortName: 'LNK Imperial Logistics',
  logoName: 'LeoNewKing Imperial Logistics Ltd',
  phones: [
    { display: '0707 512 7282', local: '07075127282', intl: '+2347075127282' },
    { display: '0911 474 1712', local: '09114741712', intl: '+2349114741712' },
  ],
  email: 'info@lnkimperial.net',
  // Vehicle-hire payments by bank transfer (editable in Admin > Settings once Supabase is connected)
  bank: { name: 'OPay', number: '6162208787', accountName: 'Tokunbo Florence Oladele' },
  socials: [
    { key: 'facebook', label: 'Facebook', url: 'https://www.facebook.com/share/1G5R4eoVVA/' },
    { key: 'instagram', label: 'Instagram', url: 'https://www.instagram.com/lnk_imperiallogistics' },
    { key: 'tiktok', label: 'TikTok', url: 'https://www.tiktok.com/@lnkimperial.logis' },
  ],
  // Primary WhatsApp number (configurable in admin > Settings, and in assets/js/config.js)
  whatsapp: '2347075127282',
  address: {
    line: 'Block 3, Jeje Bus Stop, Beside Total Gas Station, Ife-Ibadan Express Road, Alakia',
    city: 'Ibadan',
    state: 'Oyo State',
    country: 'Nigeria',
    full: 'Block 3, Jeje Bus Stop, Beside Total Gas Station, Ife-Ibadan Express Road, Alakia, Ibadan, Oyo State, Nigeria.',
  },
};

// Licensed photography from Pexels (free for commercial use, no attribution required).
// Every image is ILLUSTRATIVE until the company supplies its own photographs.
// A string id is a local image path without extension (e.g. '/assets/img/services/freight-truck'),
// saved as name.jpg (large) and name-640.jpg (small). A number is a Pexels photo id.
export const px = (id, w = 1600) => typeof id === 'string'
  ? `${id}${w <= 700 ? '-640' : ''}.jpg`
  : `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=${w}`;

export const media = {
  heroFallback: '/assets/img/services/hiring-bmw',
  heroVideoIds: [30820452, 3111479], // Pexels video IDs recommended for the hero (see README)
  intro: '/assets/img/services/executive-lincoln', // client-supplied: executive saloon outside hotel
  freight: '/assets/img/services/freight-truck', // client-supplied: truck at sunset
  freight2: '/assets/img/services/freight-highway',
  freight3: '/assets/img/services/freight-highway', // client-supplied
  freight4: '/assets/img/services/freight-highway', // client-supplied
  hiring: '/assets/img/services/hiring-bmw', // client-supplied: luxury saloon at night
  hiring2: '/assets/img/services/luxury-bentley',
  hiring3: 36377055,           // minivan leather seating
  detailing: '/assets/img/services/detailing-foam', // client-supplied: foam-covered car
  detailing2: '/assets/img/services/detailing-team', // client-supplied: detailing team
  detailing3: '/assets/img/services/detailing-interior', // client-supplied
  detailing4: '/assets/img/services/detailing-carpet', // client-supplied
  detailing5: '/assets/img/services/detailing-gwagon', // client-supplied
  detailing6: '/assets/img/services/detailing-exterior', // client-supplied
  supply: '/assets/img/services/supply-dock', // client-supplied
  supply2: '/assets/img/services/freight-highway', // client-supplied
  supply3: '/assets/img/services/supply-dock-2', // client-supplied
  supply4: '/assets/img/services/supply-dock-2',
  about: '/assets/img/services/executive-lincoln',
  services: '/assets/img/services/freight-highway',
  fleetHero: '/assets/img/services/luxury-bentley', // client-supplied
  contact: '/assets/img/services/hiring-bmw',
  book: '/assets/img/fleet/family',
  gallery: '/assets/img/services/detailing-foam',
  cta: '/assets/img/services/hiring-bmw',
  interior: '/assets/img/services/detailing-seat', // client-supplied
  interior2: '/assets/img/services/detailing-seat',
  legal: '/assets/img/services/luxury-bentley',
};

export const services = [
  {
    slug: 'freight-logistics', key: 'freight', short: 'Freight Trucking', title: 'Freight and Logistics', icon: 'truck',
    img: media.freight,
    card: 'Road freight arrangements for goods and cargo, planned around your collection point, destination and schedule.',
    alt: 'White articulated truck travelling on a highway at sunset',
  },
  {
    slug: 'vehicle-hiring', key: 'hiring', short: 'Vehicle Hiring', title: 'Vehicle Hiring', icon: 'car',
    img: media.hiring,
    card: 'Personal, family, corporate and group vehicle hire, with driver arrangements discussed on request.',
    alt: 'Black luxury saloon car on a city road at night',
  },
  {
    slug: 'car-detailing', key: 'detailing', short: 'Car Detailing', title: 'Car Detailing', icon: 'sparkle',
    img: media.detailing,
    card: 'Interior, exterior and full detailing to restore your vehicle’s finish, cleanliness and presentation.',
    alt: 'Black sports car covered in cleaning foam in a detailing studio',
  },
  {
    slug: 'supply-chain', key: 'supply', short: 'Supply Chain Services', title: 'Supply Chain', icon: 'boxes',
    img: media.supply,
    card: 'Transportation coordination and goods-movement support for businesses with ongoing logistics needs.',
    alt: 'Forklift loading pallets at a distribution centre',
  },
];

// Illustrative vehicle categories. No models, capacities or prices are claimed until verified.
export const fleetImage = f => `${f.local}.jpg`;
// Vehicles shown in the moving carousel and on the Fleet page.
// Staff can add, edit, price or hide vehicles from Admin > Vehicles once Supabase is connected.
export const fleet = [
  { slug: 'sedan', name: 'Sedan Cars', type: 'Sedan', filter: 'cars', local: '/assets/img/fleet/economy', alt: 'Silver saloon car of the kind used for sedan hire', blurb: 'Toyota Camry, Toyota Avalon, Hyundai Elantra, Hyundai Sonata, Honda Accord, Honda Civic and similar (2012–2015 models).', specs: ['2012–2015 models', 'Ibadan & interstate'], price: 'From ₦80,000', priceNote: 'or ₦20,000/hour in Ibadan', priceLink: true, label: 'Honda Civic',
    slides: [['/assets/img/models/toyota-camry', 'Toyota Camry'], ['/assets/img/models/honda-accord', 'Honda Accord'], ['/assets/img/models/hyundai-elantra', 'Hyundai Elantra'], ['/assets/img/models/toyota-avalon', 'Toyota Avalon'], ['/assets/img/models/hyundai-sonata', 'Hyundai Sonata'], ['/assets/img/models/honda-civic', 'Honda Civic']] },
  { slug: 'mini-suv', name: 'Mini SUVs', type: 'Mini SUV', filter: 'suv', local: '/assets/img/fleet/rav4', alt: 'White Toyota RAV4 compact SUV parked outside a modern glass building', blurb: 'Toyota RAV4, Toyota Venza, Honda CR-V, Hyundai Tucson, Hyundai Santa Fe and similar.', specs: ['Compact SUV', 'City & interstate'], price: 'From ₦75,000', priceLink: true, label: 'Toyota RAV4',
    slides: [['/assets/img/models/toyota-venza', 'Toyota Venza'], ['/assets/img/models/honda-crv', 'Honda CR-V'], ['/assets/img/models/hyundai-santa-fe', 'Hyundai Santa Fe'], ['/assets/img/models/toyota-rav4', 'Toyota RAV4']] },
  { slug: 'suv', name: 'SUVs', type: 'SUV', filter: 'suv', local: '/assets/img/fleet/suv', alt: 'SUV parked at sunset', blurb: 'Toyota Highlander, Toyota Prado, Lexus GX460, Kia Sorento and similar.', specs: ['Full-size SUV', 'Comfort & space'], price: 'From ₦110,000', priceLink: true },
  { slug: 'space-bus', name: 'Space Bus', type: 'Space Bus', filter: 'family', local: '/assets/img/fleet/family', alt: 'White Toyota Sienna minivan driving along a coastal road at sunset', blurb: 'Toyota Sienna, Honda Odyssey, Kia Carnival and similar: roomy minivans for families and groups.', specs: ['Minivan', 'Family & group travel'], price: 'From ₦100,000', priceLink: true, label: 'Toyota Sienna',
    slides: [['/assets/img/models/honda-odyssey', 'Honda Odyssey'], ['/assets/img/models/kia-carnival', 'Kia Carnival'], ['/assets/img/fleet/family-grey', 'Toyota Sienna'], ['/assets/img/models/toyota-sienna', 'Toyota Sienna']] },
  { slug: 'bentley-bentayga', name: 'Bentley Bentayga', type: 'Luxury', filter: 'luxury', local: '/assets/img/services/luxury-bentley', alt: 'Dark Bentley Bentayga luxury SUV driving on a highway at sunset', blurb: 'A premium luxury SUV for weddings, VIP movement, events and special occasions.', specs: ['Luxury SUV', 'Events & VIP'] },
  { slug: 'foton-bus', name: 'Foton High-Roof Bus', type: 'Commercial', filter: 'commercial', local: '/assets/img/fleet/commercial-bus', alt: 'Two white Foton high-roof passenger buses parked side by side', blurb: 'Passenger buses for staff transport, group movement and events.', specs: ['Passenger bus', 'Staff & group transport'] },
];

// Vehicle hiring price list (client-supplied, Ibadan routes, prices per trip in Naira).
// Editable in Admin > Price list once Supabase is connected.
const R = ['Ibadan to Ibadan|Within Ibadan', 'Ibadan to Lagos Mainland|Lagos Mainland', 'Ibadan to Lagos Island|Lagos Island', 'Ibadan to Ilorin|Ilorin', 'Ibadan to Ogbomoso|Ogbomoso', 'Ibadan to Ilesha|Ilesha', 'Ibadan to Akure|Akure', 'Ibadan to Ekiti|Ekiti', 'Ibadan to Ado-Ekiti|Ado-Ekiti'];
const rows = prices => R.map((r, i) => { const [route, dest] = r.split('|'); return [route, dest, prices[i][0], prices[i][1]]; });
export const priceClasses = [
  // Sedan: exact price per route, per day (client price list, Dec 2026), plus hourly hire within Ibadan
  { cls: 'Sedan', slug: 'sedan', note: 'Seat-down sedan cars (2012–2015 models, e.g. 2014 Hyundai Elantra)', models: ['Toyota Camry', 'Toyota Avalon', 'Hyundai Elantra', 'Hyundai Sonata', 'Honda Accord', 'Honda Civic'],
    unit: 'per day', hourly: 20000,
    routes: [['Ibadan to Ibadan', 'Within Ibadan', 80000, 80000], ['Ibadan to Lagos Mainland', 'Lagos Mainland', 120000, 120000], ['Ibadan to Lagos Island', 'Lagos Island', 150000, 150000], ['Ibadan to Ilorin', 'Ilorin', 160000, 160000], ['Ibadan to Ogbomoso / Oyo', 'Ogbomoso / Oyo', 130000, 130000], ['Ibadan to Ilesa / Osogbo / Ile-Ife', 'Ilesa / Osogbo / Ile-Ife', 120000, 120000], ['Ibadan to Akure / Ondo', 'Akure / Ondo', 140000, 140000], ['Ibadan to Ado-Ekiti', 'Ado-Ekiti', 180000, 180000]] },
  { cls: 'Mini SUV', slug: 'mini-suv', note: 'Compact SUVs', models: ['Toyota RAV4', 'Toyota Venza', 'Honda CR-V', 'Hyundai Tucson', 'Hyundai Santa Fe'],
    routes: rows([[75000, 80000], [145000, 165000], [160000, 180000], [150000, 160000], [122000, 130000], [140000, 150000], [160000, 160000], [170000, 170000], [180000, 190000]]) },
  { cls: 'SUV', slug: 'suv', note: 'Full-size SUVs', models: ['Toyota Highlander', 'Toyota Prado', 'Lexus GX460', 'Kia Sorento'],
    routes: rows([[110000, 140000], [190000, 250000], [220000, 250000], [200000, 220000], [170000, 200000], [200000, 230000], [215000, 250000], [215000, 280000], [250000, 300000]]) },
  { cls: 'Space Bus', slug: 'space-bus', note: 'Spacious minivans for families and groups', models: ['Toyota Sienna', 'Honda Odyssey', 'Kia Carnival'],
    routes: rows([[100000, 180000], [200000, 250000], [220000, 250000], [150000, 200000], [200000, 250000], [210000, 250000], [215000, 250000], [280000, 300000], [300000, 350000]]) },
];

export const gallery = [
  { id: '/assets/img/services/hiring-bmw', cat: 'luxury', alt: 'Black luxury saloon car on a city road at night', w: 1432, h: 1160 },
  { id: '/assets/img/services/luxury-bentley', cat: 'luxury', alt: 'Dark luxury SUV driving on a highway at sunset', w: 1596, h: 1062 },
  { id: '/assets/img/services/executive-lincoln', cat: 'luxury', alt: 'Black executive saloon parked outside a modern hotel at night', w: 1256, h: 1030 },
  { id: '/assets/img/services/freight-truck', cat: 'freight', alt: 'White articulated truck on a highway at sunset', w: 1444, h: 1228 },
  { id: '/assets/img/services/detailing-team', cat: 'detailing', alt: 'Two detailers cleaning and polishing a white luxury car', w: 1842, h: 1192 },
  { id: '/assets/img/services/detailing-foam', cat: 'detailing', alt: 'Black sports car covered in cleaning foam in a detailing studio', w: 2000, h: 1107 },
  { id: '/assets/img/fleet/rav4', cat: 'transport', alt: 'White Toyota RAV4 SUV parked outside a modern glass building', w: 1600, h: 1050 },
  { id: '/assets/img/services/detailing-interior', cat: 'interiors', alt: 'Gloved hand cleaning a tan leather car interior with a brush', w: 1934, h: 1230 },
  { id: '/assets/img/services/supply-dock', cat: 'logistics', alt: 'Forklift loading pallets at a distribution centre', w: 1808, h: 1168 },
  { id: '/assets/img/fleet/family', cat: 'transport', alt: 'White Toyota Sienna minivan on a coastal road at sunset', w: 1600, h: 1050 },
  { id: '/assets/img/services/detailing-gwagon', cat: 'detailing', alt: 'Black luxury SUV being pressure-washed in a detailing bay', w: 934, h: 1204 },
  { id: '/assets/img/fleet/commercial-bus', cat: 'commercial', alt: 'Two white high-roof passenger buses parked side by side', w: 1600, h: 1050 },
  { id: '/assets/img/services/freight-highway', cat: 'freight', alt: 'White curtain-sider truck on a highway under a blue sky', w: 2000, h: 974 },
  { id: '/assets/img/services/detailing-seat', cat: 'interiors', alt: 'Gloved detailer vacuuming a cream leather car seat', w: 1684, h: 992 },
  { id: '/assets/img/services/supply-dock-2', cat: 'logistics', alt: 'Palletised goods at a warehouse loading dock', w: 1614, h: 1076 },
  { id: '/assets/img/services/detailing-exterior', cat: 'detailing', alt: 'Detailer pressure-washing a foam-covered black SUV', w: 2000, h: 1127 },
  { id: '/assets/img/fleet/suv', cat: 'transport', alt: 'Blue Mitsubishi compact SUV parked at sunset', w: 1600, h: 1050 },
  { id: '/assets/img/services/detailing-carpet', cat: 'interiors', alt: 'Detailer vacuuming the carpet of a car interior', w: 1132, h: 778 },
  { id: '/assets/img/fleet/family-grey', cat: 'transport', alt: 'Grey Toyota Sienna minivan parked on a paved driveway', w: 1600, h: 1050 },
  { id: '/assets/img/fleet/economy', cat: 'transport', alt: 'Silver Honda Civic saloon car', w: 1600, h: 1050 },
];

export const galleryCats = [
  ['all', 'All'], ['luxury', 'Luxury & SUVs'], ['transport', 'Transportation'], ['freight', 'Freight trucks'], ['commercial', 'Commercial'],
  ['detailing', 'Detailing & washing'], ['interiors', 'Interiors'], ['logistics', 'Logistics operations'],
];

// WhatsApp pre-filled messages
export const waMessages = {
  general: 'Hello LNK Imperial Logistics Ltd. I would like to enquire about your services. Please provide more information about your available options and pricing.',
  hiring: 'Hello LNK Imperial Logistics Ltd. I would like to enquire about hiring a vehicle. Please share the available vehicle options, pricing and requirements.',
  freight: 'Hello LNK Imperial Logistics Ltd. I would like to enquire about freight trucking for my goods. Please let me know what details you need to provide a quote.',
  detailing: 'Hello LNK Imperial Logistics Ltd. I would like to book or enquire about car detailing. Please share your available detailing options and pricing.',
  supply: 'Hello LNK Imperial Logistics Ltd. I would like to discuss supply chain and logistics support for my business. Please let me know how we can proceed.',
};
