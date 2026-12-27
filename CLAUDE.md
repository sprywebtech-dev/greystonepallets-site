# greystonepallets.com

Shared rules: `../../CLAUDE.md` and `../CLAUDE.md`. How the site works: `README.md`.

- Worker, D1 `greystonepallets-db` (binding `DB`), R2 `greystonepallets-media` (binding `MEDIA`: `pallets/...` photos, `files/...` downloads and videos).
- The admin, newsletter and form code started as a copy of `ccwd-agency/gigglefactory`; that site is on another account, never deploy to it from here.
- Pages showing D1 content have `prerender = false`. `<Image>` is optimised only on prerendered pages (`imageService: 'compile'`), so backgrounds used in shared layouts were resized beforehand.
- `scripts/seed.mjs` runs once per database and refuses if pallets exist. The 20 WordPress press releases are seeded as already emailed.
- `Mid Duty 3-Runner 48x40`: WordPress had width inches and mm swapped; corrected in the export script.
- Original typos are kept on purpose ("Enviromental Focus", "ResultsConference", "Recongnized"...).
- The WordPress export contains form submissions with personal data: never copy those out of `exports/`.
- Test emails with a fake Brevo server: set `BREVO_API_URL` in `.dev.vars`.
