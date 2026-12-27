// @ts-check
import { readdirSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import mdx from '@astrojs/mdx';

export default defineConfig({
  // The final domain. Any other host (workers.dev) is served noindex by src/middleware.ts and public/_headers.
  site: 'https://greystonepallets.com',
  // 'ignore' so /jobs also works in `astro dev`; the live site redirects to the trailing-slash URL.
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  // Astro sessions are not used (the admin has its own, in D1); this stops the adapter creating a KV store for them.
  session: false,
  output: 'static', // pages that show D1 content opt out with `export const prerender = false`
  adapter: cloudflare({ imageService: 'compile' }),
  integrations: [mdx()],
  // Old URLs are redirected in public/_redirects.
  vite: {
    define: { __SPINS__: JSON.stringify(readdirSync('public/spins').sort()) }, // choices for the 360 view in the admin
    build: { cssTarget: ['chrome111', 'edge111', 'firefox114', 'safari16.4'] },
  },
});
