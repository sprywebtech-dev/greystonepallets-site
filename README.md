# greystonepallets.com

Astro site on a Cloudflare Worker. Pallets and press releases are kept in a D1 database and edited at `/admin/`; everything
else is static.

| What | Where |
| --- | --- |
| Pallets, prices, press releases, marketing emails, job applications | `/admin/` on the site |
| Home, About, Contact, Jobs... | `src/pages/` (company text shared with the landing pages: `src/data/company.ts`) |
| 168 search landing pages | `src/content/pages/*.mdx` (file name = address) |
| Phone numbers, addresses, categories, menu | `src/data/site.ts` |
| Forms | `src/data/forms.ts`, handled by `src/pages/forms/submit.ts` |
| Redirects from the WordPress site | `public/_redirects` |

## Work locally
```
npm install
npm run db:migrate:local && npm run seed:local   # first time only; needs exports/
npm run preview:worker                           # http://127.0.0.1:8794
```
Copy `.dev.vars.example` to `.dev.vars` for local secrets. `npm run dev` also works for design changes.

## A new 360° view
`npm run spin -- "<folder with the numbered images>" public/spins/<name> --start=ROW-COL`, then deploy and choose the view on
the pallet in the admin. Identical rows are stored once, so 270 images become about 1 to 2 MB, loaded only when used.

## Emails
Brevo sends everything. Publishing a press release with "Email this press release" ticked sends one campaign to the list
chosen under Settings (Press Release Subscribers); it can never go out twice. Website sign-ups join that list after confirming by email.
Marketing emails (`newsletters` in the code) go to any or all Brevo lists, ticked on each email. Lists and contacts are managed in Brevo.
Job application emails only say who applied; the application itself is in the admin and is deleted after 90 days.

## Secrets (set by the owner)
`BREVO_API_KEY`, `FORM_RECIPIENTS`, `JOB_RECIPIENTS` (optional), `ADMIN_SETUP_KEY` (first login at `/admin/setup/`), `TURNSTILE_SECRET`
