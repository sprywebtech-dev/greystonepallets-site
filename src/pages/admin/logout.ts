import type { APIRoute } from 'astro';
import { logout } from '../../lib/auth';
export const prerender = false;
export const POST: APIRoute = async (ctx) => { await logout(ctx); return ctx.redirect('/admin/login/', 303); };
export const GET: APIRoute = (ctx) => ctx.redirect('/admin/', 303);
