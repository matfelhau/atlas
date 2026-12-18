// Render-tester (Test-teamets forslag): tegn en side til HTML uten nettleser og sjekk at den bruker de delte klassene.
// Bruk: const html = await render('../../src/pages/X.jsx', props).
import { register } from 'node:module';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

register('./jsx-hooks.mjs', import.meta.url);

export async function render(path, props = {}, name = 'default') {
  const mod = await import(new URL(path, import.meta.url).href);
  return renderToStaticMarkup(createElement(mod[name], props));
}

// Alle klassenavn i HTML-en, som et sett.
export const classes = (html) => new Set([...html.matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1].split(/\s+/).filter(Boolean)));
