import type { Media } from './db';

export const mediaUrl = (m: Media, width: number) => `/media/${m.key}-${m.widths.find((w) => w >= width) ?? m.widths[m.widths.length - 1]}.webp`;
export const mediaSrcset = (m: Media) => m.widths.map((w) => `/media/${m.key}-${w}.webp ${w}w`).join(', ');

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'" };
export const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&(\w+|#39);/g, (m, e) => ENT[e] ?? m).replace(/\s+/g, ' ').trim();
export const clip = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n).trimEnd() + '...');
export const summary = (html: string, n = 155) => { const t = plain(html); return t.length <= n ? t : t.slice(0, n).replace(/\s+\S*$/, '') + '…'; };
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Dates are stored as US Central local time ('YYYY-MM-DD HH:MM:SS'), so they are read without shifting zones. */
const at = (d: string) => new Date(d.replace(' ', 'T') + (d.length > 10 ? 'Z' : ''));
const fmt = (d: string, o: Intl.DateTimeFormatOptions) => at(d).toLocaleDateString('en-US', { timeZone: 'UTC', ...o });
export const longDate = (d: string) => fmt(d, { month: 'long', day: 'numeric', year: 'numeric' });
export const nowInCentral = () => new Date().toLocaleString('sv-SE', { timeZone: 'America/Chicago' });
export const slugify = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f’'"“”]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 200);

/**
 * Press release text as shown on the page: headings get an id (so a section can be linked to) and never skip a level under the
 * page's one h1, and photos load as they are scrolled to.
 */
export function articleHtml(html: string) {
  let last = 1; const used = new Set(['main', 'site-nav']);
  return html.replace(/<h([1-6])>([\s\S]*?)<\/h\1>/g, (_, n, inner) => {
    if (!plain(inner)) return '';
    const level = Math.min(Math.max(Number(n), 2), last + 1), base = slugify(plain(inner)).slice(0, 60).replace(/-+$/, '') || 'section'; last = level;
    let id = base; for (let i = 2; used.has(id); i++) id = `${base}-${i}`; used.add(id);
    return `<h${level} id="${id}">${inner}</h${level}>`;
  }).replace(/<img (?![^>]*\bloading=)/g, '<img loading="lazy" decoding="async" ');
}
