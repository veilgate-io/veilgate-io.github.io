// Progressive enhancement only: every page reads fine without this file.

// --- code blocks: tabs and copy ---
for (const block of document.querySelectorAll('.code')) {
  const tabs = [...block.querySelectorAll('[role="tab"]')];
  const panels = [...block.querySelectorAll('pre')];
  const select = (i) => {
    tabs.forEach((t, n) => t.setAttribute('aria-selected', String(n === i)));
    panels.forEach((p, n) => { p.hidden = tabs.length > 0 && n !== i; });
  };
  // Picking a tab picks the tab with the same name in the other blocks of the page (Express here, Express there).
  block.pick = (name) => { const i = tabs.findIndex((t) => t.textContent === name); if (i >= 0) select(i); };
  tabs.forEach((t) => t.addEventListener('click', () => {
    for (const other of document.querySelectorAll('.code')) other.pick?.(t.textContent);
  }));
  if (tabs.length) select(0);

  const copy = block.querySelector('.copy');
  if (!copy) continue;
  const label = copy.textContent;
  copy.addEventListener('click', async () => {
    const shown = panels.find((p) => !p.hidden) || panels[0];
    try {
      await navigator.clipboard.writeText(shown.innerText.replace(/^\$ /gm, '').trim());
      copy.textContent = copy.dataset.done || '✓';
      setTimeout(() => { copy.textContent = label; }, 1400);
    } catch { /* clipboard unavailable: the text is still selectable */ }
  });
}

// --- header rule once the page has scrolled ---
const header = document.querySelector('.top');
const onScroll = () => header.classList.toggle('scrolled', scrollY > 8);
addEventListener('scroll', onScroll, { passive: true });
onScroll();

// --- language menu closes on outside click / Escape ---
const menu = document.querySelector('.langmenu');
if (menu) {
  document.addEventListener('click', (e) => { if (!menu.contains(e.target)) menu.open = false; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') menu.open = false; });
}

// --- features: pick an item, show its code ---
const features = document.querySelector('.features');
if (features) {
  features.classList.add('js');
  const items = [...features.querySelectorAll('.fitem')];
  const panels = [...features.querySelectorAll('.fpanels .code')];
  const show = (i) => {
    items.forEach((el, n) => el.setAttribute('aria-expanded', String(n === i)));
    panels.forEach((el, n) => el.classList.toggle('on', n === i));
  };
  items.forEach((el, i) => el.addEventListener('click', () => show(i)));
  show(0);
}

// --- docs: highlight the section being read ---
const tocLinks = [...document.querySelectorAll('.toc a')];
if (tocLinks.length && 'IntersectionObserver' in window) {
  const byId = new Map(tocLinks.map((a) => [a.getAttribute('href').slice(1), a]));
  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      tocLinks.forEach((a) => a.classList.remove('on'));
      byId.get(e.target.id)?.classList.add('on');
    }
  }, { rootMargin: '-90px 0px -70% 0px' });
  document.querySelectorAll('.prose h2[id]').forEach((h) => seen.observe(h));
}

// --- hero: a gate drawn in ciphertext ---
// A grid of hex digits. Cells on the arch are bright, the cells inside it (the veil) flicker,
// everything else is a faint dot field that fades with distance.
const canvas = document.querySelector('.veil');
if (canvas) {
  const ctx = canvas.getContext('2d');
  const HEX = '0123456789abcdef';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pick = () => HEX[(Math.random() * 16) | 0];
  let cells = [], w = 0, h = 0, size = 20, visible = true, lastTick = 0;

  const layout = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    size = w < 700 ? 16 : 20;
    const cx = w / 2;
    const R = Math.min(w * 0.46, h * 0.5);          // outer radius of the arch, sized to frame the copy
    const r = R * 0.72;                             // inner radius: the opening
    const cy = R + size * 1.5;                      // centre of the semicircle; legs run to the bottom
    cells = [];
    const x0 = (w % size) / 2 + size / 2;
    for (let y = size / 2; y < h; y += size) {
      for (let x = x0; x < w; x += size) {
        const dx = Math.abs(x - cx);
        const d = y < cy ? Math.hypot(dx, y - cy) : dx;
        const zone = d <= r ? 2 : d <= R ? 1 : 0;
        const fade = zone ? 1 : Math.max(0, 1 - (d - R) / (R * 1.5));
        if (fade <= 0.02) continue;
        cells.push({ x, y, zone, fade, ch: pick(), heat: Math.random() });
      }
    }
  };

  const draw = (now) => {
    ctx.clearRect(0, 0, w, h);
    ctx.font = `${size * 0.62}px ui-monospace, "SF Mono", Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const c of cells) {
      const edge = 1;
      if (c.zone === 1) {
        const pulse = 0.72 + 0.28 * Math.sin(now / 1100 - c.y / 46);
        ctx.fillStyle = `rgba(197, 240, 74, ${(pulse * edge).toFixed(3)})`;
        ctx.fillText(c.ch, c.x, c.y);
      } else if (c.zone === 2) {
        ctx.fillStyle = `rgba(244, 241, 234, ${((0.1 + 0.42 * c.heat) * edge).toFixed(3)})`;
        ctx.fillText(c.ch, c.x, c.y);
      } else if (c.heat > 0.55) {
        ctx.fillStyle = `rgba(244, 241, 234, ${(0.3 * c.heat * c.fade * edge).toFixed(3)})`;
        ctx.fillText(c.ch, c.x, c.y);
      } else {
        ctx.fillStyle = `rgba(244, 241, 234, ${(0.16 * c.fade * edge).toFixed(3)})`;
        ctx.fillRect(c.x - 0.75, c.y - 0.75, 1.5, 1.5);
      }
    }
  };

  const frame = (now) => {
    if (visible) {
      if (now - lastTick > 90) {
        lastTick = now;
        for (const c of cells) c.heat *= 0.93;
        for (let i = 0, n = Math.ceil(cells.length * 0.035); i < n; i++) {
          const c = cells[(Math.random() * cells.length) | 0];
          c.ch = pick(); c.heat = 1;
        }
      }
      draw(now);
    }
    requestAnimationFrame(frame);
  };

  layout();
  addEventListener('resize', () => { layout(); if (still) draw(0); });
  if (still) draw(0);
  else {
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(canvas);
    requestAnimationFrame(frame);
  }
}
