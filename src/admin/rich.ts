import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { NodeSelection } from '@tiptap/pm/state';
import { Heading } from '@tiptap/extension-heading';
import { Photo } from './rich-photo';
import { Video } from './rich-video';
import { chooseFile } from './files';
import { pick } from './media';

/** Two heading sizes. Text pasted from Word or Google Docs keeps its headings, moved to these sizes: the title is the page's only h1. */
const Headings = Heading.extend({ parseHTML: () => [1, 2, 3, 4, 5, 6].map((n) => ({ tag: `h${n}`, attrs: { level: n < 3 ? 2 : 3 } })) }).configure({ levels: [2, 3] });

/** Turns a .rich box into an editor and returns a function that reads its HTML. */
export function rich(el: HTMLElement, changed: () => void) {
  const editor = new Editor({
    element: el.querySelector<HTMLElement>('.rich__area')!, content: JSON.parse(el.dataset.value!),
    extensions: [StarterKit.configure({ heading: false, code: false, codeBlock: false, link: { openOnClick: false, defaultProtocol: 'https' } }), Headings, Photo, Video],
    editorProps: { attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-label': el.dataset.label! } }, onUpdate: changed,
  });
  const bar = el.querySelector('.rich__bar')!, link = el.querySelector<HTMLElement>('.rich__link')!, input = link.querySelector('input')!;
  const tools: [string, string, () => unknown, (() => boolean)?][] = [
    ['B', 'Bold', () => editor.chain().focus().toggleBold().run(), () => editor.isActive('bold')], ['I', 'Italic', () => editor.chain().focus().toggleItalic().run(), () => editor.isActive('italic')], ['U', 'Underline', () => editor.chain().focus().toggleUnderline().run(), () => editor.isActive('underline')],
    ['H2', 'Heading', () => editor.chain().focus().toggleHeading({ level: 2 }).run(), () => editor.isActive('heading', { level: 2 })], ['H3', 'Small heading', () => editor.chain().focus().toggleHeading({ level: 3 }).run(), () => editor.isActive('heading', { level: 3 })],
    ['• List', 'Bullet list', () => editor.chain().focus().toggleBulletList().run(), () => editor.isActive('bulletList')], ['1. List', 'Numbered list', () => editor.chain().focus().toggleOrderedList().run(), () => editor.isActive('orderedList')], ['❝', 'Quote', () => editor.chain().focus().toggleBlockquote().run(), () => editor.isActive('blockquote')],
    ['Link', 'Link', () => { link.hidden = !link.hidden; if (!link.hidden) { input.value = editor.getAttributes('link').href ?? ''; input.focus(); } }, () => editor.isActive('link')],
    ['Photo', 'Insert a photo', async () => { const [p] = await pick(false); if (p) editor.chain().focus().insertContent({ type: 'photo', attrs: { src: p.large, alt: p.alt } }).run(); }], 
    ['File', 'Add a PDF, recording (MP3) or video (MP4)', async () => { const f = await chooseFile('.pdf,.mp3,.mp4'); if (!f) return; const c = editor.chain().focus(); (f.video ? c.insertContent({ type: 'video', attrs: { src: f.url } }) : editor.state.selection.empty ? c.insertContent([{ type: 'text', text: f.name, marks: [{ type: 'link', attrs: { href: f.url, target: '_blank' } }] }, { type: 'text', text: ' ' }]) : c.setLink({ href: f.url, target: '_blank' })).run(); }],
    ['↶', 'Undo', () => editor.chain().focus().undo().run()], ['↷', 'Redo', () => editor.chain().focus().redo().run()],
  ];
  const buttons = tools.map(([t, label, run, on]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.title = label; b.setAttribute('aria-label', label); b.addEventListener('click', run); bar.append(b); return [b, on] as const; });
  editor.on('transaction', () => buttons.forEach(([b, on]) => b.classList.toggle('on', Boolean(on?.()))));
  const setLink = () => { let href = input.value.trim(); if (href && !/^(https?:|mailto:|tel:|\/|#)/i.test(href)) href = href.includes('@') ? `mailto:${href}` : `https://${href}`; const c = editor.chain().focus().extendMarkRange('link'); (href ? c.setLink({ href, target: href.startsWith('/') ? null : '_blank' }) : c.unsetLink()).run(); link.hidden = true; };
  link.querySelector('button')!.addEventListener('click', setLink); input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); setLink(); } });
  // Description and caption boxes, shown while a photo is selected
  const photo = el.querySelector<HTMLElement>('.rich__photo')!, boxes = [...photo.querySelectorAll('input')];
  const selected = () => { const s = editor.state.selection; return s instanceof NodeSelection && s.node.type.name === 'photo' ? s : null; };
  editor.on('transaction', () => { const s = selected(); photo.hidden = !s; if (s) boxes.forEach((b) => { if (b !== document.activeElement) b.value = s.node.attrs[b.name] ?? ''; }); });
  boxes.forEach((b) => { b.addEventListener('input', () => { if (selected()) editor.commands.updateAttributes('photo', { [b.name]: b.value }); }); b.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); }); });
  return () => (editor.isEmpty ? '' : editor.getHTML());
}
