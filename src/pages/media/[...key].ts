/** Serves uploaded photos from R2. File names never change, so browsers may keep them for a year. */
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
export const prerender = false;
export const GET: APIRoute = async ({ params, request }) => {
  const object = await env.MEDIA.get(params.key!, { onlyIf: request.headers as never });
  if (!object) return new Response('Not found', { status: 404 });
  const headers = new Headers({ 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable', ETag: object.httpEtag, 'X-Content-Type-Options': 'nosniff' });
  return 'body' in object ? new Response(object.body as unknown as ReadableStream, { headers }) : new Response(null, { status: 304, headers });
};
