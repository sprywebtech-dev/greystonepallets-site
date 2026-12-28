/** Everything that talks to Brevo: lead emails, the subscriber list and email campaigns. */
import { env } from 'cloudflare:workers';

export class BrevoError extends Error { constructor(message: string, public status = 0) { super(message); } }

async function api<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  if (!env.BREVO_API_KEY) throw new BrevoError('Brevo is not connected yet (the BREVO_API_KEY secret is missing).');
  const res = await fetch(`${env.BREVO_API_URL || 'https://api.brevo.com/v3'}${path}`, {
    method, headers: { accept: 'application/json', 'content-type': 'application/json', 'api-key': env.BREVO_API_KEY },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20_000),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) throw new BrevoError(`Brevo: ${data.message || res.status}`, res.status);
  return data as T;
}
export const connected = () => Boolean(env.BREVO_API_KEY);
const sender = () => ({ name: env.FROM_NAME, email: env.FROM_EMAIL });

export const sendMail = (m: { to: string[]; subject: string; html: string; text: string; replyTo?: { email: string; name?: string } }) =>
  api('/smtp/email', 'POST', { sender: sender(), to: m.to.map((email) => ({ email })), subject: m.subject, htmlContent: m.html, textContent: m.text, replyTo: m.replyTo });

export interface List { id: number; name: string; uniqueSubscribers: number }
/** Every contact list, by name. Brevo returns them 50 at a time. */
export async function lists() {
  const found: List[] = [];
  for (let page: List[] = [], i = 0; i === 0 || (page.length === 50 && i < 20); i++) found.push(...(page = (await api<{ lists?: List[] }>(`/contacts/lists?limit=50&offset=${i * 50}`)).lists ?? []));
  return found.sort((a, b) => a.name.localeCompare(b.name));
}
/** emailBlacklisted:false lets someone who once unsubscribed join again; they have just confirmed by email. */
export const addContact = (email: string, firstName: string, listId: number) =>
  api('/contacts', 'POST', { email, attributes: { FIRSTNAME: firstName }, listIds: [listId], updateEnabled: true, emailBlacklisted: false });
export const removeContact = (email: string, listId: number) => api(`/contacts/lists/${listId}/contacts/remove`, 'POST', { emails: [email] });

export interface Campaign { name: string; subject: string; previewText?: string; html: string; listIds: number[] }
const payload = (c: Campaign) => ({ name: c.name, subject: c.subject, previewText: c.previewText || undefined, sender: sender(), htmlContent: c.html, recipients: { listIds: c.listIds } });

/** Make the campaign in Brevo, or update the one a failed attempt left behind. Returns sent:true if it already went out. */
export async function prepareCampaign(c: Campaign, existing?: number | null): Promise<{ id: number; sent: boolean }> {
  if (existing) {
    const now = await api<{ status: string }>(`/emailCampaigns/${existing}`);
    if (now.status !== 'draft' && now.status !== 'suspended') return { id: existing, sent: true };
    await api(`/emailCampaigns/${existing}`, 'PUT', payload(c));
    return { id: existing, sent: false };
  }
  return { id: (await api<{ id: number }>('/emailCampaigns', 'POST', payload(c))).id, sent: false };
}
export const sendCampaign = (id: number) => api(`/emailCampaigns/${id}/sendNow`, 'POST');
export const scheduleCampaign = (id: number, iso: string) => api(`/emailCampaigns/${id}`, 'PUT', { scheduledAt: iso });
export const unscheduleCampaign = (id: number) => api(`/emailCampaigns/${id}/status`, 'PUT', { status: 'suspended' });
