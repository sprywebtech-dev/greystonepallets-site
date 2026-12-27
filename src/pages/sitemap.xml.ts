/** Sitemap of every public page, including the ones added in the admin. */
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { CATEGORIES, SITE } from '../data/site';
import { db } from '../lib/db';
export const prerender = false;
export const GET: APIRoute = async () => {
  const live = (path: string, table: string) => db().prepare(`SELECT '${path}'||slug||'/' AS path, updated_at FROM ${table} WHERE status='published' ORDER BY published_at DESC`);
  const rows = (await db().batch<{ path: string; updated_at: string }>([live('/pallet-products/', 'pallets'), live('/press-release/', 'press_releases')])).flatMap((r) => r.results);
  const fixed = ['/', '/pallet-products/', ...CATEGORIES.map((c) => `/pallet-category/${c.slug}/`), '/about/', '/about/corporate/', '/about/management-team/', '/investors/', '/press-releases/', '/contact/', '/jobs/', '/privacy-policy-2/', ...(await getCollection('pages')).map((p) => `/${p.id}/`)];
  const urls = [...fixed.map((p) => `<url><loc>${SITE.url}${p}</loc></url>`), ...rows.map((r) => `<url><loc>${SITE.url}${r.path}</loc><lastmod>${r.updated_at.slice(0, 10)}</lastmod></url>`)];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('\n')}</urlset>`, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
};
