#!/usr/bin/env python3
"""One-off: reads the WordPress export and writes exports/seed/data.json (pallets and press releases) for scripts/seed.mjs.
Usage: python3 -I scripts/export-from-wordpress.py   (run from the project folder)"""
import glob, html, json, os, re, xml.etree.ElementTree as E
from urllib.parse import unquote
W = '{http://wordpress.org/export/1.2/}'; C = '{http://purl.org/rss/1.0/modules/content/}encoded'
items = []
for i in E.parse(glob.glob('exports/*.WordPress.*.xml')[0]).iter('item'):
    g = lambda k: i.findtext(W + k) or ''
    items.append(dict(id=g('post_id'), type=g('post_type'), slug=g('post_name'), status=g('status'), date=g('post_date'), title=html.unescape(i.findtext('title') or ''), content=i.findtext(C) or '',
        terms=[c.get('nicename') for c in i.findall('category') if c.get('domain') == 'pallet-category'], meta={m.findtext(W + 'meta_key'): m.findtext(W + 'meta_value') or '' for m in i.findall(W + 'postmeta')}, url=i.findtext(W + 'attachment_url')))
files = {i['id']: i for i in items if i['url']}
upload = lambda a: a['url'].split('/uploads/')[-1]
FIELDS = dict(tab='tab_title', part='pallet_part_number', length_in='length_in', length_mm='length_mm', width_in='width_in', width_mm='width_mm', height_in='height_in', height_mm='height_mm', weight_lbs='weight_lbs', weight_kg='weight_kg',
    static_lbs='static_load_lbs', static_kg='static_load_kg', dynamic_lbs='dynamic_load_lbs', dynamic_kg='dynamic_load_kg', racking_lbs='racking_capsity_', racking_kg='racking_capacity_kg', grommets_top='grommets_top_deck', grommets_bottom='grommets_bottom_runners', trailer_qty='53_trailer_qty', container_qty='40_sea_container_qty')
comma = lambda s: f'{int(s):,}' if re.fullmatch(r'\d{4,}', s) else s
NO_SPIN = {'gs-56x44'}; DUPLICATE = {'mid-duty-3-runner-48x40-0-rod-2'}

pallets = []
for p in items:
    if p['type'] != 'pallet_products' or p['status'] != 'publish' or p['slug'] in DUPLICATE: continue
    m = p['meta']; versions = []
    assert all(f'pallet_0_{f}' in m for f in FIELDS.values()), f"{p['slug']}: a field name is wrong"
    for n in range(int(m['pallet'])):
        q = {k: comma(re.sub(r'\s+', ' ', m.get(f'pallet_{n}_{f}', '')).strip()) for k, f in FIELDS.items()}
        if p['slug'].startswith('mid-duty-3-runner'): q['width_in'], q['width_mm'] = '40', '1,016'  # inches and mm were swapped in WordPress
        versions.append({**q, 'price': ''})
    photos = [files[x] for x in re.findall(r'"(\d+)"', m.get('pallet_images', '')) if x in files]
    thumb = files.get(m.get('_thumbnail_id'))
    ph = lambda a: dict(file=upload(a), alt=a['meta'].get('_wp_attachment_image_alt') or a['title'].replace('-', ' '))
    pallets.append(dict(slug=p['slug'], title=p['title'].replace('×', 'x'), date=p['date'], category=p['terms'][0], versions=versions, photos=[ph(a) for a in photos], thumb=ph(thumb) if thumb else None, spin='' if p['slug'] in NO_SPIN else p['slug']))

def clean(c):
    c = re.sub(r'<!--.*?-->', '', c, flags=re.S)
    c = re.sub(r'<object.*?</object>', '', c, flags=re.S)                                    # embedded PDF frames: the link under each one stays
    c = re.sub(r'<a [^>]*class="wp-block-file__button[^>]*>.*?</a>', '', c, flags=re.S)      # second link to the same file
    c = re.sub(r'href="(https://linkprotect\.cudasvc\.com/[^"]+)"', lambda m: 'href="%s"' % unquote(re.search(r'[?&]a=([^&]+)', html.unescape(m[1]))[1]).replace('&', '&amp;'), c)
    c = re.sub(r'https?://greystonepallets\.com/wp-content/(uploads/|)([^"\'\s<]+)', r'/files/\2', c)
    c = re.sub(r'<video[^>]*src="([^"]+)"[^>]*>', r'<video controls preload="metadata" src="\1">', c)
    c = re.sub(r'<div[^>]*>([^<]*(?:<(?:a|br|strong|em)\b.*?)?)</div>', lambda m: f'<p>{m[1]}</p>' if '<figure' not in m[1] and '<div' not in m[1] else m[0], c, flags=re.S)
    c = re.sub(r'</?div[^>]*>', '', c)
    c = re.sub(r'<(p|figure|h\d|ul|li|br|strong|em)\s[^>]*>', r'<\1>', c)
    c = re.sub(r'\s(rel|class|id|style|aria-\w+|data-[\w-]+)="[^"]*"', '', c)
    return re.sub(r'\n\s*\n+', '\n', re.sub(r'<p>\s*</p>', '', c)).strip()
press = [dict(slug=p['slug'], title=p['title'], date=p['date'], content=clean(p['content'])) for p in items if p['type'] == 'press-release' and p['status'] == 'publish']
os.makedirs('exports/seed', exist_ok=True)
json.dump(dict(pallets=pallets, press=press), open('exports/seed/data.json', 'w'), indent=1, ensure_ascii=False)
print(len(pallets), 'pallets,', len(press), 'press releases')
for p in press: print('--', p['date'][:10], p['title'], '\n  ', p['content'][:1500])
print([(p['slug'], p['category'], len(p['versions']), len(p['photos']), bool(p['thumb'])) for p in pallets])
