import { SITE } from '../data/site';
import { escapeHtml } from './format';

const c = SITE.corporate;
// Mail programs turn a plain address or phone number into a blue link, so they are real links with their own color (also on a span, for Outlook).
const footerLink = (href: string, label: string) => `<a href="${href}" style="color:#ffffff;text-decoration:none"><span style="color:#ffffff;text-decoration:none">${label}</span></a>`;

/** Branded email shell. `campaign` adds Brevo's unsubscribe link, which every newsletter must have. */
export function emailHtml(o: { origin: string; title: string; body: string; button?: { label: string; href: string }; campaign?: boolean }) {
  const body = o.body.replace(/(src|href)="\//g, `$1="${o.origin}/`).replace(/<figure>/g, '<figure style="margin:0 0 16px">').replace(/<figcaption>/g, '<figcaption style="font-size:13px;color:#666">').replace(/<img /g, '<img style="max-width:100%;height:auto;" ').replace(/<a /g, '<a style="color:#2444a3" ');
  const button = o.button ? `<p style="margin:28px 0 8px"><a href="${escapeHtml(o.button.href)}" style="display:inline-block;padding:14px 28px;border-radius:3px;background:#a7ce39;color:#333;font-weight:bold;font-style:italic;text-decoration:none">${escapeHtml(o.button.label)}</a></p>` : '';
  const unsubscribe = o.campaign ? `<br>You get this email because you joined our mailing list. <a href="{{ unsubscribe }}" style="color:#a7ce39">Unsubscribe</a>` : '';
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="format-detection" content="telephone=no,address=no"><title>${escapeHtml(o.title)}</title><style>a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}</style></head><body style="margin:0;background:#f4f4f4;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#333"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px"><tr><td align="center" style="padding:24px;background:#fff;border-bottom:4px solid #a7ce39"><img src="${o.origin}/email-logo.png" width="240" alt="Greystone" style="max-width:240px;height:auto"></td></tr><tr><td style="padding:32px 28px;background:#fff"><h1 style="margin:0 0 16px;font-size:26px;line-height:1.2;color:#1a1a1a">${escapeHtml(o.title)}</h1>${body}${button}</td></tr><tr><td align="center" style="padding:20px;background:#464646;color:#fff;font-size:13px">${SITE.legalName} · ${footerLink(c.map, `${c.street}, ${c.city}, ${c.region} ${c.zip}`)} · ${footerLink(SITE.phoneHref, SITE.phone)}${unsubscribe}</td></tr></table></td></tr></table></body></html>`;
}
