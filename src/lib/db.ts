import { env } from 'cloudflare:workers';

export const db = () => env.DB as D1Database;

export interface Media { id: number; key: string; alt: string; width: number; height: number; widths: number[] }
interface Entry { id: number; slug: string; title: string; status: string; published_at: string; seo_title: string; seo_description: string; updated_at: string }
export interface PalletRow extends Entry { category: string; image: Media | null; gallery: string; spin: string; data_sheet: string; versions: string }
export interface PressRelease extends Entry { content: string; notify_state: string }

const MEDIA = `CASE WHEN m.id IS NULL THEN NULL ELSE json_object('id',m.id,'key',m.key,'alt',m.alt,'width',m.width,'height',m.height,'widths',json(m.widths)) END AS image`;
const withImage = <T>(r: any): T => ({ ...r, image: r.image ? JSON.parse(r.image) : null });

export async function all<T>(sql: string, ...args: unknown[]): Promise<T[]> {
  return (await db().prepare(sql).bind(...args).all()).results.map((r) => withImage<T>(r));
}
export async function one<T>(sql: string, ...args: unknown[]): Promise<T | null> {
  const r = await db().prepare(sql).bind(...args).first();
  return r ? withImage<T>(r) : null;
}

/** Photos for a gallery field (JSON array of media ids), in the saved order. */
export async function mediaByIds(json: string): Promise<Media[]> {
  const rows = await all<any>(
    `SELECT m.id, m.key, m.alt, m.width, m.height, m.widths FROM json_each(?) j JOIN media m ON m.id = j.value ORDER BY j.key`,
    json || '[]',
  );
  return rows.map((r) => ({ ...r, widths: JSON.parse(r.widths) }));
}

const LIVE = `x.status='published'`;
const PALLET = `SELECT x.*, ${MEDIA} FROM pallets x LEFT JOIN media m ON m.id=x.image_id`;
export const pallets = (category = '') => all<PalletRow>(`${PALLET} WHERE ${LIVE} AND (?1='' OR x.category=?1) ORDER BY x.published_at DESC, x.id DESC`, category);
export const pallet = (slug: string, drafts = false) => one<PalletRow>(`${PALLET} WHERE x.slug=? ${drafts ? '' : `AND ${LIVE}`}`, slug);

export const press = (limit = 5, offset = 0) => all<PressRelease>(`SELECT * FROM press_releases x WHERE ${LIVE} ORDER BY published_at DESC, id DESC LIMIT ? OFFSET ?`, limit, offset);
export const pressCount = async () => (await db().prepare(`SELECT COUNT(*) AS n FROM press_releases x WHERE ${LIVE}`).first<number>('n')) ?? 0;
export const pressBySlug = (slug: string, drafts = false) => one<PressRelease>(`SELECT * FROM press_releases x WHERE slug=? ${drafts ? '' : `AND ${LIVE}`}`, slug);
