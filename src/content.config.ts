import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

/** The 168 search landing pages, one .mdx file each. The file name is the address. */
const pages = defineCollection({
  loader: glob({ pattern: '*.mdx', base: './src/content/pages' }),
  schema: ({ image }) => z.object({
    title: z.string(), description: z.string().optional(), template: z.enum(['guide', 'plain']), heading: z.string(),
    image: image().optional(), imageAlt: z.string().default(''),
    // Guide pages only
    kicker: z.string().optional(), intro: z.string().optional(),
    quote: z.object({ title: z.string(), text: z.string() }).optional(),
    /** Button texts, where a page differs from "Get a Quote" + "Call (563) 332-0052". */
    buttons: z.object({ hero: z.array(z.string()), quote: z.array(z.string()), cta: z.array(z.string()) }).partial().default({}),
    notes: z.array(z.object({ title: z.string(), text: z.string() })).default([]),
    cta: z.object({ title: z.string(), text: z.string() }).optional(),
  }),
});
export const collections = { pages };
