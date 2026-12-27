/**
 * One-off: fills the database and the R2 bucket from exports/seed/data.json, exports/site-files/ and exports/site-photos/.
 * node scripts/seed.mjs            makes exports/seed/seed.sql and exports/seed/r2.json
 * node scripts/seed.mjs --local    ...and loads them into the local copy (--remote: into Cloudflare)
 * Refuses to load into a database that already has pallets, so it can never overwrite the client's edits.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const where = process.argv.find((a) => a === '--local' || a === '--remote');
const out = 'exports/seed', DB = 'greystonepallets-db', BUCKET = 'greystonepallets-media';
const wrangler = (...a) => execFileSync('npx', ['wrangler', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' }, maxBuffer: 1e8 });
const { pallets, press } = JSON.parse(fs.readFileSync(`${out}/data.json`, 'utf8'));
const q = (v) => (v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const insert = (table, row) => `INSERT INTO ${table} (${Object.keys(row).join(', ')}) VALUES (${Object.values(row).map(q).join(', ')});`;
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const sql = [], r2 = [];

// Photos: WebP in the same sizes the admin makes
const media = new Map();
fs.rmSync(`${out}/media`, { recursive: true, force: true }); fs.mkdirSync(`${out}/media`, { recursive: true });
const wanted = new Map(pallets.flatMap((p) => [...p.photos, ...(p.thumb ? [p.thumb] : [])].map((f) => [f.file, { ...f, pallet: p.title }])));
let id = 0;
for (const f of wanted.values()) media.set(f.file, ++id);
const rows = await Promise.all([...wanted.values()].map(async (f) => {
  const src = `exports/site-photos/${f.file}`, meta = await sharp(src).metadata(), base = slugify(path.basename(f.file).replace(/(-scaled)?(-e\d+)?\.\w+$/, ''));
  const top = Math.min(1600, meta.width), widths = [...new Set([480, 960, 1600].map((n) => Math.min(n, top)))], key = `pallets/${base}`;
  await Promise.all(widths.map(async (w) => { const file = `${out}/media/${base}-${w}.webp`; await sharp(src).resize(w).webp({ quality: 84 }).toFile(file); r2.push({ key: `${key}-${w}.webp`, file }); }));
  return insert('media', { id: media.get(f.file), key, alt: f.alt || f.pallet, width: top, height: Math.round((meta.height * top) / meta.width), widths: JSON.stringify(widths), filename: path.basename(f.file) });
}));
sql.push(...rows);

// Downloads and videos
const TYPES = { '.pdf': 'application/pdf', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4' };
const files = fs.readdirSync('exports/site-files', { recursive: true }).map(String).filter((f) => TYPES[path.extname(f)]).sort();
for (const f of files) { r2.push({ key: `files/${f}`, file: `exports/site-files/${f}` }); sql.push(insert('files', { key: f, name: path.basename(f), type: TYPES[path.extname(f)], size: fs.statSync(`exports/site-files/${f}`).size })); }

const SHEETS = { '2-rod-valve-48x40': '2-ROD-VALVE-48-X-40', '45x45-nestable': '45X45-NESTABLE', '45x45-treadlok': '45X45-TREADLOK', 'auto-45x48': 'AUTO-45X48', 'export-nestable-48x40': 'EXPORT-NESTABLE-48-X-40', 'flatdeck-nestable-48x40': '48-X-40-FLATDECK-NESTABLE',
  'gs-1100x1200-hd': 'GS-1100-X-1200-HD-1', 'gs-37x32': 'GS-37-X-32-ALL-RODS', 'gs-37x37': 'GS-37-X-37-ALL-RODS', 'gs-40x32': 'GS-40-X-32-ALL-RODS', 'gs-48x40-dual-deck': 'NEW-DUAL-DECK-48X40', 'gs-48x40': 'GS-48-X-40-ALL-RODS', 'gs-48x45-full-lip': 'GS-48-X-45-FULL-LIP',
  'gs-48x45-no-lip': 'GS-48-X-45-NO-LIP', 'gs-48x45-partial-lip': 'GS-48-X-45-PARTIAL-LIP', 'gs-48x48': 'GS_48X48', 'gs-56x44': 'NEW-GS-56-X-44', 'gs-mvp-48x40': 'GS-MVP-48-X-40-ALL-RODS', 'keg-pallet-44x30': 'KEG-PALLET-44-X-30',
  'mid-duty-3-runner-48x40-0-rod': 'MID-DUTY-3-RUNNER-48-X-40', 'nestable-3-runner': 'NESTABLE-3-RUNNER', 'wdp-48x40-5-runner': 'WDP-48X40_5-Runner' };
for (const p of pallets) {
  const sheet = `data-sheets/${SHEETS[p.slug]}.pdf`;
  if (!files.includes(sheet)) throw new Error(`No data sheet for ${p.slug}`);
  if (p.spin && !fs.existsSync(`public/spins/${p.spin}/spin.json`)) throw new Error(`No 360 view for ${p.slug}`);
  sql.push(insert('pallets', { slug: p.slug, title: p.title, status: 'published', published_at: p.date, category: p.category, image_id: media.get((p.thumb ?? p.photos[0]).file), gallery: JSON.stringify(p.photos.map((f) => media.get(f.file))), spin: p.spin, data_sheet: `/files/${sheet}`, versions: JSON.stringify(p.versions) }));
}
// Already sent by the old site: 'sent' means they can never be emailed again.
for (const p of press) {
  for (const [, f] of p.content.matchAll(/\/files\/([^"]+)"/g)) if (!files.includes(f)) throw new Error(`${p.slug} links to a missing file: ${f}`);
  sql.push(insert('press_releases', { slug: p.slug, title: p.title.replace(/\u200b/g, ''), status: 'published', published_at: p.date, content: p.content, notify_state: 'sent' }));
}
fs.writeFileSync(`${out}/seed.sql`, sql.join('\n') + '\n'); fs.writeFileSync(`${out}/r2.json`, JSON.stringify(r2, null, 1));
console.log(`${pallets.length} pallets, ${press.length} press releases, ${media.size} photos, ${files.length} files`);

if (where) {
  const n = JSON.parse(wrangler('d1', 'execute', DB, where, '--json', '--command', 'SELECT COUNT(*) AS n FROM pallets'))[0].results[0].n;
  if (n) { console.error(`This database already has ${n} pallets. Nothing was loaded.`); process.exit(1); }
  wrangler('r2', 'bulk', 'put', BUCKET, '-f', `${out}/r2.json`, where);
  wrangler('d1', 'execute', DB, where, '--yes', '--file', `${out}/seed.sql`);
  console.log(`Loaded (${where.slice(2)}).`);
}
