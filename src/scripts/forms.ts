/** Sends every form with fetch, shows the result in place, and loads Turnstile on first interaction. */
declare global { interface Window { turnstile?: any; zaraz?: any } }
let loading: Promise<void> | undefined;
const loadTurnstile = () => (loading ??= new Promise((done) => {
  const s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.onload = () => done(); document.head.append(s);
}));
for (const form of document.querySelectorAll<HTMLFormElement>('form[data-form]')) {
  const status = form.querySelector<HTMLElement>('.form__status')!;
  const button = form.querySelector<HTMLButtonElement>('.form__submit')!;
  const box = form.querySelector<HTMLElement>('[data-turnstile]');
  let widget: string | undefined;
  (form.elements.namedItem('started_at') as HTMLInputElement).value = String(Math.floor(Date.now() / 1000));
  if (box) form.addEventListener('focusin', async () => { await loadTurnstile(); widget ??= window.turnstile.render(box, { sitekey: box.dataset.turnstile, action: 'contact' }); }, { once: true });
  // Pallet picker: the closed box shows what is ticked.
  const pick = form.querySelector('.form__pick'), summary = pick?.querySelector('summary');
  const showPicked = () => { if (summary) summary.textContent = [...pick!.querySelectorAll<HTMLInputElement>(':checked')].map((c) => c.value).join(', ') || summary.dataset.empty!; };
  pick?.addEventListener('change', showPicked);
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); button.disabled = true; status.textContent = 'Sending…'; status.dataset.state = '';
    try {
      const r = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
      const d = (await r.json()) as { ok: boolean; message: string };
      status.textContent = d.message; status.dataset.state = d.ok ? 'ok' : 'error';
      if (d.ok) { form.reset(); showPicked(); window.zaraz?.track('generate_lead', { form_name: form.dataset.form }); document.dispatchEvent(new CustomEvent('form:sent', { detail: form.dataset.form })); }
    } catch { status.textContent = 'Something went wrong. Please try again or call us.'; status.dataset.state = 'error'; }
    if (widget) window.turnstile.reset(widget);
    button.disabled = false;
  });
}
export {};
