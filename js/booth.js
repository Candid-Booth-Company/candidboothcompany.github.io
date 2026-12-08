// Photo booth hero: turns scroll position into the three-step sequence
//   1. curtain slides open        (--open)
//   2. camera pushes into booth   (--zoom)
//   3. photostrip prints          (--strip)
// The room/booth ("world") and the curtain overlay share one transform that
// zooms toward the doorway. The interior layer is clipped to wherever the
// doorway is on screen, so you see inside through it until it fills the view.
(function () {
  const hero = document.querySelector('.booth-hero');
  const stage = document.getElementById('stage');
  const world = document.getElementById('world');
  const doorway = document.getElementById('doorway');
  const doorDress = document.getElementById('doorDress');
  const interior = document.getElementById('interior');
  const scene = document.getElementById('scene');
  const flash = document.getElementById('flash');
  const nav = document.getElementById('siteNav');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  document.getElementById('year').textContent = new Date().getFullYear();

  const clamp = (v) => Math.min(1, Math.max(0, v));
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);

  // Doorway geometry with no zoom applied, in stage pixels
  let door = { cx: 0, cy: 0, w: 1, h: 1 };
  let W = 1, H = 1;
  let maxZoom = 1;    // world scale at which the doorway covers the screen
  let sceneStart = 1; // interior scale when it's just a view through the doorway

  function measure() {
    stage.style.setProperty('--world-t', 'none');
    const s = stage.getBoundingClientRect();
    const d = doorway.getBoundingClientRect();
    W = s.width;
    H = s.height;
    door = { cx: d.left - s.left + d.width / 2, cy: d.top - s.top + d.height / 2, w: d.width, h: d.height };
    maxZoom = Math.max(W / door.w, H / door.h) * 1.04;
    sceneStart = Math.max(door.w / W, door.h / H);

    stage.style.setProperty('--ox', door.cx + 'px');
    stage.style.setProperty('--oy', door.cy + 'px');
    Object.assign(doorDress.style, {
      left: d.left - s.left + 'px',
      top: d.top - s.top + 'px',
      width: d.width + 'px',
      height: d.height + 'px',
    });
    update();
  }

  let flashed = false;
  let ticking = false;

  function update() {
    ticking = false;

    let p = 1;
    if (!reducedMotion.matches) {
      const r = hero.getBoundingClientRect();
      const scrollable = r.height - H;
      p = scrollable > 0 ? clamp(-r.top / scrollable) : 1;
    }

    const open = easeInOut(clamp(p / 0.32));
    const zoom = easeInOut(clamp((p - 0.36) / 0.4));
    const strip = easeOut(clamp((p - 0.82) / 0.14));

    // Zoom toward the doorway; exponential scale feels like steady forward motion
    const s = Math.pow(maxZoom, zoom);
    const tx = (W / 2 - door.cx) * zoom;
    const ty = (H / 2 - door.cy) * zoom;
    stage.style.setProperty('--world-t', `translate(${tx}px, ${ty}px) scale(${s})`);

    // Where the doorway is on screen right now
    const cx = door.cx + tx;
    const cy = door.cy + ty;
    const hw = (door.w * s) / 2;
    const hh = (door.h * s) / 2;
    const top = Math.max(0, cy - hh);
    const left = Math.max(0, cx - hw);
    const right = Math.max(0, W - (cx + hw));
    const bottom = Math.max(0, H - (cy + hh));
    interior.style.clipPath = `inset(${top}px ${right}px ${bottom}px ${left}px)`;

    // Interior grows at its own (slower) rate, which reads as depth
    const si = Math.pow(sceneStart, 1 - zoom);
    scene.style.transform = `translate(${cx - W / 2}px, ${cy - H / 2}px) scale(${si})`;

    hero.style.setProperty('--open', open.toFixed(4));
    hero.style.setProperty('--zoom', zoom.toFixed(4));
    hero.style.setProperty('--strip', strip.toFixed(4));
    hero.classList.toggle('at-rest', open === 0);

    // Camera flash once you're fully inside
    if (zoom >= 1 && !flashed && !reducedMotion.matches) {
      flashed = true;
      flash.classList.remove('fire');
      void flash.offsetWidth;
      flash.classList.add('fire');
    } else if (zoom < 0.5) {
      flashed = false;
    }

    const pastHero = window.scrollY > hero.offsetHeight - H;
    nav.classList.toggle('visible', p > 0.97 || pastHero);
    nav.classList.toggle('solid', window.scrollY > hero.offsetHeight - 80);
  }

  function requestUpdate() {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  }

  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', measure);
  reducedMotion.addEventListener('change', measure);
  if (document.fonts) document.fonts.ready.then(measure);
  measure();
})();
