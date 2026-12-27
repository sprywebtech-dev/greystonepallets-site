import { env } from 'cloudflare:workers';
import { db } from '../lib/db';
import { nowInCentral, slugify } from '../lib/format';
import { extension, fileSize, MAX_UPLOAD, TYPES } from '../lib/files';
import { num, SPECS, type Version } from '../lib/pallets';
import { sanitize } from '../lib/sanitize';
import type { Type } from './schema';

export class Invalid extends Error {}
const ids = (v: unknown) => (Array.isArray(v) ? [...new Set(v.map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 500) : []);

/** Drops empty versions and unknown figures; every version needs a part number, and a price must be a number. */
function versions(v: unknown) {
  const list = (Array.isArray(v) ? v.slice(0, 20) : []).map((x) => Object.fromEntries(SPECS.map(({ key }) => [key, String(x?.[key] ?? '').trim().slice(0, 120)])) as Version).filter((x) => Object.values(x).some(Boolean));
  for (const x of list) {
    if (!x.part) throw new Invalid('Please fill in the part number of every version.');
    if (list.length > 1 && !x.tab) throw new Invalid('Please give every version a tab name.');
    if (x.price && !((num(x.price) ?? 0) > 0)) throw new Invalid(`The price of ${x.part} must be a number, for example 85 or 85.50.`);
  }
  return list.length ? JSON.stringify(list) : '';
}

/** Validate and save one item. Table and column names come only from the schema, never from the request. */
export async function saveItem(type: Type, id: number | null, input: Record<string, unknown>): Promise<number> {
  const row: Record<string, unknown> = {};
  const str = (k: string) => (typeof input[k] === 'string' ? (input[k] as string).replace(/\r\n/g, '\n').trim() : '');
  for (const f of type.fields) {
    if (f.kind === 'gallery') row[f.name] = JSON.stringify(ids(input[f.name]));
    else if (f.kind === 'versions') row[f.name] = versions(input[f.name]);
    else if (f.kind === 'image') row[f.name] = Number(input[f.name]) || null;
    else if (f.kind === 'status') row[f.name] = input[f.name] === 'published' ? 'published' : 'draft';
    else if (f.kind === 'select') row[f.name] = f.options!.some((o) => o.value === input[f.name]) ? input[f.name] : '';
    else if (f.kind === 'rich') row[f.name] = await sanitize(str(f.name));
    else if (f.kind === 'date') { const v = str(f.name).replace('T', ' '); row[f.name] = /^\d{4}-\d\d-\d\d \d\d:\d\d(:\d\d)?$/.test(v) ? (v.length === 16 ? `${v}:00` : v) : nowInCentral(); }
    else if (f.kind === 'slug') row[f.name] = slugify(str(f.name) || str(type.title));
    else row[f.name] = str(f.name);
    if (f.required && !row[f.name]) throw new Invalid(`Please fill in “${f.label}”.`);
    if (f.kind === 'file' && row[f.name] && !/^(https:\/\/|\/files\/)/i.test(String(row[f.name]))) throw new Invalid(`“${f.label}” must be an uploaded file or a link that starts with https://`);
    if (f.kind === 'slug') {
      if (!row[f.name]) throw new Invalid('Please enter a web address using letters or numbers.');
      if (await db().prepare(`SELECT 1 FROM ${type.table} WHERE slug=? AND id<>?`).bind(row[f.name], id ?? 0).first()) throw new Invalid(`The web address “${row[f.name]}” is already used. Please choose another.`);
    }
  }
  const cols = Object.keys(row), values = Object.values(row);
  if (!id) return (await db().prepare(`INSERT INTO ${type.table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')}) RETURNING id`).bind(...values).first<number>('id'))!;
  const r = await db().prepare(`UPDATE ${type.table} SET ${cols.map((c) => `${c}=?`).join(', ')}, updated_at=datetime('now') WHERE id=?`).bind(...values, id).run();
  if (!r.meta.changes) throw new Invalid('This item no longer exists.');
  return id;
}

const looksRight: Record<string, (h: string) => boolean> = { pdf: (h) => h.includes('%PDF'), mp4: (h) => h.slice(4, 8) === 'ftyp', mp3: (h) => h.startsWith('ID3') || (h.charCodeAt(0) === 255 && h.charCodeAt(1) >= 224) };
/** Store one PDF, MP3 or MP4. The body goes straight to storage, so a large video never has to fit in memory. */
export async function saveFile(request: Request) {
  const name = decodeURIComponent(request.headers.get('X-File-Name') ?? '').slice(0, 200), ext = extension(name), size = Number(request.headers.get('Content-Length'));
  if (!TYPES[ext]) throw new Invalid('Please choose a PDF, MP3 or MP4 file.');
  if (!size || !request.body) throw new Invalid('That file is empty.');
  if (size > MAX_UPLOAD) throw new Invalid(`That file is too big (${fileSize(size)}). The limit is ${fileSize(MAX_UPLOAD)}.`);
  const folder = new Date().toISOString().slice(0, 7).replace('-', '/'), base = slugify(name.replace(/\.\w+$/, '')) || 'file';
  let key = `${folder}/${base}.${ext}`; if (await env.MEDIA.head(`files/${key}`)) key = `${folder}/${base}-${crypto.randomUUID().slice(0, 6)}.${ext}`;
  await env.MEDIA.put(`files/${key}`, request.body as any, { httpMetadata: { contentType: TYPES[ext] } });
  const start = await env.MEDIA.get(`files/${key}`, { range: { offset: 0, length: Math.min(16, size) } });
  if (!looksRight[ext](new TextDecoder('latin1').decode(await start!.arrayBuffer()))) { await env.MEDIA.delete(`files/${key}`); throw new Invalid(`That does not look like a working ${ext.toUpperCase()} file.`); }
  await db().prepare('INSERT INTO files (key, name, type, size) VALUES (?,?,?,?)').bind(key, name, TYPES[ext], size).run();
  return { url: `/files/${key}`, name: name.replace(/\.\w+$/, ''), video: ext === 'mp4' };
}

/** Store one uploaded photo. The browser has already made the WebP sizes. */
export async function saveMedia(data: FormData) {
  const files = [...data.entries()].filter(([k, v]) => /^w\d+$/.test(k) && v instanceof File).map(([k, v]) => ({ w: Number(k.slice(1)), file: v as unknown as File })).sort((a, b) => a.w - b.w);
  const width = Number(data.get('width')), height = Number(data.get('height'));
  if (!files.length || files.length > 4 || !(width > 0 && width < 20000) || !(height > 0 && height < 20000)) throw new Invalid('That photo could not be read.');
  const buffers = await Promise.all(files.map(async (f) => ({ w: f.w, data: await f.file.arrayBuffer() })));
  for (const b of buffers) { const h = new TextDecoder('latin1').decode(b.data.slice(0, 12)); if (b.w > 4000 || b.data.byteLength > 6e6 || !h.startsWith('RIFF') || !h.endsWith('WEBP')) throw new Invalid('That photo could not be read.'); }
  const filename = String(data.get('filename') ?? '').slice(0, 200), base = slugify(filename.replace(/\.\w+$/, '')) || 'photo';
  const key = `${new Date().toISOString().slice(0, 7).replace('-', '/')}/${base.slice(0, 60)}-${crypto.randomUUID().slice(0, 8)}`;
  await Promise.all(buffers.map((b) => env.MEDIA.put(`${key}-${b.w}.webp`, b.data, { httpMetadata: { contentType: 'image/webp' } })));
  const alt = String(data.get('alt') ?? '').trim().slice(0, 300) || base.replace(/-/g, ' ');
  const id = await db().prepare('INSERT INTO media (key, alt, width, height, widths, filename) VALUES (?,?,?,?,?,?) RETURNING id').bind(key, alt, width, height, JSON.stringify(buffers.map((b) => b.w)), filename).first<number>('id');
  return { id, key, alt, thumb: `/media/${key}-${buffers[0].w}.webp`, large: `/media/${key}-${buffers[Math.min(1, buffers.length - 1)].w}.webp` };
}
