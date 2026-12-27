/** Worker entry: the Astro site, plus the daily clean-up of old job applications. */
import site from '@astrojs/cloudflare/entrypoints/server';
import { deleteOldApplications } from './lib/applications';

export default {
  fetch: site.fetch,
  async scheduled() { console.log(`[applications] ${await deleteOldApplications()} old applications deleted`); },
};
