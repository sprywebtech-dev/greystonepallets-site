/** A pallet can come in several versions (runners, rods, seatbelts...), each with its own part number, figures and price. */
import type { PalletRow } from './db';

/** Every figure of a version. The admin form, the pallet page and the product schema all read this list. */
export const SPECS = [
  { key: 'tab', label: 'Tab name', wide: true },
  { key: 'part', label: 'Part number', wide: true },
  { key: 'length_in', label: 'Length (in)' }, { key: 'length_mm', label: 'Length (mm)' },
  { key: 'width_in', label: 'Width (in)' }, { key: 'width_mm', label: 'Width (mm)' },
  { key: 'height_in', label: 'Height (in)' }, { key: 'height_mm', label: 'Height (mm)' },
  { key: 'weight_lbs', label: 'Weight (lbs)' }, { key: 'weight_kg', label: 'Weight (kg)' },
  { key: 'static_lbs', label: 'Static load (lbs)' }, { key: 'static_kg', label: 'Static load (kg)' },
  { key: 'dynamic_lbs', label: 'Dynamic load (lbs)' }, { key: 'dynamic_kg', label: 'Dynamic load (kg)' },
  { key: 'racking_lbs', label: 'Racking capacity (lbs)' }, { key: 'racking_kg', label: 'Racking capacity (kg)' },
  { key: 'grommets_top', label: 'Grommets, top deck' }, { key: 'grommets_bottom', label: 'Grommets, bottom runners' },
  { key: 'trailer_qty', label: "Pallets per 53' trailer" }, { key: 'container_qty', label: "Pallets per 40' container" },
  { key: 'price', label: 'Price in USD (optional)', wide: true },
] as const;
export type Version = Record<(typeof SPECS)[number]['key'], string>;

export const versionsOf = (p: Pick<PalletRow, 'versions'>): Version[] => JSON.parse(p.versions || '[]');
/** '1,220' → 1220; '' and 'N/A' → null. */
export const num = (s = '') => { const n = Number(s.replace(/[,$\s]/g, '')); return s.trim() && Number.isFinite(n) ? n : null; };
export const money = (s: string) => { const n = num(s); return n ? n.toLocaleString('en-US', { style: 'currency', currency: 'USD' }) : ''; };
export const load = (s: string) => (num(s) === null ? s || 'N/A' : `${s} Lbs.`);

/** One or two sentences for search results and the product schema, made from the figures. */
export function describe(p: Pick<PalletRow, 'title' | 'versions'>, category = '') {
  const [v] = versionsOf(p); if (!v) return `${p.title} plastic pallet from Greystone Pallets, made from 100% recycled plastic in the USA.`;
  const kind = category.replace(/ Pallets$/, '').toLowerCase().replace(/&/g, 'and');
  const size = `${v.length_in}" x ${v.width_in}"`;
  return `${p.title}: a ${size} ${kind ? `${kind} ` : ''}pallet made from 100% recycled plastic. Static load ${v.static_lbs} lbs. See it in 360°.`;
}
