import { env } from 'cloudflare:workers';
import { randomToken, sha256 } from './auth';
import * as brevo from './brevo';
import { db, pressBySlug } from './db';
import { emailHtml } from './email-template';
import { escapeHtml, summary } from './format';

export const setting = async (key: string) => (await db().prepare('SELECT value FROM settings WHERE key=?').bind(key).first<string>('value')) ?? '';
export const saveSetting = (key: string, value: string) => db().prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(key, value).run();
/** The list that website sign-ups join and press releases go to. Marketing emails choose their own lists. */
export const listId = async () => Number(await setting('brevo_list_id')) || 0;

/** Step 1: save as pending and email a confirmation link. Says the same thing whether or not the address is already on the list. */
export async function subscribe(email: string, firstName: string, source: string, ip: string, origin: string) {
  const known = await db().prepare('SELECT status FROM subscribers WHERE email=?').bind(email).first<{ status: string }>();
  const token = randomToken();
  // Someone already confirmed keeps that status: a stranger retyping their address must not remove them.
  await db().prepare(`INSERT INTO subscribers (email, first_name, token_hash, source, ip) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(email) DO UPDATE SET token_hash=excluded.token_hash, first_name=CASE WHEN status='pending' THEN excluded.first_name ELSE first_name END, ip=excluded.ip, created_epoch=unixepoch()`)
    .bind(email, firstName, await sha256(token), source, ip).run();
  const href = `${origin}/newsletter/confirm/?token=${token}`;
  if (!brevo.connected()) { console.error('[newsletter] BREVO_API_KEY is not set; no confirmation email sent.', known?.status ?? 'new'); return false; }
  await brevo.sendMail({
    to: [email], subject: 'Please confirm your subscription to Greystone Logistics news',
    html: emailHtml({ origin, title: `Hi ${firstName || 'there'}!`, body: '<p>Please confirm that you would like to get investor news and press releases from Greystone Logistics.</p><p style="font-size:13px;color:#666">If you did not ask for this, ignore this email and you will not hear from us.</p>', button: { label: 'Yes, subscribe me', href } }),
    text: `Please confirm your Greystone Logistics news subscription: ${href}\n\nIf you did not ask for this, ignore this email.`,
  });
  return true;
}

export const findByToken = async (token: string) =>
  /^[0-9a-f]{64}$/.test(token) ? db().prepare('SELECT id, email, first_name, status FROM subscribers WHERE token_hash=? AND created_epoch > unixepoch() - 604800').bind(await sha256(token)).first<{ id: number; email: string; first_name: string; status: string }>() : null;

/** Step 2: the visitor pressed the button on the confirmation page. */
export async function confirm(sub: { id: number; email: string; first_name: string }) {
  await db().prepare(`UPDATE subscribers SET status='confirmed', confirmed_at=COALESCE(confirmed_at, datetime('now')), synced=0 WHERE id=?`).bind(sub.id).run();
  await sync(sub);
}
async function sync(sub: { id: number; email: string; first_name: string }) {
  const list = await listId();
  if (!list || !brevo.connected()) return false;
  try { await brevo.addContact(sub.email, sub.first_name, list); await db().prepare('UPDATE subscribers SET synced=1 WHERE id=?').bind(sub.id).run(); return true; }
  catch (e) { console.error('[newsletter] Could not add subscriber to Brevo:', e); return false; }
}
/** Push confirmed subscribers that have not reached Brevo yet (Brevo was down, or no list was picked). */
export async function syncPending() {
  const rows = (await db().prepare(`SELECT id, email, first_name FROM subscribers WHERE status='confirmed' AND synced=0 LIMIT 40`).all<{ id: number; email: string; first_name: string }>()).results;
  let done = 0; for (const r of rows) if (await sync(r)) done++;
  return { done, failed: rows.length - done };
}

/** The email for a press release. A short release is sent whole; its links go straight to the recording or article. */
export const pressEmail = async (slug: string, origin: string) => {
  const p = (await pressBySlug(slug, true))!, href = `${origin}/press-release/${p.slug}/`;
  // Mail programs cannot play video, so a video becomes the "Read" button.
  const body = p.content.replace(/<figure>\s*<video[\s\S]*?<\/figure>|<video[\s\S]*?<\/video>/g, '');
  const short = body.length < 1500 && body.trim();
  return { subject: p.title, html: emailHtml({ origin, title: p.title, campaign: true, body: short ? body : `<p>${escapeHtml(summary(body, 320))}</p>`, button: { label: 'View on our website', href } }) };
};

/** Email a press release to every subscriber. The state change is atomic, so two clicks (or two people) can never send it twice. */
export async function notifyPress(id: number, origin: string): Promise<string> {
  const list = await listId();
  if (!brevo.connected()) return 'Subscribers were not emailed: Brevo is not connected yet.';
  if (!list) return 'Subscribers were not emailed: choose the press release list under Settings first.';
  const claim = await db().prepare(`UPDATE press_releases SET notify_state='sending' WHERE id=? AND status='published' AND notify_state IN ('','failed') RETURNING slug, notify_campaign_id`).bind(id).first<{ slug: string; notify_campaign_id: number | null }>();
  if (!claim) return 'Subscribers were already emailed about this press release.';
  await syncPending();
  try {
    const mail = await pressEmail(claim.slug, origin);
    const c = await brevo.prepareCampaign({ name: `Press release: ${mail.subject}`, subject: mail.subject, html: mail.html, listIds: [list] }, claim.notify_campaign_id);
    await db().prepare('UPDATE press_releases SET notify_campaign_id=? WHERE id=?').bind(c.id, id).run();
    if (!c.sent) await brevo.sendCampaign(c.id);
    await db().prepare(`UPDATE press_releases SET notify_state='sent' WHERE id=?`).bind(id).run();
    return 'Subscribers are being emailed about this press release.';
  } catch (e) {
    await db().prepare(`UPDATE press_releases SET notify_state='failed' WHERE id=?`).bind(id).run();
    return `The press release is saved, but the email to subscribers failed. ${(e as Error).message}`;
  }
}

export interface Newsletter { id: number; subject: string; preview_text: string; content: string; status: string; campaign_id: number | null; scheduled_at: string | null; sent_at: string | null; lists: string }
export interface ListRef { id: number; name: string }
export const listsOf = (n: Pick<Newsletter, 'lists'>): ListRef[] => { try { return JSON.parse(n.lists); } catch { return []; } };
export const newsletterHtml = (n: Pick<Newsletter, 'subject' | 'content'>, origin: string, campaign = true) => emailHtml({ origin, title: n.subject, body: n.content, campaign });

/** Send a marketing email to the lists chosen on it, now or at `when` (ISO date with zone). */
export async function sendNewsletter(id: number, origin: string, when?: string): Promise<{ ok: boolean; message: string }> {
  if (!brevo.connected()) return { ok: false, message: 'Brevo is not connected yet, so nothing was sent.' };
  const n = await db().prepare(`UPDATE newsletters SET status='sending' WHERE id=? AND status='draft' RETURNING *`).bind(id).first<Newsletter>();
  if (!n) return { ok: false, message: 'This email was already sent or scheduled.' };
  try {
    const chosen = listsOf(n);
    if (!chosen.length) throw new Error('Choose at least one list to send it to.');
    const existing = new Set((await brevo.lists()).map((l) => l.id)), gone = chosen.filter((l) => !existing.has(l.id));
    if (gone.length) throw new Error(`No longer in Brevo: ${gone.map((l) => l.name).join(', ')}. Reload the page and choose the lists again.`);
    await syncPending();
    const c = await brevo.prepareCampaign({ name: `Marketing email: ${n.subject}`, subject: n.subject, previewText: n.preview_text, html: newsletterHtml(n, origin), listIds: chosen.map((l) => l.id) }, n.campaign_id);
    await db().prepare('UPDATE newsletters SET campaign_id=? WHERE id=?').bind(c.id, id).run();
    if (!c.sent) await (when ? brevo.scheduleCampaign(c.id, when) : brevo.sendCampaign(c.id));
    await db().prepare(`UPDATE newsletters SET status=?, scheduled_at=?, sent_at=CASE WHEN ? IS NULL THEN datetime('now') END WHERE id=?`).bind(when ? 'scheduled' : 'sent', when ?? null, when ?? null, id).run();
    return { ok: true, message: `${when ? 'Scheduled' : 'Sent'} to ${chosen.map((l) => l.name).join(', ')}.${when ? '' : ' Brevo is delivering it now.'}` };
  } catch (e) {
    await db().prepare(`UPDATE newsletters SET status='draft' WHERE id=?`).bind(id).run();
    return { ok: false, message: `Nothing was sent. ${(e as Error).message}` };
  }
}
export const fromName = () => env.FROM_NAME;
