import { DUMMY_HASH, randomToken, sha256 } from './auth';
import { sendMail } from './brevo';
import { db } from './db';
import { emailHtml } from './email-template';

/** The password hash of someone who has not chosen a password yet. No password matches it, so they cannot sign in until they do. */
export const NOT_SET = DUMMY_HASH;

/** Emails a new admin a link, good for 7 days and one use, to choose their password. A newer link replaces the older one. */
export async function sendInvite(user: { id: number; username: string; email: string }, origin: string) {
  const token = randomToken();
  await db().prepare('UPDATE admin_users SET reset_hash=?, reset_expires=unixepoch()+604800 WHERE id=? AND password_hash=?').bind(await sha256(token), user.id, NOT_SET).run();
  const href = `${origin}/admin/reset/?token=${token}`, login = `${origin}/admin/`;
  await sendMail({
    to: [user.email], subject: 'Your Greystone Pallets admin account',
    html: emailHtml({ origin, title: 'Welcome to the Greystone Pallets admin', body: `<p>An account was created for you to help manage the Greystone Pallets website.</p><p>Your username is <strong>${user.username}</strong>. Use this button within 7 days to choose your password.</p><p>After that, sign in any time at <a href="${login}">${login}</a>.</p><p style="font-size:13px;color:#666">If you were not expecting this, you can ignore this email.</p>`, button: { label: 'Choose your password', href } }),
    text: `An account was created for you to help manage the Greystone Pallets website.\n\nYour username is ${user.username}.\nChoose your password within 7 days: ${href}\n\nAfter that, sign in any time at ${login}\n\nIf you were not expecting this, you can ignore this email.`,
  });
}
