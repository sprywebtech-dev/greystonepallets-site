/** Structured data (schema.org JSON-LD). Business facts come from the original greystonepallets.com. */
import { CATEGORIES, SITE } from '../data/site';
import type { Media, PalletRow, PressRelease } from './db';
import { mediaUrl } from './format';
import { describe, num, versionsOf, type Version } from './pallets';

export const abs = (path: string) => new URL(path, SITE.url).href;
export const jsonLd = (data: object) => JSON.stringify(data).replace(/</g, '\\u003c');

const BUSINESS = `${SITE.url}/#organization`;
const address = (a: { street: string; city: string; region: string; zip: string }) => ({ '@type': 'PostalAddress', streetAddress: a.street, addressLocality: a.city, addressRegion: a.region, postalCode: a.zip, addressCountry: 'US' });
const phone = (href: string) => href.replace('tel:', '');

const business = {
  '@type': 'Corporation', '@id': BUSINESS, name: SITE.name, legalName: 'Greystone Logistics, Inc.', alternateName: ['Greystone Logistics', 'Greystone Manufacturing'], url: `${SITE.url}/`, tickerSymbol: 'OTCQB:GLGI',
  description: 'Manufacturer of plastic pallets made from 100% recycled plastic in Bettendorf, Iowa.',
  logo: { '@type': 'ImageObject', url: abs('/logo.png'), width: 600, height: 132 }, image: abs('/logo.png'),
  telephone: phone(SITE.phoneHref), email: SITE.email, address: address(SITE.corporate),
  location: [
    { '@type': 'Place', name: 'Manufacturing Plant', address: address(SITE.plant), telephone: phone(SITE.phoneHref), hasMap: SITE.plant.map },
    { '@type': 'Place', name: 'Corporate Office', address: address(SITE.corporate), telephone: phone(SITE.corporate.phoneHref), hasMap: SITE.corporate.map },
  ],
  contactPoint: [
    { '@type': 'ContactPoint', contactType: 'sales', telephone: phone(SITE.phoneHref), email: SITE.email, areaServed: 'US' },
    { '@type': 'ContactPoint', contactType: 'investor relations', telephone: phone(SITE.corporate.phoneHref), email: SITE.corporate.email },
  ],
  hasCredential: { '@type': 'EducationalOccupationalCredential', name: 'ISO 9001:2015', credentialCategory: 'certification' },
  sameAs: [SITE.facebook, SITE.linkedin],
};
const website = { '@type': 'WebSite', '@id': `${SITE.url}/#website`, name: SITE.name, url: `${SITE.url}/`, inLanguage: 'en-US', publisher: { '@id': BUSINESS } };
export const siteGraph = (extra: object[]) => ({ '@context': 'https://schema.org', '@graph': [business, website, ...extra] });

export const breadcrumbSchema = (items: { label: string; href: string }[]) => ({
  '@type': 'BreadcrumbList', itemListElement: [{ label: 'Home', href: '/' }, ...items].map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.label, item: abs(c.href) })),
});

/** 'YYYY-MM-DD HH:MM:SS' in US Central time → ISO date with the right summer or winter offset. */
export function centralIso(d: string) {
  const local = d.replace(' ', 'T');
  const zone = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', timeZoneName: 'longOffset' }).formatToParts(new Date(`${local}-06:00`)).find((p) => p.type === 'timeZoneName')!.value;
  return local + zone.replace('GMT', '');
}
/** updated_at is UTC. A release dated after its last edit was last changed when it was published. */
export const modifiedIso = (p: { updated_at: string; published_at: string }) => { const u = `${p.updated_at.replace(' ', 'T')}Z`, pub = centralIso(p.published_at); return new Date(u) > new Date(pub) ? u : pub; };

export function pressSchema(p: PressRelease, description: string) {
  const url = abs(`/press-release/${p.slug}/`);
  return { '@type': 'NewsArticle', '@id': `${url}#article`, headline: p.title, description, url, mainEntityOfPage: url, inLanguage: 'en-US', image: [abs('/og-default.jpg')], datePublished: centralIso(p.published_at), dateModified: modifiedIso(p), author: { '@id': BUSINESS }, publisher: { '@id': BUSINESS } };
}

const measure = (value: string, unitCode: string) => { const n = num(value); return n === null ? undefined : { '@type': 'QuantitativeValue', value: n, unitCode }; };
/** One version as a Product. The price only appears once one has been entered in the admin. */
function product(p: PalletRow, v: Version, url: string, name: string, shared: object) {
  const price = num(v.price);
  const loads = ([['Static load', v.static_lbs], ['Dynamic load', v.dynamic_lbs], ['Racking capacity', v.racking_lbs]] as const).flatMap(([label, s]) => { const n = num(s); return n === null ? [] : [{ '@type': 'PropertyValue', name: label, value: n, unitCode: 'LBR', unitText: 'lbs' }]; });
  const counts = ([['Grommets, top deck', v.grommets_top], ['Grommets, bottom runners', v.grommets_bottom], ["Pallets per 53' trailer", v.trailer_qty], ["Pallets per 40' container", v.container_qty]] as const).flatMap(([label, s]) => (s && s !== 'N/A' ? [{ '@type': 'PropertyValue', name: label, value: num(s) ?? s }] : []));
  return {
    '@type': 'Product', name, sku: v.part, mpn: v.part, url, ...shared,
    // schema.org has no "length": depth is the pallet's length, as in Google's product data.
    depth: measure(v.length_in, 'INH'), width: measure(v.width_in, 'INH'), height: measure(v.height_in, 'INH'), weight: measure(v.weight_lbs, 'LBR'),
    additionalProperty: [...loads, ...counts],
    ...(price && { offers: { '@type': 'Offer', url, price: price.toFixed(2), priceCurrency: 'USD', availability: 'https://schema.org/InStock', itemCondition: 'https://schema.org/NewCondition', seller: { '@id': BUSINESS } } }),
  };
}
/** A pallet with one version is a Product; with several, a ProductGroup with one Product per part number. */
export function palletSchema(p: PalletRow, photos: Media[], poster = '') {
  const url = abs(`/pallet-products/${p.slug}/`), versions = versionsOf(p), category = CATEGORIES.find((c) => c.slug === p.category)?.name ?? '';
  const image = [...(p.image ? [p.image, ...photos] : photos).map((m) => mediaUrl(m, 1600)), ...(poster ? [poster] : [])].filter((s, i, a) => a.indexOf(s) === i).map(abs);
  const shared = { description: p.seo_description || describe(p, category), image, brand: { '@type': 'Brand', name: SITE.name }, manufacturer: { '@id': BUSINESS }, category, material: '100% recycled plastic', countryOfOrigin: { '@type': 'Country', name: 'US' } };
  if (versions.length === 1) return { '@id': `${url}#product`, ...product(p, versions[0], url, p.title, shared) };
  return { '@type': 'ProductGroup', '@id': `${url}#product`, name: p.title, url, productGroupID: p.slug, ...shared, hasVariant: versions.map((v) => product(p, v, url, `${p.title} ${v.tab}`, { image, description: shared.description })) };
}
export const listSchema = (name: string, items: PalletRow[]) => ({
  '@type': 'ItemList', name, numberOfItems: items.length, itemListElement: items.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p.title, url: abs(`/pallet-products/${p.slug}/`) })),
});
