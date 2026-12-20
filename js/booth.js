// =====================================================================
// Hero: the photo carousel at the top, and the scroll animation below it
//
//   PART 1 (.carousel)
//     A row of photos that glides sideways forever. CSS does the moving;
//     this script copies the photos so the loop has no gap.
//
//   PART 2 (.print-drop)
//     1. photostrip drops out of the slot           (--drop)
//     2. the info next to it fades in               (--info)
//     Part 2 is a tall section with a "sticky" screen-sized stage inside
//     it. While you scroll through the section, the stage stays put, and
//     this script works out how far through the section you are (0 at the
//     start, 1 at the end) and uses that to move things.
// =====================================================================

// Wrap everything in a function that runs immediately: "(function () { ... })();"
// This keeps all our variable names private, so they can't clash with any
// other script on the page.
(function () {

  // ---------------------------------------------------------------
  // 1. Find the elements on the page we need to work with.
  // ---------------------------------------------------------------
  const track = document.getElementById('carouselTrack');      // the row of photos
  const photos = Array.from(track.children);                   // the original photos (before any copies)
  const drop = document.getElementById('printDrop');           // part 2 section
  const info = document.getElementById('dropInfo');            // the text next to the dropping strip

  // A live "does the visitor want reduced motion?" check, from their device settings.
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // Put the current year into the footer's <span id="year"> (e.g. "2026")
  document.getElementById('year').textContent = new Date().getFullYear();

  // ---------------------------------------------------------------
  // 2. The photo carousel
  // ---------------------------------------------------------------
  const SPEED = 50;   // how fast the photos glide, in pixels per second

  // fillCarousel(): make the loop seamless. The row slides left by exactly
  // one set of photos, then jumps back to the start. For that jump to be
  // invisible, copies of the set must follow it and cover the whole screen.
  function fillCarousel() {
    // Remove copies from last time (the window may have changed size)
    track.querySelectorAll('[data-copy]').forEach((el) => el.remove());

    // Width of one set: from the first photo's left edge to where the
    // next photo after the last one would start (so the gap is included)
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    const last = photos[photos.length - 1];
    const setWidth = last.offsetLeft + last.offsetWidth + gap - photos[0].offsetLeft;

    // Add copies of the set until there's at least one set + one screen of photos
    while (track.scrollWidth < setWidth + window.innerWidth) {
      photos.forEach((photo) => {
        const copy = photo.cloneNode(true);
        copy.setAttribute('data-copy', '');
        copy.setAttribute('aria-hidden', 'true');   // screen readers only need the originals
        copy.querySelectorAll('img').forEach((img) => (img.alt = ''));
        track.appendChild(copy);
      });
    }

    // Tell the CSS how far one loop moves and how long it takes at SPEED
    track.style.setProperty('--loop', setWidth + 'px');
    track.style.setProperty('--loop-time', setWidth / SPEED + 's');
  }

  fillCarousel();
  window.addEventListener('load', fillCarousel);     // again once real photos have loaded (their sizes are known then)
  window.addEventListener('resize', fillCarousel);   // and whenever the window changes size

  // ---------------------------------------------------------------
  // 3. Small maths helpers (for part 2)
  // ---------------------------------------------------------------

  // clamp(v): keep a number between 0 and 1
  const clamp = (v) => Math.min(1, Math.max(0, v));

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
  // 4. The per-frame scroll update
  // ---------------------------------------------------------------
  let ticking = false;   // is an update already scheduled? (so we never queue more than one per frame)

  function update() {
    ticking = false;

    // Reduced motion: CSS shows part 2 in its final state, so nothing to move
    if (reducedMotion.matches) return;

    // --- PART 2 ---
    const q = progress(drop);
    const dropT = easeOut(clamp(q / 0.6));               // strip drops during the first 60%
    const infoT = easeOut(clamp((q - 0.35) / 0.4));      // info fades in from 35% to 75%
    drop.style.setProperty('--drop', dropT.toFixed(4));
    info.style.setProperty('--info', infoT.toFixed(4));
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
  // 5. Hook everything up
  // ---------------------------------------------------------------
  window.addEventListener('scroll', requestUpdate, { passive: true });  // on scroll, schedule an update
  window.addEventListener('resize', requestUpdate);                     // window size changed
  reducedMotion.addEventListener('change', requestUpdate);              // visitor changed their reduce-motion setting
  update();                                                             // first draw right now
})();
