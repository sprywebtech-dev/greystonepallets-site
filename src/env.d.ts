/// <reference types="astro/client" />
// The Workers types are imported by name: loading them globally would replace the browser's own types in the admin scripts.
type D1Database = import('@cloudflare/workers-types').D1Database;
declare const HTMLRewriter: { new (): { on(s: string, h: import('@cloudflare/workers-types').HTMLRewriterElementContentHandlers): { transform(r: Response): Response } } };
declare namespace App { interface Locals { user: { id: number; username: string; email: string } | null } }
declare module 'cloudflare:workers' {
  export const env: {
    DB: D1Database; MEDIA: import('@cloudflare/workers-types').R2Bucket; FROM_EMAIL: string; FROM_NAME: string; TURNSTILE_HOSTNAMES: string;
    BREVO_API_KEY?: string; FORM_RECIPIENTS?: string; JOB_RECIPIENTS?: string; TURNSTILE_SECRET?: string; ADMIN_SETUP_KEY?: string;
    /** Local tests only: a stand-in Brevo server. */
    BREVO_API_URL?: string;
  };
}
/** Folder names in public/spins/, filled in at build time (astro.config.mjs). */
declare const __SPINS__: string[];
