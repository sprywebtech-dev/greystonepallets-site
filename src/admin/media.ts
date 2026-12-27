/** Photo library window, uploads (sizes are made in the browser), and the photo / gallery fields. */
import { api, toast } from './client';
export interface Pic { id: number; alt: string; thumb: string; large: string }

export async function upload(file: File): Promise<Pic | null> {
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { toast(`${file.name} is not a photo this browser can read. Use JPG, PNG or WebP.`, true); return null; }
  const data = new FormData(), top = Math.min(1600, bitmap.width);
  for (const w of [...new Set([480, 960, 1600].map((n) => Math.min(n, top)))]) {
    const h = Math.max(1, Math.round((bitmap.height * w) / bitmap.width)), c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(bitmap, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/webp', 0.82));
    if (!blob || blob.type !== 'image/webp') { toast('This browser cannot prepare photos. Please use Chrome, Edge or Firefox to upload.', true); return null; }
    data.set(`w${w}`, blob, `${w}.webp`);
    if (w === top) { data.set('width', String(w)); data.set('height', String(h)); }
  }
  data.set('filename', file.name); const d = await api<{ item: Pic }>('media', data); return d.ok ? d.item : null;
}

let dialog: HTMLDialogElement | undefined;
/** Opens the library; resolves with the chosen photos (empty when cancelled). */
export function pick(many: boolean): Promise<Pic[]> {
  dialog?.remove(); dialog = document.createElement('dialog');
  dialog.innerHTML = `<div class="bar"><h2 style="flex:1;margin:0">Choose ${many ? 'photos' : 'a photo'}</h2><label class="b b--main">Upload<input type="file" accept="image/*" ${many ? 'multiple' : ''} hidden></label></div><input type="search" placeholder="Search photos" aria-label="Search photos"><div class="lib"></div><button type="button" class="b more" hidden>Show more</button><div class="foot"><button type="button" class="b no">Cancel</button><button type="button" class="b b--main yes">Use ${many ? 'selected photos' : 'this photo'}</button></div>`;
  document.body.append(dialog); const $ = <T extends Element>(s: string) => dialog!.querySelector<T>(s)!; const chosen = new Map<number, Pic>(); let page = 0, turn = 0;
  const tile = (p: Pic, on = false) => { const b = document.createElement('button'); b.type = 'button'; b.title = p.alt; b.setAttribute('aria-label', p.alt || 'Photo'); const i = new Image(); i.src = p.thumb; i.alt = ''; i.loading = 'lazy'; b.append(i);
    const mark = (v: boolean) => { if (v && !many) { chosen.clear(); dialog!.querySelectorAll('.lib .on').forEach((x) => x.classList.remove('on')); } v ? chosen.set(p.id, p) : chosen.delete(p.id); b.classList.toggle('on', v); b.setAttribute('aria-pressed', String(v)); };
    b.addEventListener('click', () => mark(!chosen.has(p.id))); mark(on); return b; };
  const load = async (reset = false) => { if (reset) { page = 0; $('.lib').replaceChildren(); } const mine = ++turn; const d = await api<{ items: Pic[]; more: boolean }>('media-list', { q: $<HTMLInputElement>('[type=search]').value, page }); if (!d.ok || mine !== turn) return; for (const p of d.items) if (!chosen.has(p.id) || reset) $('.lib').append(tile(p, chosen.has(p.id))); $<HTMLElement>('.more').hidden = !d.more; page++; };
  let wait: any; $('[type=search]').addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(() => load(true), 300); });
  $('[type=search]').addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Enter') e.preventDefault(); });
  $('.more').addEventListener('click', () => load());
  $('[type=file]').addEventListener('change', async (e) => { const input = e.target as HTMLInputElement, files = [...input.files!]; let n = 0; for (const f of files) { toast(`Uploading ${++n} of ${files.length}…`); const p = await upload(f); if (p) $('.lib').prepend(tile(p, true)); } input.value = ''; if (n) toast('Upload finished.'); });
  load(); dialog.showModal();
  return new Promise((done) => { $('.yes').addEventListener('click', () => { done([...chosen.values()]); dialog!.close(); }); $('.no').addEventListener('click', () => dialog!.close()); dialog!.addEventListener('close', () => done([])); });
}

export function pictures(el: HTMLElement, changed: () => void) {
  const many = el.dataset.kind === 'gallery', box = el.querySelector<HTMLElement>('.pics')!; let list: Pic[] = JSON.parse(el.dataset.value!), dragged = -1;
  const draw = () => { box.replaceChildren(...list.map((p, i) => { const d = document.createElement('div'); d.className = 'pic'; d.draggable = many; const img = new Image(); img.src = p.thumb; img.alt = p.alt; d.append(img); const row = document.createElement('div');
    const btn = (t: string, label: string, f: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-label', label); b.title = label; b.addEventListener('click', f); row.append(b); };
    if (many && i > 0) btn('←', 'Move earlier', () => move(i, i - 1));
    btn('✎', 'Describe this photo', () => describe(p, d, img)); btn('✕', 'Remove', () => { list.splice(i, 1); update(); });
    if (many && i < list.length - 1) btn('→', 'Move later', () => move(i, i + 1)); d.append(row);
    d.addEventListener('dragstart', () => (dragged = i)); d.addEventListener('dragover', (e) => { if (dragged >= 0) e.preventDefault(); }); d.addEventListener('drop', (e) => { e.preventDefault(); if (dragged >= 0) move(dragged, i); dragged = -1; }); return d; })); };
  const describe = (p: Pic, d: HTMLElement, img: HTMLImageElement) => { if (d.querySelector('input')) return; const i = document.createElement('input'); i.value = p.alt; i.placeholder = 'What is in the photo?'; i.setAttribute('aria-label', 'Photo description'); const save = async () => { if (i.value !== p.alt) { const r = await api('media-alt', { id: p.id, alt: i.value }); if (r.ok) { p.alt = img.alt = i.value; toast('Description saved.'); } } i.remove(); }; i.addEventListener('blur', save, { once: true }); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); i.blur(); } }); d.append(i); i.focus(); };
  const update = () => { draw(); changed(); }; const move = (a: number, b: number) => { list.splice(b, 0, ...list.splice(a, 1)); update(); };
  el.querySelector('.choose')!.addEventListener('click', async () => { const got = await pick(many); if (!got.length) return; list = many ? [...list, ...got.filter((g) => !list.some((p) => p.id === g.id))] : got; update(); }); draw();
  return () => (many ? list.map((p) => p.id) : (list[0]?.id ?? null));
}
