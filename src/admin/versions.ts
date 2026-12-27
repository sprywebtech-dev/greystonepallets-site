/** The versions of a pallet: one box of figures per part number. */
import { armed } from './client';
import { SPECS, type Version } from '../lib/pallets';

export function versions(el: HTMLElement, changed: () => void) {
  const box = el.querySelector<HTMLElement>('.versions')!;
  const add = (v: Partial<Version> = {}, after?: Element) => {
    const set = document.createElement('fieldset'), grid = document.createElement('div'), bar = document.createElement('div');
    set.className = 'version'; grid.className = 'version__grid'; bar.className = 'version__bar';
    for (const s of SPECS) {
      const l = document.createElement('label'), i = document.createElement('input');
      l.textContent = s.label; l.classList.toggle('version__wide', 'wide' in s); i.name = s.key; i.maxLength = 120; i.value = v[s.key] ?? ''; l.append(i); grid.append(l);
    }
    const copy = document.createElement('button'), remove = document.createElement('button');
    copy.type = remove.type = 'button'; copy.className = 'b b--sm'; remove.className = 'b b--sm b--danger'; copy.textContent = 'Copy this version'; remove.textContent = 'Remove';
    copy.addEventListener('click', () => { add({ ...read(set), tab: '', part: '' }, set).querySelector('input')!.focus(); changed(); });
    armed(remove, async () => { set.remove(); changed(); }, 'Click again to remove');
    bar.append(copy, remove); set.append(grid, bar); after ? after.after(set) : box.append(set);
    return set;
  };
  const read = (set: Element) => Object.fromEntries([...set.querySelectorAll('input')].map((i) => [i.name, i.value])) as Version;
  const list: Version[] = JSON.parse(el.dataset.value!); (list.length ? list : [{}]).forEach((v) => add(v));
  el.querySelector('.add')!.addEventListener('click', () => { add().querySelector('input')!.focus(); changed(); });
  return () => [...box.children].map(read);
}
