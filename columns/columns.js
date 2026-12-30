/* the columns of writing one by one, cut out of the strip, and the way back from a click to the scan */
(async () => {
  const $ = id => document.getElementById(id), json = async u => (await fetch(u)).json();
  const [C, P] = await Promise.all([json('columns.json?v=1'), json('../turns.json?v=2')]), N = C.columns, MM = 1000 / P.um;
  const dzi = n => ({ Image: { xmlns: 'http://schemas.microsoft.com/deepzoom/2008', Url: `../${n}_files/`, Format: 'jpg', Overlap: '0', TileSize: String(P.tile), Size: { Width: String(P.width), Height: String(P.height) } } });
  const view = OpenSeadragon({ element: $('view'), drawer: 'canvas', showNavigationControl: false, maxZoomPixelRatio: 4, visibilityRatio: .4, animationTime: .5, imageLoaderLimit: 12, gestureSettingsMouse: { clickToZoom: false, dblClickToZoom: true }, gestureSettingsTouch: { clickToZoom: false, dblClickToZoom: true } });
  const add = o => new Promise((ok, no) => view.addTiledImage({ ...o, success: e => ok(e.item), error: no }));
  // a page with the one before and the one after it, these two darker
  const box = q => new OpenSeadragon.Rect(q.x, C.y, q.w, C.h), wide = i => { const a = N[Math.max(0, i - 1)], b = N[Math.min(N.length - 1, i + 1)]; return new OpenSeadragon.Rect(a.x, C.y, b.x + b.w - a.x, C.h); }, from = () => { const m = /^#(?:c|col=)?(\d+)$/.exec(location.hash), i = m ? N.findIndex(q => q.c === +m[1]) : -1; return i < 0 ? N.findIndex(q => q.c === C.open) : i; };
  let at = from(), pin = null, asked = 0, sides = [];
  const scan = await add({ tileSource: dzi('scan'), clip: wide(at) }), ink = await add({ tileSource: dzi('ink'), clip: wide(at), compositeOperation: 'multiply', opacity: .92 });
  const nav = $('pages');
  N.forEach(q => { const a = document.createElement('a'); a.href = '#c' + q.c; a.innerHTML = `<span>${q.c}</span>`; a.title = `Column ${q.c}`; if (q.poor) a.className = 'poor'; nav.append(a); });
  // the small picture of the open column stands there until the first tile is drawn, the other small ones come after it, the nearest first
  const small = q => `url(small/c${String(q.c).padStart(3, '0')}.jpg?v=2)`, pics = () => [...N.keys()].sort((i, k) => Math.abs(i - at) - Math.abs(k - at)).forEach((i, k) => setTimeout(() => { nav.children[i].style.backgroundImage = small(N[i]); }, 12 * k));
  let drawn = 0; const first = () => { if (drawn++) return; $('view').style.background = ''; pics(); }; view.addOnceHandler('tile-drawn', () => setTimeout(first, 250)); setTimeout(first, 6000);
  const look = () => { ink.setOpacity($('scan').checked ? $('ink').value / 100 : 1); scan.setOpacity($('scan').checked ? 1 : 0); document.body.classList.toggle('white', !$('scan').checked); };
  function rule() { const px = scan.viewportToImageZoom(view.viewport.getZoom(true)) * MM, s = [1, 2, 5, 10, 20, 50].find(v => v * px > 60) || 50; $('ruler').firstElementChild.style.width = s * px + 'px'; $('ruler').lastElementChild.textContent = s < 10 ? `${s} mm` : `${s / 10} cm`; }
  const clear = () => { asked++; $('card').hidden = true; if (pin) view.removeOverlay(pin); pin = null; };
  function show(i, still) {
    i = Math.max(0, Math.min(N.length - 1, i)); const q = N[i]; at = i; clear(); if (!drawn) $('view').style.background = `${small(q)} center / contain no-repeat`;
    [scan, ink].forEach(o => o.setClip(wide(i))); sides.forEach(e => view.removeOverlay(e)); sides = [i - 1, i + 1].filter(k => N[k]).map(k => { const e = document.createElement('div'); e.className = 'side'; e.title = `Column ${N[k].c}`; view.addOverlay({ element: e, location: scan.imageToViewportRectangle(box(N[k])) }); new OpenSeadragon.MouseTracker({ element: e, clickHandler: v => v.quick && show(k) }).setTracking(true); return e; }); const r = scan.imageToViewportRectangle(box(q)); view.viewport.minZoomLevel = 0; view.viewport.fitBounds(r, true); view.viewport.minZoomLevel = view.viewport.getZoom(false) * .7;
    [...nav.children].forEach((a, k) => a.classList.toggle('on', k === i)); nav.children[i].scrollIntoView({ block: 'nearest', inline: 'center' });
    $('now').textContent = q.c; $('strip-link').href = '../#col=' + q.c; $('facts').innerHTML = `<b>Column ${q.c} of ${N.length}</b>, ${q.turns.length > 1 ? 'turns' : 'turn'} ${q.turns.join(', ')}. ${q.c >= C.run.from && q.c <= C.run.to ? `One of ${C.run.n} columns in a row (${C.run.from} to ${C.run.to}) with nearly the whole height left, ${C.run.metres} m at the end of the book.` : ''} ${q.note || ''}`; $('prev').disabled = i === 0; $('next').disabled = i === N.length - 1;
    if (!still) history.replaceState(null, '', '#c' + q.c); look(); rule();
  }
  // from a click back to the scan: every fourth node of a turn is kept, between them the sheet is bent like the nodes around
  const files = {}, coords = t => files[t] ||= fetch(`../coords/t${String(t).padStart(3, '0')}.bin?v=2`).then(r => r.arrayBuffer()).then(b => new Int16Array(b)).catch(e => { delete files[t]; throw e; });
  const T = Object.entries(P.turns).map(([t, v]) => ({ t: +t, ...v, n: Math.ceil(v.w / 4), m: Math.ceil(v.h / 4) }));
  async function find(x, y) {
    let best = null;
    for (const v of T) {
      const i = (y - v.y) * P.shrink / P.step, j = (x - v.x) * P.shrink / P.step; if (i < -1 || j < -1 || i > v.m || j > v.n) continue;
      const c = await coords(v.t), node = (a, b) => { const k = 3 * (a * v.n + b); return a >= 0 && b >= 0 && a < v.m && b < v.n && c[k] >= 0 ? [c[k], c[k + 1], c[k + 2]] : null; };
      const i0 = Math.floor(i), j0 = Math.floor(j), f = i - i0, g = j - j0; let s = 0, p = [0, 0, 0], far = 0;
      for (const [a, b, w] of [[0, 0, (1 - f) * (1 - g)], [0, 1, (1 - f) * g], [1, 0, f * (1 - g)], [1, 1, f * g]]) { const q = node(i0 + a, j0 + b); if (q) { s += w; p = p.map((u, k) => u + w * q[k]); } else far++; }
      if (s > .3 && (!best || s > best.s)) best = { t: v.t, s, p: p.map(u => Math.round(u / s)), rough: far > 0 };
    }
    return best;
  }
  view.addHandler('canvas-click', async e => {
    if (!e.quick) return; const q = scan.viewportToImageCoordinates(view.viewport.pointFromPixel(e.position)), c = N[at]; clear(); const me = asked; if (q.x < c.x || q.x > c.x + c.w || q.y < C.y || q.y > C.y + C.h) return;
    const f = await find(q.x, q.y).catch(() => null); if (me !== asked || !f) return;
    pin = document.createElement('div'); pin.className = 'pin'; view.addOverlay({ element: pin, location: scan.imageToViewportCoordinates(q.x, q.y), checkResize: false });
    const s = f.p.join(', '), k = $('card'); k.innerHTML = `<b>Turn ${f.t}</b><div>scan (z, y, x) <code>${s}</code></div>${f.rough ? '<div>At the rim of a hole, about .2 mm.</div>' : ''}`;
    for (const [n, go] of [['Copy coordinate', () => navigator.clipboard.writeText(s)], ['On the strip', () => { location.href = `../#z=${f.p[0]}&y=${f.p[1]}&x=${f.p[2]}&turn=${f.t}`; }]]) { const b = document.createElement('button'); b.textContent = n; b.onclick = go; k.append(b); }
    k.hidden = false;
  });
  view.addHandler('animation', rule); view.addHandler('resize', () => setTimeout(() => show(at, true), 60));
  addEventListener('hashchange', () => show(from(), true)); $('prev').onclick = () => show(at - 1); $('next').onclick = () => show(at + 1);
  addEventListener('keydown', e => { if (e.target.type === 'range') return; if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); show(at + (e.key === 'ArrowRight' ? 1 : -1)); } else if (e.key === 'Escape') { $('about').hidden = true; clear(); } }, true);
  $('ink').oninput = $('scan').onchange = look; $('about-open').onclick = () => { $('about').hidden = false; }; $('about-close').onclick = () => { $('about').hidden = true; }; $('about').onclick = e => { if (e.target === $('about')) $('about').hidden = true; };
  show(at, true); window.viewer = view;
})();
