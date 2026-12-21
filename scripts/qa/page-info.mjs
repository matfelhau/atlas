// Serialized by Playwright. Keep all browser-side helpers inside this function.
export function readPage({ document, location, getComputedStyle } = globalThis) {
  const main = document.querySelector('main') || document.body;
  return {
    hash: location.hash,
    h1: main.querySelector('h1')?.textContent?.trim() || '',
    text: main.innerText,
    textLength: main.innerText.trim().length,
    bigUnknown: [...main.querySelectorAll('.big, .stat-value')].map((e) => e.textContent.trim()).filter((t) => t.startsWith('Unknown')).slice(0, 5),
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
      // Intersect horizontal clips up to the first scroller. Content beyond
      // that boundary can be reached by scrolling.
      function cutByParent(e) {
        if (!e.textContent.trim() || e.closest('dialog')) return null;
        let left = -Infinity, right = Infinity;
        for (let p = e.parentElement; p && p !== main; p = p.parentElement) {
          const { overflowX } = getComputedStyle(p);
          if (overflowX === 'visible') continue;
          if (!['hidden', 'clip'].includes(overflowX)) break;
          if (!p.clientWidth) continue;
          const box = p.getBoundingClientRect();
          if (Math.abs(box.width - p.offsetWidth) > 1) continue; // scaled layout
          const start = box.left + p.clientLeft;
          left = Math.max(left, start);
          right = Math.min(right, start + p.clientWidth);
        }
        if (left === -Infinity) return null;
        // Child elements such as .w-note are checked separately.
        const range = document.createRange();
        for (const node of e.childElementCount ? e.childNodes : [e]) {
          if (node !== e && (node.nodeType !== 3 || !node.textContent.trim())) continue;
          range.selectNodeContents(node);
          const text = range.getBoundingClientRect();
          if (text.width > 0 && text.height > 0 && (text.left < left - 2 || text.right > right + 2)) return node.textContent;
        }
        return null;
      }
      for (const e of main.querySelectorAll('.w-head, .w-note, .big, .stat-value, .label, .stat .chip, h1, h2, h3')) {
        if (!shown(e) || floating(e) || e.closest('.cards, .card')) continue;
        const cut = getComputedStyle(e).overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 1;
        const text = cut ? e.textContent : cutByParent(e);
        if (text) clipped.push({ text: text.trim().slice(0, 40) });
      }
      return { panels, clipped: clipped.slice(0, 8) };
    })(),
    // Event reward rows (spec 219): each must stay at most EVENT_ROW_MAX_PX high.
    eventRows: [...main.querySelectorAll('.event-row.evr')].map((e) => Math.round(e.getBoundingClientRect().height * 10) / 10).filter((h) => h > 0),
    brokenImages: [...document.querySelectorAll('img')].filter((i) => i.complete && i.naturalWidth === 0 && i.getAttribute('src')).map((i) => i.getAttribute('src')),
    links: [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href')),
  };
}
