// =====================================================================
// Photo booth hero: turns scroll position into the three-step sequence
//   1. curtain slides open        (--open)
//   2. camera pushes into booth   (--zoom)
//   3. photostrip prints          (--strip)
//
// The big idea:
// - The room/booth ("world") and the curtain overlay share one transform
//   that zooms toward the doorway.
// - The interior layer is a full-screen scene, but it is clipped (cut)
//   to wherever the doorway currently is on screen. So at first you only
//   see inside the booth through the doorway, and as the doorway grows
//   to fill the screen, the inside of the booth fills the screen too.
// - Everything else (curtain sliding, photostrip, glows) is done in CSS
//   using the --open / --zoom / --strip numbers this script sets.
// =====================================================================

// Wrap everything in a function that runs immediately: "(function () { ... })();"
// This keeps all our variable names private, so they can't clash with any
// other script on the page.
(function () {

  // ---------------------------------------------------------------
  // 1. Find the elements on the page we need to work with.
  //    document.querySelector('.x') finds the first element with class "x".
  //    document.getElementById('x') finds the element with id="x".
  // ---------------------------------------------------------------
  const hero = document.querySelector('.booth-hero');   // the tall hero section; how far we've scrolled through it drives everything
  const stage = document.getElementById('stage');       // the sticky screen-sized box holding the scene
  const world = document.getElementById('world');       // room + booth layer (not used directly below; its zoom comes from a CSS variable set on stage)
  const doorway = document.getElementById('doorway');   // the booth's doorway: we measure its position and size
  const doorDress = document.getElementById('doorDress'); // curtain + rail box; we move it to sit exactly over the doorway
  const interior = document.getElementById('interior'); // the inside-the-booth layer that we clip to the doorway's shape
  const scene = document.getElementById('scene');       // the contents of the interior, which we move and scale
  const flash = document.getElementById('flash');       // white full-screen layer for the camera flash
  const nav = document.getElementById('siteNav');       // the top navigation bar

  // A live "does the visitor want reduced motion?" check, from their device settings.
  // reducedMotion.matches is true if they do.
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // Put the current year into the footer's <span id="year"> (e.g. "2026")
  document.getElementById('year').textContent = new Date().getFullYear();

  // ---------------------------------------------------------------
  // 2. Small maths helpers
  // ---------------------------------------------------------------

  // clamp(v): keep a number between 0 and 1. Anything below 0 becomes 0, above 1 becomes 1.
  const clamp = (v) => Math.min(1, Math.max(0, v));

  // easeInOut(t): takes a 0–1 value and returns a 0–1 value that starts slow,
  // speeds up in the middle, and slows down at the end ("ease-in-out cubic").
  // Makes movement feel natural instead of robotic.
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  // easeOut(t): starts fast and slows down at the end ("ease-out cubic").
  // Used for the photostrip, so it shoots out of the slot and settles.
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);

  // ---------------------------------------------------------------
  // 3. Measurements, worked out once (and again whenever the window is resized)
  // ---------------------------------------------------------------

  // The doorway's position and size with NO zoom applied, in pixels relative to the stage.
  // cx, cy = the doorway's centre point; w, h = its width and height.
  let door = { cx: 0, cy: 0, w: 1, h: 1 };
  let W = 1, H = 1;   // the stage's (i.e. the screen's) width and height in pixels
  let maxZoom = 1;    // how much to scale the world so the doorway completely covers the screen
  let sceneStart = 1; // how small the interior scene starts, so that it fits inside the un-zoomed doorway

  // measure(): reads where the doorway is and works out the numbers above.
  function measure() {
    // Remove the zoom first, so we measure the doorway at its normal size and position.
    // (stage.style.setProperty('--world-t', ...) sets the CSS variable used by .world and .overlay)
    stage.style.setProperty('--world-t', 'none');

    // getBoundingClientRect() returns an element's current position and size on screen
    // (left, top, width, height in pixels).
    const s = stage.getBoundingClientRect();     // the stage
    const d = doorway.getBoundingClientRect();   // the doorway

    W = s.width;     // screen width
    H = s.height;    // screen height

    // Doorway centre and size, measured from the stage's top-left corner
    door = {
      cx: d.left - s.left + d.width / 2,   // centre x = doorway's left edge (relative to stage) + half its width
      cy: d.top - s.top + d.height / 2,    // centre y = doorway's top edge (relative to stage) + half its height
      w: d.width,                          // width
      h: d.height,                         // height
    };

    // How much to scale up so the doorway covers the whole screen.
    // W / door.w = how many times wider the screen is than the doorway; same for height.
    // We take whichever is bigger (so it covers both directions), plus 4% extra so no edge shows.
    maxZoom = Math.max(W / door.w, H / door.h) * 1.04;

    // How small the interior scene should start: the scale at which the full-screen
    // scene just covers the doorway (e.g. if the doorway is 30% of the screen's height, 0.3).
    sceneStart = Math.max(door.w / W, door.h / H);

    // Tell CSS the point to zoom around: the doorway's centre.
    // .world and .overlay use these as their transform-origin.
    stage.style.setProperty('--ox', door.cx + 'px');
    stage.style.setProperty('--oy', door.cy + 'px');

    // Place the curtain box exactly over the doorway (same left, top, width, height)
    Object.assign(doorDress.style, {
      left: d.left - s.left + 'px',
      top: d.top - s.top + 'px',
      width: d.width + 'px',
      height: d.height + 'px',
    });

    // Redraw straight away with the new measurements
    update();
  }

  // ---------------------------------------------------------------
  // 4. The per-frame update: turns scroll position into the animation
  // ---------------------------------------------------------------

  let flashed = false;   // has the camera flash already fired? (so it only fires once per visit inside)
  let ticking = false;   // is an update already scheduled? (so we never queue more than one per frame)

  function update() {
    ticking = false;     // this scheduled update is now running, so another may be scheduled

    // p = overall progress through the hero, from 0 (top) to 1 (end).
    // If the visitor prefers reduced motion, skip straight to the end (p = 1): they start inside the booth.
    let p = 1;
    if (!reducedMotion.matches) {
      const r = hero.getBoundingClientRect();   // where the hero section is right now
      const scrollable = r.height - H;          // how far you can scroll while the stage is stuck: hero height minus one screen
      // r.top is 0 at the start and goes negative as you scroll down,
      // so -r.top is "how far we've scrolled into the hero". Divide by the total to get 0–1.
      p = scrollable > 0 ? clamp(-r.top / scrollable) : 1;
    }

    // Split overall progress into the three stages. Each line maps a slice of p onto 0–1:
    const open = easeInOut(clamp(p / 0.32));            // curtain: opens during the first 32% of the scroll
    const zoom = easeInOut(clamp((p - 0.36) / 0.4));    // zoom: from 36% to 76% of the scroll
    const strip = easeOut(clamp((p - 0.82) / 0.14));    // photostrip: from 82% to 96% of the scroll

    // --- Zoom the world toward the doorway ---
    // s = scale. Math.pow(maxZoom, zoom) goes from 1 (zoom 0) to maxZoom (zoom 1).
    // Growing exponentially rather than in a straight line feels like steady forward motion.
    const s = Math.pow(maxZoom, zoom);
    // tx, ty = how far to slide the world so the doorway's centre moves to the screen's centre.
    // At zoom 0 there's no slide; at zoom 1 the doorway is dead centre.
    const tx = (W / 2 - door.cx) * zoom;
    const ty = (H / 2 - door.cy) * zoom;
    // Hand the combined transform to CSS (.world and .overlay both use --world-t)
    stage.style.setProperty('--world-t', `translate(${tx}px, ${ty}px) scale(${s})`);

    // --- Work out where the doorway is on screen right now (after the zoom) ---
    const cx = door.cx + tx;        // doorway centre x after sliding
    const cy = door.cy + ty;        // doorway centre y after sliding
    const hw = (door.w * s) / 2;    // half the doorway's zoomed width
    const hh = (door.h * s) / 2;    // half the doorway's zoomed height
    // Distance from each screen edge to the doorway's edge.
    // Math.max(0, ...) stops these going negative once the doorway is bigger than the screen.
    const top = Math.max(0, cy - hh);
    const left = Math.max(0, cx - hw);
    const right = Math.max(0, W - (cx + hw));
    const bottom = Math.max(0, H - (cy + hh));
    // Cut the interior layer down to exactly that rectangle.
    // clip-path: inset(top right bottom left) hides everything outside it.
    interior.style.clipPath = `inset(${top}px ${right}px ${bottom}px ${left}px)`;

    // --- Move and scale the interior scene ---
    // si = interior scale: from sceneStart (small, fitting the doorway) at zoom 0, up to 1 (full size) at zoom 1.
    // It grows at a different rate from the doorway, which makes the inside feel deeper than the outside.
    const si = Math.pow(sceneStart, 1 - zoom);
    // Keep the scene centred on the doorway's centre (cx, cy), and apply the scale
    scene.style.transform = `translate(${cx - W / 2}px, ${cy - H / 2}px) scale(${si})`;

    // --- Hand the three progress values to CSS ---
    // toFixed(4) rounds to 4 decimal places (plenty for smooth motion, and keeps the values short)
    hero.style.setProperty('--open', open.toFixed(4));
    hero.style.setProperty('--zoom', zoom.toFixed(4));
    hero.style.setProperty('--strip', strip.toFixed(4));
    // Add class "at-rest" only while the curtain is fully closed (CSS uses it to make the curtain sway).
    // classList.toggle(name, condition) adds the class if the condition is true, removes it if false.
    hero.classList.toggle('at-rest', open === 0);

    // --- Camera flash once you're fully inside ---
    if (zoom >= 1 && !flashed && !reducedMotion.matches) {
      flashed = true;                     // remember it fired, so it doesn't repeat while you stay here
      flash.classList.remove('fire');     // remove the class in case it's left over from last time
      void flash.offsetWidth;             // reading offsetWidth forces the browser to notice the removal; without this, re-adding the class wouldn't restart the animation
      flash.classList.add('fire');        // adding .fire plays the CSS flash animation
    } else if (zoom < 0.5) {
      flashed = false;                    // if you scroll back out at least halfway, let it fire again next time you come in
    }

    // --- Navigation bar ---
    const pastHero = window.scrollY > hero.offsetHeight - H;   // true once you've scrolled beyond the whole hero
    nav.classList.toggle('visible', p > 0.97 || pastHero);     // show the nav at the very end of the animation, or past the hero
    nav.classList.toggle('solid', window.scrollY > hero.offsetHeight - 80);   // give it a dark background once the hero has almost scrolled off the top
  }

  // ---------------------------------------------------------------
  // 5. Run update() efficiently while scrolling
  // ---------------------------------------------------------------

  // Scroll events can fire many times per screen refresh. Instead of updating on
  // every one, we ask the browser to run update() once, just before it next draws
  // the screen (requestAnimationFrame). "ticking" stops us asking twice.
  function requestUpdate() {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  }

  // ---------------------------------------------------------------
  // 6. Hook everything up
  // ---------------------------------------------------------------
  window.addEventListener('scroll', requestUpdate, { passive: true });  // on scroll, schedule an update. passive:true promises we won't block scrolling, so it stays smooth
  window.addEventListener('resize', measure);                           // window size changed (or phone rotated): the doorway moved, so re-measure
  reducedMotion.addEventListener('change', measure);                    // visitor changed their reduce-motion setting while on the page: re-measure and redraw
  if (document.fonts) document.fonts.ready.then(measure);               // once the web fonts finish loading, re-measure (text changing size can shift the layout)
  measure();                                                            // and do the first measure + draw right now
})();
