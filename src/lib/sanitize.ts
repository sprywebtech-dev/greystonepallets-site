/** Keeps only the formatting the editor offers; anything else pasted in is dropped. */
const TAGS = new Set(['p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'blockquote', 'a', 'img', 'hr', 'span', 'figure', 'figcaption', 'video']);
/** Tags swapped for the one that carries the meaning. The page title is the only h1. */
const SAME: Record<string, string> = { h1: 'h2', b: 'strong', i: 'em' };
const DROP = new Set(['script', 'style', 'iframe', 'object', 'embed', 'template', 'noscript', 'svg', 'math', 'title', 'textarea', 'select']);
const ATTRS: Record<string, string[]> = { a: ['href', 'target', 'rel'], img: ['src', 'alt', 'width', 'height'], video: ['src', 'controls', 'preload', 'poster'] };
export async function sanitize(html: string): Promise<string> {
  const out = await new HTMLRewriter()
    .on('*', {
      element(e) {
        let tag = e.tagName.toLowerCase();
        if (SAME[tag]) e.tagName = tag = SAME[tag];
        if (DROP.has(tag)) return void e.remove();
        if (!TAGS.has(tag)) return void e.removeAndKeepContent();
        for (const [name, value] of [...e.attributes]) {
          const url = value.trim();
          const ok = ATTRS[tag]?.includes(name) && (name === 'href' ? /^(https?:|mailto:|tel:|\/(?!\/)|#)/i.test(url) : name === 'src' || name === 'poster' ? /^(https:\/\/|\/media\/|\/files\/)/i.test(url) : true);
          if (!ok) e.removeAttribute(name);
        }
        if (tag === 'a' && e.getAttribute('target')) e.setAttribute('rel', 'noopener');
      },
      comments(c) { c.remove(); },
    })
    .transform(new Response(html, { headers: { 'Content-Type': 'text/html' } })).text();
  return out.replace(/^(<p>\s*<\/p>)+$/, '').trim();
}
