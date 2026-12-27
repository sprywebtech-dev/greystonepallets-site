import { Node } from '@tiptap/core';

/** A photo in the text, saved as <figure><img><figcaption>. Keeps its size and link; the caption is optional. */
export const Photo = Node.create({
  name: 'photo', group: 'block', atom: true, draggable: true,
  addAttributes: () => Object.fromEntries(['src', 'alt', 'width', 'height', 'href', 'caption'].map((k) => [k, { default: null, rendered: false }])),
  parseHTML() {
    const read = (img: Element | null, caption = '') => img?.getAttribute('src') ? { src: img.getAttribute('src'), alt: img.getAttribute('alt') ?? '', width: img.getAttribute('width'), height: img.getAttribute('height'), href: img.closest('a')?.getAttribute('href') ?? null, caption } : false;
    return [{ tag: 'figure', getAttrs: (el) => read(el.querySelector('img'), el.querySelector('figcaption')?.textContent?.trim()) }, { tag: 'img[src]', getAttrs: (el) => read(el) }];
  },
  renderHTML({ node }) {
    const { src, alt, width, height, href, caption } = node.attrs;
    const img = ['img', { src, alt: alt ?? '', ...(width && height && { width, height }) }];
    return ['figure', {}, href ? ['a', { href, ...(/^https?:/.test(href) && { target: '_blank', rel: 'noopener' }) }, img] : img, ...(caption ? [['figcaption', {}, caption]] : [])] as any;
  },
});
