"""Regenerate supabase/migrations/20261208000200_seed.sql from public/assets/data/site-data.json (run after node build/build.mjs)."""
import json, os
root = os.path.join(os.path.dirname(__file__), '..')
d = json.load(open(os.path.join(root, 'public/assets/data/site-data.json')))
q = lambda s: "'" + str(s).replace("'", "''") + "'"
fl = [f"({q(f['slug'])},{q(f['name'])},{q(f['type'])},{q(f['filter'])},{q(f['blurb'])},{q(f['image'])},{q(f['alt'])},{q(f['price']) if f.get('price') else 'null'},false,{(i+1)*10})" for i, f in enumerate(d['fleet'])]
gl = [f"({q(g['image'])},{q(g['alt'])},{q(g['cat'])},true,{(i+1)*10})" for i, g in enumerate(d['gallery'])]
sql = "-- Seed data generated from build/content.mjs\n"
sql += "insert into public.vehicle_categories (slug, name, type_label, filter_group, description, image_url, image_alt, price_display, is_illustrative, sort_order) values\n" + ",\n".join(fl) + "\non conflict (slug) do nothing;\n\n"
sql += "insert into public.gallery_images (image_url, alt_text, category, is_illustrative, sort_order)\nselect * from (values\n" + ",\n".join(gl) + "\n) as v(image_url, alt_text, category, is_illustrative, sort_order)\nwhere not exists (select 1 from public.gallery_images);\n"
pcs = d.get('priceClasses') or []
rows = []
for ci, c in enumerate(pcs):
    for i, r in enumerate(c['routes']):
        rows.append(f"({q(c['cls'])},{q(r[0])},{q(r[1])},{r[2]},{r[3]},{(ci+1)*100 + (i+1)*10})")
    if c.get('hourly'):
        rows.append(f"({q(c['cls'])},{q('Within Ibadan, per hour')},{q('Hourly')},{c['hourly']},{c['hourly']},{(ci+1)*100 + 95})")
if rows:
    sql += "\ninsert into public.route_prices (vehicle_class, route, destination, price_min, price_max, sort_order)\nselect * from (values\n" + ",\n".join(rows) + "\n) as v(vehicle_class, route, destination, price_min, price_max, sort_order)\nwhere not exists (select 1 from public.route_prices);\n"
open(os.path.join(root, 'supabase/migrations/20261208000200_seed.sql'), 'w').write(sql)
print('seed written')
