/** Every change made in the admin goes through here. src/middleware.ts has already checked the login and the Origin. */
import type { APIRoute } from 'astro';
import { hashPassword, passwordProblem, sha256, verifyPassword } from '../../../lib/auth';
import { Invalid, saveFile, saveItem, saveMedia } from '../../../admin/save';
import { typeByKey } from '../../../admin/schema';
import * as brevo from '../../../lib/brevo';
import { db } from '../../../lib/db';
import { NOT_SET, sendInvite } from '../../../lib/invite';
import { newsletterHtml, notifyPress, saveSetting, sendNewsletter, syncPending } from '../../../lib/newsletter';
import { sanitize } from '../../../lib/sanitize';
export const prerender = false;

const isEmail = (s: string) => /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]{2,}$/.test(s);
type Body = Record<string, any>;
type Ctx = Parameters<APIRoute>[0];

const actions: Record<string, (b: Body, c: Ctx) => Promise<object>> = {
  async save(b, { url }) {
    const type = typeByKey(b.type); if (!type) throw new Invalid('Unknown content type.');
    const id = await saveItem(type, Number(b.id) || null, b.values ?? {});
    let message = 'Saved.';
    if (type.key === 'press' && b.notify && b.values?.status === 'published') message = `Saved. ${await notifyPress(id, url.origin)}`;
    return { id, message };
  },
  async delete(b) {
    const type = typeByKey(b.type); if (!type) throw new Invalid('Unknown content type.');
    await db().prepare(`DELETE FROM ${type.table} WHERE id=?`).bind(Number(b.id)).run();
    return { message: 'Deleted.' };
  },
  async 'media-list'(b) {
    const q = String(b.q ?? '').trim().slice(0, 80), page = Math.max(0, Number(b.page) || 0);
    const rows = (await db().prepare(`SELECT id, key, alt, widths FROM media WHERE ?1='' OR alt LIKE '%'||?1||'%' OR filename LIKE '%'||?1||'%' OR key LIKE '%'||?1||'%' ORDER BY id DESC LIMIT 49 OFFSET ?2`).bind(q, page * 48).all<any>()).results;
    return { more: rows.length > 48, items: rows.slice(0, 48).map((r) => { const w = JSON.parse(r.widths); return { id: r.id, alt: r.alt, thumb: `/media/${r.key}-${w[0]}.webp`, large: `/media/${r.key}-${w[Math.min(1, w.length - 1)]}.webp` }; }) };
  },
  async 'media-alt'(b) { await db().prepare('UPDATE media SET alt=? WHERE id=?').bind(String(b.alt ?? '').trim().slice(0, 300), Number(b.id)).run(); return { message: 'Description saved.' }; },

  async 'application-delete'(b) { await db().prepare('DELETE FROM applications WHERE id=?').bind(Number(b.id)).run(); return { message: 'Application deleted.' }; },

  async 'newsletter-save'(b) {
    const subject = String(b.subject ?? '').trim().slice(0, 200), preview = String(b.preview_text ?? '').trim().slice(0, 200), content = await sanitize(String(b.content ?? ''));
    if (!subject) throw new Invalid('Please enter a subject.');
    // Left out when the lists could not be loaded from Brevo: the saved choice then stays as it was.
    const lists = Array.isArray(b.lists) ? JSON.stringify([...new Map(b.lists.slice(0, 1000).map((l: any) => [Number(l?.id), { id: Number(l?.id), name: String(l?.name ?? '').slice(0, 200) }])).values()].filter((l) => Number.isInteger(l.id) && l.id > 0)) : null;
    if (!Number(b.id)) return { id: await db().prepare('INSERT INTO newsletters (subject, preview_text, content, lists) VALUES (?,?,?,?) RETURNING id').bind(subject, preview, content, lists ?? '[]').first<number>('id'), message: 'Draft saved.' };
    const r = await db().prepare(`UPDATE newsletters SET subject=?, preview_text=?, content=?, lists=COALESCE(?, lists), updated_at=datetime('now') WHERE id=? AND status='draft'`).bind(subject, preview, content, lists, Number(b.id)).run();
    if (!r.meta.changes) throw new Invalid('This email was already sent or scheduled, so it cannot be changed.');
    return { id: Number(b.id), message: 'Draft saved.' };
  },
  async 'newsletter-test'(b, { locals, url }) {
    const n = await db().prepare('SELECT subject, content FROM newsletters WHERE id=?').bind(Number(b.id)).first<{ subject: string; content: string }>(); if (!n) throw new Invalid('Save the draft first.');
    await brevo.sendMail({ to: [locals.user!.email], subject: `[Test] ${n.subject}`, html: newsletterHtml(n, url.origin, false), text: n.subject });
    return { message: `Test sent to ${locals.user!.email}.` };
  },
  async 'newsletter-send'(b, { url }) {
    let when: string | undefined;
    if (b.when) { when = centralToIso(String(b.when)); if (+new Date(when) < Date.now() + 5 * 60_000) throw new Invalid('Choose a time at least 5 minutes from now.'); }
    const r = await sendNewsletter(Number(b.id), url.origin, when); if (!r.ok) throw new Invalid(r.message);
    return { message: r.message };
  },
  async 'newsletter-cancel'(b) {
    const n = await db().prepare(`SELECT campaign_id FROM newsletters WHERE id=? AND status='scheduled'`).bind(Number(b.id)).first<{ campaign_id: number }>(); if (!n) throw new Invalid('This email is not scheduled.');
    await brevo.unscheduleCampaign(n.campaign_id);
    await db().prepare(`UPDATE newsletters SET status='draft', scheduled_at=NULL WHERE id=?`).bind(Number(b.id)).run();
    return { message: 'Schedule cancelled. The email is a draft again.' };
  },
  async 'newsletter-delete'(b) { await db().prepare(`DELETE FROM newsletters WHERE id=? AND status<>'scheduled'`).bind(Number(b.id)).run(); return { message: 'Deleted.' }; },

  async 'subscriber-delete'(b) {
    const s = await db().prepare('SELECT email, synced FROM subscribers WHERE id=?').bind(Number(b.id)).first<{ email: string; synced: number }>(); if (!s) throw new Invalid('Already removed.');
    const list = Number(await db().prepare(`SELECT value FROM settings WHERE key='brevo_list_id'`).first<string>('value'));
    // Take them off the Brevo list first: if that fails they must not vanish here and keep getting email.
    if (s.synced && list) try { await brevo.removeContact(s.email, list); } catch (e) { if ((e as brevo.BrevoError).status !== 400) throw e; }
    await db().prepare('DELETE FROM subscribers WHERE id=?').bind(Number(b.id)).run();
    return { message: 'Subscriber removed.' };
  },
  async 'subscriber-sync'() { const r = await syncPending(); return { message: r.done || r.failed ? `${r.done} added to Brevo${r.failed ? `, ${r.failed} failed` : ''}.` : 'Everyone is already on the Brevo list.' }; },
  async settings(b) {
    const id = Number(b.brevo_list_id) || 0, before = await db().prepare(`SELECT value FROM settings WHERE key='brevo_list_id'`).first<string>('value');
    if (id && !(await brevo.lists()).some((l) => l.id === id)) throw new Invalid('That list no longer exists in Brevo.');
    await saveSetting('brevo_list_id', id ? String(id) : '');
    if (id && String(id) !== before) { await db().prepare(`UPDATE subscribers SET synced=0 WHERE status='confirmed'`).run(); await syncPending(); }
    return { message: 'Settings saved.' };
  },

  async 'user-add'(b, { url }) {
    const username = String(b.username ?? '').trim(), email = String(b.email ?? '').trim();
    if (!/^[\w.-]{3,40}$/.test(username)) throw new Invalid('Usernames need 3 to 40 letters, numbers, dots or dashes.');
    if (!isEmail(email)) throw new Invalid('Please enter a valid email address.');
    if (!brevo.connected()) throw new Invalid('Brevo is not connected yet, so the welcome email cannot be sent. Nobody was added.');
    if (await db().prepare('SELECT 1 FROM admin_users WHERE username=? OR email=?').bind(username, email).first()) throw new Invalid('That username or email is already used.');
    const id = (await db().prepare('INSERT INTO admin_users (username, email, password_hash) VALUES (?,?,?) RETURNING id').bind(username, email, NOT_SET).first<number>('id'))!;
    try { await sendInvite({ id, username, email }, url.origin); }
    catch (e) { console.error('[admin] Welcome email failed:', e); return { message: `${username} was added, but the welcome email could not be sent. Use "Send email again" to retry.` }; }
    return { message: `${username} was added. A welcome email is on its way to ${email}.` };
  },
  async 'user-invite'(b, { url }) {
    const u = await db().prepare('SELECT id, username, email FROM admin_users WHERE id=? AND password_hash=?').bind(Number(b.id), NOT_SET).first<{ id: number; username: string; email: string }>();
    if (!u) throw new Invalid('This person has already chosen a password.');
    await sendInvite(u, url.origin);
    return { message: `Welcome email sent again to ${u.email}.` };
  },
  async 'user-delete'(b, { locals }) {
    if (Number(b.id) === locals.user!.id) throw new Invalid('You cannot remove your own account.');
    await db().batch([db().prepare('DELETE FROM admin_sessions WHERE user_id=?').bind(Number(b.id)), db().prepare('DELETE FROM admin_users WHERE id=?').bind(Number(b.id))]);
    return { message: 'Account removed.' };
  },
  async password(b, { locals, cookies }) {
    const user = locals.user!, hash = await db().prepare('SELECT password_hash FROM admin_users WHERE id=?').bind(user.id).first<string>('password_hash');
    if (!hash || !(await verifyPassword(String(b.current ?? ''), hash))) throw new Invalid('Your current password is not right.');
    const p = passwordProblem(String(b.password ?? ''), String(b.again ?? '')); if (p) throw new Invalid(p);
    // Changing the password signs out every other device.
    await db().batch([db().prepare('UPDATE admin_users SET password_hash=? WHERE id=?').bind(await hashPassword(String(b.password)), user.id), db().prepare('DELETE FROM admin_sessions WHERE user_id=? AND token_hash<>?').bind(user.id, await sha256(cookies.get('gp_admin')!.value))]);
    return { message: 'Password changed.' };
  },
};

/** 'YYYY-MM-DDTHH:MM' as US Central wall time → ISO UTC. */
function centralToIso(local: string) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(local)) throw new Invalid('Please choose a date and time.');
  const guess = new Date(`${local.slice(0, 16)}:00Z`);
  const offset = (d: Date) => +new Date(`${d.toLocaleString('sv-SE', { timeZone: 'America/Chicago' }).replace(' ', 'T')}Z`) - +d;
  const first = new Date(+guess - offset(guess));
  return new Date(+guess - offset(first)).toISOString();
}

export const POST: APIRoute = async (ctx) => {
  const name = ctx.params.action!;
  try {
    if (name === 'media') return Response.json({ ok: true, item: await saveMedia(await ctx.request.formData()) });
    if (name === 'file') return Response.json({ ok: true, item: await saveFile(ctx.request) });
    if (!Object.hasOwn(actions, name)) return Response.json({ ok: false, message: 'Not found.' }, { status: 404 });
    return Response.json({ ok: true, ...(await actions[name]((await ctx.request.json()) as Body, ctx)) });
  } catch (e) {
    if (e instanceof Invalid || e instanceof brevo.BrevoError) return Response.json({ ok: false, message: e.message }, { status: 422 });
    console.error(`[admin] ${name} failed:`, e);
    return Response.json({ ok: false, message: 'Something went wrong. Nothing was changed; please try again.' }, { status: 500 });
  }
};
