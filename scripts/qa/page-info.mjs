// Serialized by Playwright. Keep all browser-side helpers inside this function.
export function readPage({ document, location, getComputedStyle } = globalThis) {
  const main = document.querySelector('main') || document.body;
  return {
    hash: location.hash,
    h1: main.querySelector('h1')?.textContent?.trim() || '',
    text: main.innerText,
    textLength: main.innerText.trim().length,
    crashed: !!document.querySelector('.crashed'),
    overflowX: main.scrollWidth - main.clientWidth,
    // Tekst klemt til en smal søyle (ett ord eller noen bokstaver per linje).
    squeezed: [...main.querySelectorAll('div, p, span')].filter((e) => {
      if (e.children.length || e.textContent.trim().length < 25) return false;
      const r = e.getBoundingClientRect(); const lh = parseFloat(getComputedStyle(e).lineHeight) || 18;
      return r.width > 0 && r.width < 90 && r.height > lh * 4;
    }).slice(0, 3).map((e) => e.textContent.trim().slice(0, 40)),
    ...(() => {
      // Paneler oppå hverandre og innhold som stikker ut av panelet sitt, eller overskrifter og tall som kuttes.
      const shown = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
      const floating = (e) => e.closest('.menu, .popover, .modal, .overlay, [role="dialog"], [role="menu"], [role="tooltip"]');
      const els = [...main.querySelectorAll('.widget')].filter((e) => shown(e) && !floating(e));
      const name = (e) => (e.querySelector('.w-head')?.firstChild?.textContent || e.querySelector('.w-head')?.textContent || e.className).trim().slice(0, 40);
      const panels = els.map((e) => { const r = e.getBoundingClientRect(); return { name: name(e), x: r.x, y: r.y, w: r.width, h: r.height, inside: els.flatMap((p, i) => (p !== e && p.contains(e) ? [i] : [])) }; });
      const clipped = [];
      for (const e of els) {
        const cs = getComputedStyle(e);
        if (cs.overflowX === 'visible' && e.scrollWidth > e.clientWidth + 2) clipped.push({ panel: name(e), by: e.scrollWidth - e.clientWidth });
      }
      // Measure plain text, not the often wider block. Stop at the first horizontal
      // clipping or scrolling boundary; content inside a scroller can be reached.
      function cutByParent(e) {
        if (e.childElementCount || !e.textContent.trim() || e.closest('dialog')) return false;
        for (let p = e.parentElement; p && p !== main; p = p.parentElement) {
          const { overflowX } = getComputedStyle(p);
          if (overflowX === 'visible') continue;
          if (!['hidden', 'clip'].includes(overflowX) || !p.clientWidth) return false;
          const box = p.getBoundingClientRect();
          if (Math.abs(box.width - p.offsetWidth) > 1) return false; // scaled layout
          const range = document.createRange();
          range.selectNodeContents(e);
          const text = range.getBoundingClientRect();
          const left = box.left + p.clientLeft;
          return text.width > 0 && text.height > 0 && (text.left < left - 2 || text.right > left + p.clientWidth + 2);
        }
        return false;
      }
      for (const e of main.querySelectorAll('.w-head, .w-note, .big, .stat-value, .label, .stat .chip, h1, h2, h3')) {
        if (!shown(e) || floating(e) || e.closest('.cards, .card')) continue;
        const cut = getComputedStyle(e).overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 1;
        if (cut || cutByParent(e)) clipped.push({ text: e.textContent.trim().slice(0, 40) });
      }
      return { panels, clipped: clipped.slice(0, 8) };
    })(),
    brokenImages: [...document.querySelectorAll('img')].filter((i) => i.complete && i.naturalWidth === 0 && i.getAttribute('src')).map((i) => i.getAttribute('src')),
    links: [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href')),
  };
}
