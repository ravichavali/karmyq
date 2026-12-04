// apps/landing/scripts/render-markdown.mjs — renders markdown exactly as MarkdownContent.tsx does, so
// gates judge structure by the renderer that publishes the page. stdin: JSON {id: markdown};
// stdout: JSON {id: html}. Keep the plugin list identical to MarkdownContent.tsx (a test checks it).
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

let raw = '';
for await (const chunk of process.stdin) raw += chunk;
const out = {};
for (const [id, md] of Object.entries(JSON.parse(raw))) {
  out[id] = renderToStaticMarkup(createElement(Markdown, { remarkPlugins: [remarkGfm] }, md));
}
process.stdout.write(JSON.stringify(out));
