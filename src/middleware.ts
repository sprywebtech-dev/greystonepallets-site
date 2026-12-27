import { defineMiddleware, sequence } from 'astro:middleware';
import { userFromRequest } from './lib/auth';

const LIVE_HOSTS = ['greystonepallets.com', 'www.greystonepallets.com'];
const OPEN_ADMIN = ['/admin/login/', '/admin/setup/', '/admin/forgot/', '/admin/reset/'];
const bare = (host: string) => host.replace(/^www\./, '');

/** Every link to another domain opens in a new tab (owner's rule). Runs on static pages at build time too. */
const externalLinks = defineMiddleware(async ({ site }, next) => {
  const response = await next();
  if (!response.headers.get('content-type')?.includes('text/html')) return response;
  const own = site ? bare(site.hostname) : '';
  const html = (await response.text()).replace(/<a\s[^>]*>/gi, (tag) => {
    const href = tag.match(/\shref=["']?((?:https?:)?\/\/[^"'\s>]+)/i)?.[1];
    if (!href || /\starget=/i.test(tag)) return tag;
    try { if (bare(new URL(href.replace(/&#38;|&amp;/g, '&'), 'https://x').hostname) === own) return tag; } catch { return tag; }
    return tag.replace(/^<a/i, `<a target="_blank"${/\srel=/i.test(tag) ? '' : ' rel="noopener"'}`);
  });
  return new Response(html, { status: response.status, statusText: response.statusText, headers: response.headers });
});

const site = defineMiddleware(async (context, next) => {
  if (context.isPrerendered) return next();
  const { url, request } = context;
  const path = url.pathname;
  if ((request.method === 'GET' || request.method === 'HEAD') && !path.endsWith('/') && !/\.\w+$/.test(path)) return context.redirect(path.replace(/^\/{2,}/, '/') + '/' + url.search, 301);

  const isAdmin = path === '/admin' || path.startsWith('/admin/');
  if (isAdmin && !['GET', 'HEAD'].includes(request.method) && request.headers.get('Origin') !== url.origin) return new Response('Forbidden', { status: 403 });
  // Only look the session up when there is one, so public pages stay fast.
  context.locals.user = await userFromRequest(context);
  if (isAdmin && !context.locals.user && !OPEN_ADMIN.includes(path)) {
    return path.startsWith('/admin/api/') ? Response.json({ ok: false, message: 'Please sign in again.' }, { status: 401 }) : context.redirect('/admin/login/', 303);
  }

  const response = await next();
  const headers = new Headers(response.headers);
  if (isAdmin || !LIVE_HOSTS.includes(url.hostname)) headers.set('X-Robots-Tag', 'noindex, nofollow');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('X-Frame-Options', 'SAMEORIGIN');
  if (isAdmin) headers.set('Cache-Control', 'no-store');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
});

export const onRequest = sequence(externalLinks, site);
