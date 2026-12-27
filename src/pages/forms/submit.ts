/**
 * Form handler (POST /forms/submit/): spam checks, required fields, lead email through Brevo, copy saved in D1.
 * Field sets live in src/data/forms.ts. The mailing-list form starts a double opt-in instead of a lead email.
 * Job applications are saved for the admin only: the email says who applied, never the personal details.
 */
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { FORMS, type FormDef } from '../../data/forms';
import { db } from '../../lib/db';
import { KEEP_DAYS } from '../../lib/applications';
import { connected, sendMail } from '../../lib/brevo';
import { escapeHtml } from '../../lib/format';
import { subscribe } from '../../lib/newsletter';
export const prerender = false;

const MIN_SECONDS = 3, RATE_LIMIT = 5, RATE_WINDOW = 600;
const clean = (v: string, max = 5000) => v.replace(/[^\P{Cc}\n\t]/gu, '').trim().slice(0, max);
const isEmail = (s: string) => /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]{2,}$/.test(s) && s.length <= 254;

export const ALL: APIRoute = async ({ request, url }) => {
  if (request.method !== 'POST') return new Response('Method not allowed.', { status: 405, headers: { Allow: 'POST' } });
  const json = (request.headers.get('Accept') || '').includes('application/json');
  const page = (message: string, status: number) => new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Greystone Pallets</title><p style="font:18px/1.5 sans-serif;max-width:40rem;margin:4rem auto;padding:0 1rem">${escapeHtml(message)} <a href="/">Back to the site</a></p>`, { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  const reply = (ok: boolean, message: string, status = 200) => (json ? Response.json({ ok, message }, { status, headers: { 'Cache-Control': 'no-store' } }) : page(message, status));

  let data: FormData;
  try { data = await request.formData(); } catch { return reply(false, 'Invalid form submission.', 400); }
  const get = (k: string) => { const v = data.get(k); return typeof v === 'string' ? clean(v) : ''; };
  const form = (Object.values(FORMS) as FormDef[]).find((f) => f.name === get('form_name'));
  if (!form) return reply(false, 'Invalid form submission.', 400);

  if (get('swt_hp')) return reply(true, form.success);
  const now = Math.floor(Date.now() / 1000), started = parseInt(get('started_at'), 10) || 0;
  if (started > 0 && now - started < MIN_SECONDS) return reply(true, form.success);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (env.TURNSTILE_HOSTNAMES?.trim() && !(await verifyTurnstile(get('cf-turnstile-response'), ip))) return reply(false, 'We could not confirm you are not a robot. Please reload the page and try again.', 403);
  const recent = await db().prepare('SELECT (SELECT COUNT(*) FROM leads WHERE ip=?1 AND created_at>?2) + (SELECT COUNT(*) FROM subscribers WHERE ip=?1 AND created_epoch>?2) + (SELECT COUNT(*) FROM applications WHERE ip=?1 AND created_at>?2) AS n').bind(ip, now - RATE_WINDOW).first<number>('n');
  if ((recent ?? 0) >= RATE_LIMIT) return reply(false, 'Too many submissions. Please wait a few minutes.', 429);

  const rows = form.fields.map((f) => ({ ...f, value: f.type === 'checks' ? data.getAll(f.name).slice(0, 50).map((v) => clean(String(v), 100)).join(', ') : get(f.name) }));
  if (rows.some((r) => r.required && !r.value)) return reply(false, 'Please fill in all required fields.', 422);
  if (rows.some((r) => r.options && r.value && !(r.type === 'checks' ? r.value.split(', ') : [r.value]).every((v) => r.options!.includes(v)))) return reply(false, 'Invalid form submission.', 422);
  const email = get('email');
  if (!isEmail(email)) return reply(false, 'Please enter a valid email address.', 422);

  const pagePath = /^\/(?!\/)[^\s]*$/.test(get('page_url')) ? get('page_url') : '/';
  if (form === FORMS.newsletter) {
    try { return (await subscribe(email, get('first_name').slice(0, 80), pagePath, ip, url.origin)) ? reply(true, form.success) : reply(false, 'Sorry, sign-ups are not available right now. Please try again later.', 503); }
    catch (e) { console.error('[newsletter]', e); return reply(false, 'Sorry, we could not send the confirmation email. Please try again later.', 502); }
  }

  const name = get('name') || [get('first_name'), get('middle_name'), get('last_name')].filter(Boolean).join(' ');
  const pageLabel = pagePath === '/' ? 'Homepage' : pagePath, pageHref = url.origin + pagePath;
  const submitted = new Date().toLocaleString('en-US', { timeZone: 'America/Chicago', timeZoneName: 'short' });
  const pretty = (r: { type?: string; value: string }) => (r.type === 'date' ? prettyDate(r.value) : r.value);
  const filled = rows.filter((r) => r.value).map((r) => ({ label: r.label.replace(/[:.]+$/, ''), text: pretty(r) }));
  const recipients = (list = '') => list.split(',').map((s) => s.trim()).filter(isEmail);
  const link = `<a href="${escapeHtml(pageHref)}">${escapeHtml(pageLabel)}</a>`;
  const tr = (label: string, html: string) => `<tr><td style="padding:8px 0;border-bottom:1px solid #eee"><strong>${escapeHtml(label)}:</strong><br>${html}</td></tr>`;
  const wrap = (body: string) => `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#333"><p>The below information was submitted through the ${escapeHtml(form.name)}, at ${link}.</p><table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;border-collapse:collapse">${body}</table>`;

  if (form === FORMS.jobs) {
    let group = '';
    const answers = rows.map((r) => { group = r.group ?? group; return [group, r.label.replace(/[:.]+$/, ''), pretty(r)]; }).filter((r) => r[2]);
    let id: number;
    try {
      id = (await db().prepare('INSERT INTO applications (created_at, position, name, email, phone, fields_json, ip) VALUES (?,?,?,?,?,?,?) RETURNING id').bind(now, get('position').slice(0, 200), name.slice(0, 200), email, get('phone').slice(0, 60), JSON.stringify(answers), ip).first<number>('id'))!;
    } catch (e) { console.error('[forms] Could not save application:', e); return reply(false, 'Sorry, your application could not be saved. Please call us instead.', 500); }
    const to = recipients(env.JOB_RECIPIENTS || env.FORM_RECIPIENTS), href = `${url.origin}/admin/applications/${id}/`;
    if (!to.length || !connected()) console.error('[forms] No recipients or BREVO_API_KEY; application saved only.');
    else try {
      await sendMail({ to, subject: `New Job Application - Greystone Pallets (${get('position').slice(0, 80)})`,
        html: `${wrap(tr('Position', escapeHtml(get('position'))) + tr('Name', escapeHtml(name)) + tr('Submitted From Page', link))}<p><a href="${escapeHtml(href)}">Read the full application</a> (sign in needed). It is deleted automatically after ${KEEP_DAYS} days.</p><p style="font-size:13px;color:#777">Submitted: ${escapeHtml(submitted)}</p></div>`,
        text: `The below information was submitted through the ${form.name}, at ${pageLabel} (${pageHref}).\n\nPosition: ${get('position')}\nName: ${name}\n\nRead the full application (sign in needed): ${href}\nIt is deleted automatically after ${KEEP_DAYS} days.\n\nSubmitted: ${submitted}` });
      await db().prepare('UPDATE applications SET email_sent=1 WHERE id=?').bind(id).run();
    } catch (e) { console.error('[forms] Application email failed:', e); }
    return reply(true, form.success);
  }

  const html = `${wrap(`${filled.map((r) => tr(r.label, escapeHtml(r.text).replace(/\n/g, '<br>'))).join('')}${tr('Submitted From Page', link)}`)}<p style="font-size:13px;color:#777">Submitted: ${escapeHtml(submitted)}<br>IP Address: ${escapeHtml(ip)}</p></div>`;
  const text = [`The below information was submitted through the ${form.name}, at ${pageLabel} (${pageHref}).`, '', ...filled.map((r) => `${r.label}:\n${r.text}\n`), `Submitted: ${submitted}`, `IP Address: ${ip}`].join('\n');

  // Save first, so a lead is never lost if the email fails.
  let id: number | null = null;
  try {
    id = await db().prepare('INSERT INTO leads (created_at, form_name, name, email, phone, fields_json, page_url, ip) VALUES (?,?,?,?,?,?,?,?) RETURNING id')
      .bind(now, form.name, name || null, email, get('phone') || null, JSON.stringify(Object.fromEntries(filled.map((r) => [r.label, r.text]))), pagePath, ip).first<number>('id');
  } catch (e) { console.error('[forms] Could not save lead:', e); }
  let sent = false;
  const to = recipients(env.FORM_RECIPIENTS);
  if (!to.length || !connected()) console.error('[forms] FORM_RECIPIENTS or BREVO_API_KEY is not set; lead saved only.');
  else try { await sendMail({ to, subject: `New Lead - Greystone Pallets (${form.name})`, html, text, replyTo: { email, name: name || undefined } }); sent = true; } catch (e) { console.error('[forms] Lead email failed:', e); }
  if (sent && id) await db().prepare('UPDATE leads SET email_sent=1 WHERE id=?').bind(id).run();
  return sent || id ? reply(true, form.success) : reply(false, 'Sorry, your message could not be sent. Please call us instead.', 500);
};

function prettyDate(v: string) {
  const d = new Date(`${v}T00:00Z`);
  return isNaN(+d) ? v : d.toLocaleDateString('en-US', { timeZone: 'UTC', dateStyle: 'full' });
}

/** True only for a valid token from one of our forms, on one of our hostnames. Any error counts as a failure. */
async function verifyTurnstile(token: string, ip: string) {
  const hosts = env.TURNSTILE_HOSTNAMES.split(',').map((h) => h.trim()).filter(Boolean);
  if (!env.TURNSTILE_SECRET) { console.error('[forms] TURNSTILE_SECRET is missing; rejecting submission.'); return false; }
  if (!token || token.length > 2048) return false;
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token, remoteip: ip }), signal: AbortSignal.timeout(10_000) });
    const r = (await res.json()) as { success?: boolean; action?: string; hostname?: string };
    return r.success === true && r.action === 'contact' && hosts.includes(r.hostname ?? '');
  } catch (e) { console.error('[forms] Turnstile check failed:', e); return false; }
}
