// =====================================================================
// Hero scroll animation: turns scroll position into two sequences
//
//   PART 1 (.reel-hero)
//     1. black curtain gathers up to the right     (--open)
//     2. sideways photo strip slides to the left    (moves #reelTrack)
//
//   PART 2 (.print-drop)
//     3. photostrip drops out of the slot           (--drop)
//     4. the info next to it fades in               (--info)
//
// The big idea: each part is a tall section with a "sticky" screen-sized
// stage inside it. While you scroll through the section, the stage stays
// put, and this script works out how far through the section you are
// (0 at the start, 1 at the end) and uses that to move things.
// =====================================================================

// Wrap everything in a function that runs immediately: "(function () { ... })();"
// This keeps all our variable names private, so they can't clash with any
// other script on the page.
(function () {

  // ---------------------------------------------------------------
  // 1. Find the elements on the page we need to work with.
  // ---------------------------------------------------------------
  const hero = document.querySelector('.reel-hero');          // part 1 section
  const track = document.getElementById('reelTrack');          // the sideways strip of photos
  const drop = document.getElementById('printDrop');           // part 2 section
  const info = document.getElementById('dropInfo');            // the text next to the dropping strip
  const nav = document.getElementById('siteNav');              // the top navigation bar

  // A live "does the visitor want reduced motion?" check, from their device settings.
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // Put the current year into the footer's <span id="year"> (e.g. "2026")
  document.getElementById('year').textContent = new Date().getFullYear();

  // ---------------------------------------------------------------
  // 2. Small maths helpers
  // ---------------------------------------------------------------

  // clamp(v): keep a number between 0 and 1
  const clamp = (v) => Math.min(1, Math.max(0, v));

  // easeInOut(t): starts slow, speeds up, slows down at the end
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  // easeOut(t): starts fast and slows down at the end (the strip shoots out and settles)
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);

  // progress(section): how far you've scrolled through a tall section, from 0 to 1.
  // r.top is 0 when the section reaches the top of the screen and goes negative as
  // you scroll on; the stage stays stuck for (section height - one screen) of scrolling.
  function progress(section) {
    const r = section.getBoundingClientRect();
    const scrollable = r.height - window.innerHeight;
    return scrollable > 0 ? clamp(-r.top / scrollable) : 1;
  }

  // ---------------------------------------------------------------
  // 3. The per-frame update
  // ---------------------------------------------------------------
  let ticking = false;   // is an update already scheduled? (so we never queue more than one per frame)

  function update() {
    ticking = false;

    // Reduced motion: CSS shows everything in its final state, so just
    // clear any movement and keep the nav visible.
    if (reducedMotion.matches) {
      track.style.transform = '';
      nav.classList.add('visible');
      nav.classList.toggle('solid', window.scrollY > 80);
      return;
    }

    // --- PART 1 ---
    const p = progress(hero);
    const open = easeInOut(clamp(p / 0.25));            // curtain: opens during the first 25% of the scroll
    const slide = clamp((p - 0.12) / 0.86);             // strip: slides from 12% to 98% (starts while the curtain is still opening)

    // How far the strip can move: its full width minus the open part of the screen
    // (the gathered curtain takes up about the right 12%), so it stops just
    // as its end reaches the curtain instead of disappearing under it.
    const distance = Math.max(0, track.scrollWidth - window.innerWidth * 0.88);
    track.style.transform = `translateX(${-slide * distance}px)`;


    hero.style.setProperty('--open', open.toFixed(4));
    // "at-rest" only while the curtain is fully closed (CSS uses it to make the curtain sway)
    hero.classList.toggle('at-rest', open === 0);

    // --- PART 2 ---
    const q = progress(drop);
    const dropT = easeOut(clamp(q / 0.6));               // strip drops during the first 60%
    const infoT = easeOut(clamp((q - 0.35) / 0.4));      // info fades in from 35% to 75%
    drop.style.setProperty('--drop', dropT.toFixed(4));
    info.style.setProperty('--info', infoT.toFixed(4));

    // --- Navigation bar ---
    nav.classList.toggle('visible', open > 0.95);                                   // show once the curtain is open
    nav.classList.toggle('solid', window.scrollY > hero.offsetHeight - 80);         // dark background once past part 1
  }

  // Scroll events can fire many times per screen refresh. Instead of updating on
  // every one, ask the browser to run update() once, just before it next draws.
  function requestUpdate() {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  }

  // ---------------------------------------------------------------
  // 4. Hook everything up
  // ---------------------------------------------------------------
  window.addEventListener('scroll', requestUpdate, { passive: true });  // on scroll, schedule an update
  window.addEventListener('resize', requestUpdate);                     // window size changed: the strip's travel distance changed
  reducedMotion.addEventListener('change', requestUpdate);              // visitor changed their reduce-motion setting
  window.addEventListener('load', requestUpdate);                       // once images/fonts load, the strip's width may have changed
  update();                                                             // first draw right now
})();
