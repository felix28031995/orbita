// A small touch screen warrants a smaller rendering budget, not a 2D-only library.
const weak = typeof navigator !== 'undefined' && (
  (navigator.deviceMemory > 0 && navigator.deviceMemory <= 2) ||
  (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 2)
);
export const mobileLite = typeof window !== 'undefined' && (
  weak || window.matchMedia?.('(pointer:coarse), (max-width:580px)')?.matches
);
export function initialView() {
  const view = localStorage.getItem('orbita.view');
  if (['grid', 'list', '3d'].includes(view)) return view;
  return weak || window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ? 'grid' : '3d';
}
export function occluded() {
  return document.body.classList.contains('detail-open') ||
    document.getElementById('modals')?.childElementCount ||
    document.querySelector('body > dialog[open]');
}

// At most one pending frame. A renderer may request a short tail or continue
// frame-by-frame for physics; a sleeping renderer never polls the DOM.
export function onDemand(draw, enabled = () => true) {
  let raf = 0, until = 0, last = 0, visible = false;
  const canDraw = () => !document.hidden && document.body.dataset.route === 'library' && enabled() && !occluded();
  const wake = (ms = 0) => {
    if (!canDraw()) return;
    if (ms > 0) until = Math.max(until, performance.now() + ms);
    if (!raf) raf = requestAnimationFrame(frame);
  };
  function frame() {
    raf = 0;
    if (!canDraw()) { last = 0; return; }
    const now = performance.now(), dt = last ? (now - last) / 1000 : 1 / 60;
    const more = draw(now, dt, !last);
    last = more || performance.now() < until || raf ? now : 0;
    if (last && !raf) raf = requestAnimationFrame(frame);
  }
  function sync() {
    const next = !!canDraw();
    if (visible === next) return;
    visible = next;
    if (next) wake();
    else { cancelAnimationFrame(raf); raf = last = until = 0; }
  }
  const obs = new MutationObserver(sync);
  obs.observe(document.body, { childList: true, attributeFilter: ['class','data-route','data-view'] });
  obs.observe(document.getElementById('modals'), { childList: true });
  document.addEventListener('visibilitychange', sync);
  document.addEventListener('close', sync, true);
  addEventListener('pageshow', () => wake());
  sync();
  return wake;
}
