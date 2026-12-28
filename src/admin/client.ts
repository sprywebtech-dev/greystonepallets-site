/** Shared by every admin screen: calling the API, messages, two-step delete buttons. */
export function toast(message: string, bad = false) { const t = document.querySelector<HTMLElement>('.toast')!; t.textContent = message; t.classList.toggle('bad', bad); t.hidden = false; clearTimeout((t as any).timer); (t as any).timer = setTimeout(() => (t.hidden = true), bad ? 9000 : 5000); }
export async function api<T = any>(action: string, body: unknown): Promise<T & { ok: boolean; message?: string }> {
  try {
    const r = await fetch(`/admin/api/${action}/`, { method: 'POST', body: body instanceof FormData ? body : JSON.stringify(body), headers: body instanceof FormData ? {} : { 'Content-Type': 'application/json' } });
    const d = (await r.json()) as any; if (!d.ok) toast(d.message || 'Something went wrong.', true); return d;
  } catch { toast('Could not reach the server. Your changes are still on this page; please try again.', true); return { ok: false } as any; }
}
/** After a redirect or reload, show the message from the page before. */
export const later = (message = '') => sessionStorage.setItem('toast', message);
const waiting = sessionStorage.getItem('toast'); if (waiting) { sessionStorage.removeItem('toast'); toast(waiting); }
/** The first click asks, the second does it. `ask` can be worked out at the first click; an empty answer stops there. */
export function armed(button: HTMLButtonElement, run: () => Promise<void>, ask: string | (() => string) = 'Click again to delete') {
  const label = button.textContent!; let on = false;
  button.addEventListener('click', async () => { if (!on) { const text = typeof ask === 'string' ? ask : ask(); if (!text) return; on = true; button.textContent = text; setTimeout(() => { on = false; button.textContent = label; }, 4000); return; } button.disabled = true; await run(); button.disabled = false; });
}
document.querySelectorAll<HTMLButtonElement>('[data-do]').forEach((b) => {
  const run = async () => { const d = await api(b.dataset.do!, JSON.parse(b.dataset.body || '{}')); if (d.ok) { later(d.message); b.dataset.to ? location.assign(b.dataset.to) : location.reload(); } };
  b.dataset.ask ? armed(b, run, b.dataset.ask) : b.addEventListener('click', async () => { b.disabled = true; await run(); b.disabled = false; });
});
document.querySelectorAll<HTMLFormElement>('form[data-api]').forEach((f) => f.addEventListener('submit', async (e) => { e.preventDefault(); const b = f.querySelector('button')!; b.disabled = true; const d = await api(f.dataset.api!, Object.fromEntries(new FormData(f))); b.disabled = false; if (d.ok) { later(d.message); location.reload(); } }));
