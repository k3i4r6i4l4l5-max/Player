/* Native controls stay in charge of focus, shortcuts and form submission. */
export function bindGlass() {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const controls = 'button, summary, .cover-actions label, .tag-chip';
  const animations = new WeakMap();

  // A click can start and finish between two paints. Give it a complete release.
  document.addEventListener('click', event => {
    const host = event.target.closest(controls);
    if (!host || host.matches(':disabled, .album-arrow') || reduced.matches) return;
    animations.get(host)?.cancel();
    const compact = host.offsetWidth < 90;
    animations.set(host, host.animate([
      {scale: compact ? '.95' : '.97', filter: 'brightness(1.24)'},
      {scale: compact ? '1.015' : '1.012', filter: 'brightness(1.06)', offset: .62},
      {scale: '1', filter: 'brightness(1)'}
    ], {duration: 245, easing: 'cubic-bezier(.2,.7,.35,1)'}));
  }, true);

  if (!window.PlayerGlass) return;
  const {GLOW, LIGHT} = window.PlayerGlass;
  function tuneLight() {
    GLOW.amount = reduced.matches ? 0 : .65;
    GLOW.stack = 1;
    LIGHT.on = !reduced.matches;
    LIGHT.press = .45;
  }
  tuneLight();
  reduced.addEventListener('change', tuneLight);
  const engine = window.PlayerGlass.getGlassEngine();
  if (!engine) return;
  const {stepSpring, SPRINGS} = window.PlayerGlass;
  const surface = [1, 1, 1];
  // One moving lens per switch, including the CSS-only fallback.
  const buttons = document.querySelectorAll(
    '.library-toggle, #library-action, #local-import, #tags-open, #manage-upload, .move-cancel, .switch-lens'
  );
  for (const host of buttons) {

    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.className = 'glass-lens';
    host.prepend(canvas);
    host.classList.add('glass-host');
    const hover = {x: 0, v: 0};
    let over = false;
    const target = host.closest('nav, .tag-modes') || host;
    const view = {
      canvas, ctx: canvas.getContext('2d'), dirty: true, visible: true, button: true,
      step(dt, reducedMotion) {
        const lift = !reducedMotion && (over || target.matches(':focus-visible')) && !host.disabled ? 1 : 0;
        return stepSpring(hover, lift, SPRINGS.hoverX, dt);
      },
      lens() {
        const w = host.clientWidth, h = host.clientHeight;
        if (!w || !h) return null;
        const pad = 10;
        return {
          left: -pad, top: -pad, width: w + pad * 2, height: h + pad * 2,
          unit: h / 120, cx: w / 2 + pad, cy: h / 2 + pad,
          hx: w / 2 + hover.x, hy: h / 2 + hover.x, radius: h / 2 + hover.x,
          bodyX: 0, bevel: 35, shadow: .12, shadowSoftness: 22, shadowOffset: 10,
          strength: .42 + .12 * hover.x, surface, edgeClear: .28,
          color: [.98, .98, .975],
          cursorLight: !reduced.matches, pointerLight: !reduced.matches
        };
      },
      drawn() { host.classList.add('glass-ready'); },
      lost() { host.classList.remove('glass-ready'); }
    };
    function refresh() {
      view.visible = !!host.offsetWidth;
      view.dirty = true;
      engine.wake();
    }
    target.addEventListener('pointerenter', e => { over = e.pointerType !== 'touch'; refresh(); });
    target.addEventListener('pointerleave', () => { over = false; refresh(); });
    target.addEventListener('focusin', refresh);
    target.addEventListener('focusout', refresh);
    new ResizeObserver(refresh).observe(host);
    reduced.addEventListener('change', refresh);
    engine.add(view);
  }
}
