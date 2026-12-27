/** Downloads and recordings in R2 under files/, served from /files/<key> (src/pages/files/[...key].ts). */
export const TYPES: Record<string, string> = { pdf: 'application/pdf', mp3: 'audio/mpeg', mp4: 'video/mp4' };
export const extension = (name: string) => name.toLowerCase().match(/\.(\w+)$/)?.[1] ?? '';
/** Cloudflare accepts uploads up to 100 MB; stay a little under. */
export const MAX_UPLOAD = 95e6;
export const fileSize = (n: number) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : `${(n / 1e6).toFixed(1)} MB`);
