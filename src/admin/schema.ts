/**
 * Every content type the client can edit, and its fields. The list screens, the edit form and the save handler all read
 * this file, so adding a column means: a migration, one line here, and showing it on the page.
 */
import { CATEGORIES } from '../data/site';
export type Field = {
  name: string; label: string; help?: string; required?: boolean; side?: boolean; max?: number;
  kind: 'text' | 'textarea' | 'rich' | 'slug' | 'image' | 'gallery' | 'status' | 'date' | 'select' | 'file' | 'versions';
  options?: { value: string; label: string }[];
};
export interface Type { key: string; table: string; one: string; many: string; title: string; order: string; path: string; image?: boolean; dated?: boolean; hint?: string; fields: Field[] }

const status: Field = { name: 'status', label: 'Status', kind: 'status', side: true };
const date: Field = { name: 'published_at', label: 'Date', kind: 'date', side: true, help: 'Newest dates are shown first.' };
const slug: Field = { name: 'slug', label: 'Web address', kind: 'slug', side: true, help: 'Filled in from the title. Changing it later breaks existing links to this page.' };
const seo: Field[] = [
  { name: 'seo_title', label: 'SEO Title', kind: 'text', max: 70, help: 'Optional. Shown in search results and the browser tab. Leave empty to use the title.' },
  { name: 'seo_description', label: 'SEO Description', kind: 'textarea', max: 170, help: 'Optional. One or two sentences shown in search results. Leave empty to have it written from the page.' },
];
const title: Field = { name: 'title', label: 'Title', kind: 'text', required: true };

export const TYPES: Type[] = [
  { key: 'pallets', table: 'pallets', one: 'pallet', many: 'Pallets', title: 'title', order: 'published_at DESC, id DESC', path: '/pallet-products/', image: true, hint: 'Shown on the Pallets page in this order, newest date first.', fields: [
    title, { name: 'versions', label: 'Part numbers, figures and prices', kind: 'versions', required: true, help: 'One box per version. Prices are optional: as soon as you enter one it is shown on the pallet page and given to Google.' },
    { name: 'data_sheet', label: 'Data sheet', kind: 'file', help: 'A PDF. Upload one, or paste a link.' }, { name: 'gallery', label: 'Photos under the 360° view', kind: 'gallery' }, ...seo,
    status, { name: 'category', label: 'Category', kind: 'select', required: true, side: true, options: CATEGORIES.map((c) => ({ value: c.slug, label: c.name })) },
    { name: 'image_id', label: 'Photo in the pallet list', kind: 'image', side: true }, { name: 'spin', label: '360° view', kind: 'select', side: true, options: [{ value: '', label: 'None: show the photos only' }, ...__SPINS__.map((s) => ({ value: s, label: s }))], help: 'A new 360° view is prepared by your web developer.' }, date, slug ] },
  { key: 'press', table: 'press_releases', one: 'press release', many: 'Press releases', title: 'title', order: 'published_at DESC, id DESC', path: '/press-release/', dated: true, fields: [
    title, { name: 'content', label: 'Press release', kind: 'rich', required: true }, ...seo, status, date, slug ] },
];
export const typeByKey = (key?: string) => TYPES.find((t) => t.key === key);
