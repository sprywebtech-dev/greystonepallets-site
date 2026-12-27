import { Node } from '@tiptap/core';

/** A video file in the text, saved as <video controls>. */
export const Video = Node.create({
  name: 'video', group: 'block', atom: true, draggable: true,
  addAttributes: () => ({ src: { default: null }, poster: { default: null } }),
  parseHTML: () => [{ tag: 'video[src]' }],
  renderHTML: ({ HTMLAttributes: { src, poster } }) => ['video', { controls: '', preload: 'metadata', src, ...(poster && { poster }) }],
});
