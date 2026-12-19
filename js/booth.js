// =====================================================================
// Hero: the photo carousel at the top, and the scroll animation below it
//
//   PART 1 (.carousel)
//     A slideshow that moves to the next photo every few seconds,
//     with arrows, dots and swiping.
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
  const carousel = document.querySelector('.carousel');       // part 1 section
  const track = document.getElementById('carouselTrack');      // the row of slides
  const slides = Array.from(track.children);                   // each photo slide
  const dotsBox = document.getElementById('carouselDots');     // where the dots go
  const drop = document.getElementById('printDrop');           // part 2 section
  const info = document.getElementById('dropInfo');            // the text next to the dropping strip

  // A live "does the visitor want reduced motion?" check, from their device settings.
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // Put the current year into the footer's <span id="year"> (e.g. "2026")
  document.getElementById('year').textContent = new Date().getFullYear();

  // ---------------------------------------------------------------
  // 2. The photo carousel
  // ---------------------------------------------------------------
  const DELAY = 5000;   // how long each photo stays up, in milliseconds (5000 = 5 seconds)
  let current = 0;      // which slide is showing (0 = the first one)
  let timer = null;     // the running auto-advance timer, if any

  // Make one dot per slide, and label each slide for screen readers
  const dots = slides.map((slide, i) => {
    slide.setAttribute('role', 'group');
    slide.setAttribute('aria-roledescription', 'slide');
    slide.setAttribute('aria-label', `${i + 1} of ${slides.length}`);
    const dot = document.createElement('button');
    dot.setAttribute('aria-label', `Show photo ${i + 1}`);
    dot.addEventListener('click', () => { goTo(i); restart(); });
    dotsBox.appendChild(dot);
    return dot;
  });

  // goTo(i): show slide number i. Going past the last slide wraps back to
  // the first (and before the first wraps to the last), so it loops forever.
  function goTo(i) {
    current = (i + slides.length) % slides.length;
    track.style.transform = `translateX(${-current * 100}%)`;   // slide the row so slide "current" fills the screen
    dots.forEach((dot, n) => dot.setAttribute('aria-current', n === current ? 'true' : 'false'));
    slides.forEach((slide, n) => slide.setAttribute('aria-hidden', n === current ? 'false' : 'true'));
  }

  // Auto-advance. It doesn't run when the visitor prefers reduced motion.
  function start() {
    if (timer || reducedMotion.matches) return;
    timer = setInterval(() => goTo(current + 1), DELAY);
  }
  function stop() {
    clearInterval(timer);
    timer = null;
  }
  // After someone clicks or swipes, wait a full DELAY before moving on again
  function restart() {
    stop();
    start();
  }

  document.getElementById('carouselPrev').addEventListener('click', () => { goTo(current - 1); restart(); });
  document.getElementById('carouselNext').addEventListener('click', () => { goTo(current + 1); restart(); });

  // Pause while the browser tab is hidden, so it doesn't race ahead in the background
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  // If the visitor switches reduced motion on, stop rotating (and start again if they switch it off)
  reducedMotion.addEventListener('change', restart);

  // Swiping on phones: remember where the finger went down, and when it
  // lifts, a sideways move of more than 50px changes the photo.
  let swipeStartX = null;
  carousel.addEventListener('pointerdown', (e) => { swipeStartX = e.clientX; });
  carousel.addEventListener('pointerup', (e) => {
    if (swipeStartX === null) return;
    const moved = e.clientX - swipeStartX;
    swipeStartX = null;
    if (Math.abs(moved) > 50) {
      goTo(current + (moved < 0 ? 1 : -1));   // swipe left = next photo, swipe right = previous
      restart();
    }
  });

  goTo(0);    // show the first photo
  start();    // and start rotating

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
