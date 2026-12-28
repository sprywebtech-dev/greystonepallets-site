export const SITE = {
  name: 'Greystone Pallets',
  legalName: 'Greystone Logistics',
  url: 'https://greystonepallets.com',
  /** Added to every page title, as on the original site. */
  titleEnd: 'Greystone Pallets by Greystone Logistics',
  phone: '(563) 332-0052',
  phoneHref: 'tel:+15633320052',
  email: 'sales@greystonelogistics.com',
  /** The address used on the Contact page and the guide pages. */
  salesEmail: 'sales@greystonepallets.com',
  corporate: { street: '1613 East 15th', city: 'Tulsa', region: 'OK', zip: '74120', map: 'https://maps.app.goo.gl/VxN3b2GrZtgxWeVA6', phone: '(918) 583-7441', phoneHref: 'tel:+19185837441', fax: '(918) 583-7442', email: 'investorrelations@greystonelogistics.com' },
  plant: { street: '2601 Shoreline Drive', city: 'Bettendorf', region: 'IA', zip: '52722', map: 'https://maps.app.goo.gl/Abd2rWejcGwfD4Vx5' },
  facebook: 'https://www.facebook.com/GreystonePallets',
  linkedin: 'https://www.linkedin.com/in/greystone-pallets',
};
/** lightGallery is used as-is without a commercial key (owner's decision). */
export const LIGHTGALLERY_LICENSE_KEY = '';
/** Cloudflare Turnstile site key; empty until go-live. */
export const TURNSTILE_SITEKEY: string = import.meta.env.PUBLIC_TURNSTILE_SITEKEY || '0x4AAAAAAHFrFu0eaF7nq-gk';

/** Pallet categories, in menu order. `slug` is the page under /pallet-category/. */
export const CATEGORIES = [
  { slug: 'nestable-export-pallets', name: 'Nestable & Export Pallets' },
  { slug: 'beverage-pallets', name: 'Beverage Pallets' },
  { slug: 'stackable-pallets', name: 'Stackable Pallets' },
  { slug: 'rackable-pallets', name: 'Rackable Pallets' },
  { slug: 'mid-duty-pallets', name: 'Mid-Duty Pallets' },
  { slug: 'drum-pallets', name: 'Drum Pallets' },
];
/** Order of the filter tabs on /pallet-products/. */
export const TAB_ORDER = ['rackable-pallets', 'beverage-pallets', 'mid-duty-pallets', 'nestable-export-pallets', 'drum-pallets', 'stackable-pallets'];

export const MENU: { label: string; href: string; items?: { label: string; href: string }[] }[] = [
  { label: 'Home', href: '/' },
  { label: 'Products', href: '/pallet-products/', items: [...CATEGORIES.map((c) => ({ label: c.name, href: `/pallet-category/${c.slug}/` })), { label: 'Customized Ink Stamping', href: '/customized-ink-stamping/' }] },
  { label: 'About', href: '/about/', items: [{ label: 'About Greystone Pallets', href: '/about/' }, { label: 'Corporate', href: '/about/corporate/' }, { label: 'Management Team', href: '/about/management-team/' }] },
  { label: 'Investors', href: '/investors/' },
  { label: 'Jobs', href: '/jobs/' },
  { label: 'Contact', href: '/contact/' },
];
