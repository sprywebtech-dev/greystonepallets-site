/** Serves PDFs, recordings and videos from R2. Supports ranges, which browsers need to seek in audio and video. */
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { extension, TYPES } from '../../lib/files';
export const prerender = false;

export const GET: APIRoute = async ({ params, request }) => {
  const key = `files/${params.key}`, type = TYPES[extension(key)];
  if (!type) return new Response('Not found', { status: 404 });
  const head = await env.MEDIA.head(key);
  if (!head) return new Response('Not found', { status: 404 });
  const headers = new Headers({ 'Content-Type': type, 'Cache-Control': 'public, max-age=86400', ETag: head.httpEtag, 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff' });
  if (request.headers.get('If-None-Match')?.includes(head.httpEtag)) return new Response(null, { status: 304, headers });

  const range = request.headers.get('Range')?.match(/^bytes=(\d*)-(\d*)$/);
  let start = 0, end = head.size - 1, partial = false;
  if (range && (range[1] || range[2])) {
    if (range[1]) { start = Number(range[1]); if (range[2]) end = Math.min(end, Number(range[2])); } else start = Math.max(0, head.size - Number(range[2]));
    if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${head.size}` } });
    partial = true; headers.set('Content-Range', `bytes ${start}-${end}/${head.size}`);
  }
  headers.set('Content-Length', String(end - start + 1));
  if (request.method === 'HEAD') return new Response(null, { status: partial ? 206 : 200, headers });
  const object = await env.MEDIA.get(key, partial ? { range: { offset: start, length: end - start + 1 } } : undefined);
  if (!object) return new Response('Not found', { status: 404 });
  return new Response(object.body as unknown as ReadableStream, { status: partial ? 206 : 200, headers });
};
export const HEAD = GET;
