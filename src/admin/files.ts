/** Uploads a PDF, recording or video and returns its address on the site. */
import { toast } from './client';
export interface Uploaded { url: string; name: string; video: boolean }

export function chooseFile(accept: string): Promise<Uploaded | null> {
  const input = document.createElement('input'); input.type = 'file'; input.accept = accept;
  return new Promise((done) => {
    input.addEventListener('cancel', () => done(null));
    input.addEventListener('change', async () => {
      const file = input.files?.[0]; if (!file) return done(null);
      toast(`Uploading ${file.name}…`);
      try {
        const r = await fetch('/admin/api/file/', { method: 'POST', body: file, headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) } });
        const d = (await r.json()) as { ok: boolean; message?: string; item: Uploaded };
        toast(d.ok ? 'Upload finished. Save to keep it.' : d.message || 'The upload failed.', !d.ok); done(d.ok ? d.item : null);
      } catch { toast('The upload failed. Please try again.', true); done(null); }
    });
    input.click();
  });
}
