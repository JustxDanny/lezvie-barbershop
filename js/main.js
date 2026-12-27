/* ============================================================
   ЛЕЗВИЕ 2.0 — Design C "ДВИЖЕНИЕ"
   main.js — Nav, scroll animations, parallax, lazy maps, hero
   ============================================================ */

(function () {
  'use strict';

  /* All new hidden states are scoped under html.js — no-JS never hides content.
     If the failsafe in preloader.js already released the page (this file came
     too late), what the visitor is reading must not be hidden again. */
  var RELEASED = !!window.__lezvieReleased;
  if (!RELEASED) document.documentElement.classList.add('js');

  /* No @property (Safari <16.4) — border beam degrades to a static gold border */
  if (!('CSSPropertyRule' in window)) {
    document.documentElement.classList.add('no-at-property');
  }

  /* ---------- Global gates ---------- */
  var RM   = window.matchMedia('(prefers-reduced-motion: reduce)');
  var FINE = window.matchMedia('(hover: hover) and (pointer: fine)');

  /* must stay in sync with :root easings */
  var EASE_OUT = 'cubic-bezier(0.16,1,0.3,1)';
  var EASE_IN  = 'cubic-bezier(0.7,0,0.84,0)';

  /* ---------- DOM Cache ---------- */
  const nav         = document.getElementById('nav');
  const navBurger   = document.getElementById('navBurger');
  const navMenu     = document.getElementById('navMenu');
  const heroEl      = document.getElementById('hero');
  const heroTagline = document.getElementById('heroTagline');

  /* ---------- Shared animation observer (exposed globally for gallery.js) ---------- */
  function makeRevealObserver(threshold, rootMargin) {
    return new IntersectionObserver(function (entries, obs) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          var el = entry.target;
          el.classList.add('visible');
          obs.unobserve(el);
          /* Drop the inline reveal stagger once the reveal has played, so later
             hover/press transitions on the same element aren't lagged by it
             (--reveal-delay stays — descendants read it for choreography) */
          var delay = parseFloat(el.style.transitionDelay) || 0;
          if (delay) {
            setTimeout(function () { el.style.transitionDelay = ''; }, (delay + 1.4) * 1000);
          }
        }
      });
    }, {
      threshold: threshold || 0.12,
      rootMargin: rootMargin || '0px 0px -60px 0px'
    });
  }

  /* data-delay → inline transition-delay + --reveal-delay (descendant choreography) */
  function applyRevealDelay(el) {
    var delay = el.getAttribute('data-delay');
    if (delay) {
      /* curtain + rise reveal via keyframes and --reveal-delay only — an inline
         transition-delay would lag their hover transitions afterwards */
      var type = el.getAttribute('data-animate');
      if (type !== 'curtain' && type !== 'rise') {
        el.style.transitionDelay = delay + 's';
      }
      el.style.setProperty('--reveal-delay', delay + 's');
    }
  }

  /* No reveal possible: show the content without the animation */
  function showNow(nodes) {
    Array.prototype.forEach.call(nodes, function (el) { el.classList.add('visible'); });
  }

  /* Observe nodes, grouped by data-io threshold override (shared observer per threshold) */
  function observeReveals(nodes) {
    if (!nodes || !nodes.length) return;
    if (!('IntersectionObserver' in window)) { showNow(nodes); return; }
    var groups = {};
    Array.prototype.forEach.call(nodes, function (el) {
      applyRevealDelay(el);
      var t = parseFloat(el.getAttribute('data-io')) || 0.12;
      /* The page ends with the footer: its last lines can never climb past the
         default 60px bottom inset, so they would stay hidden for good */
      var margin = el.closest('.footer') ? '0px' : undefined;
      var key = t + '|' + margin;
      if (!groups[key]) groups[key] = makeRevealObserver(t, margin);
      groups[key].observe(el);
    });
  }

  /* Expose a helper for late-added nodes (gallery items) */
  window.__lezvieReveal = function (nodes) {
    observeReveals(nodes);
  };

  /* ==========================================================
     1. TEXT SPLITTERS — generic word/char splitter + hero tagline
     ========================================================== */
  /* Wraps words/chars in .word/.char spans with inline --i index; returns the spans */
  function splitElement(el, mode) {
    var text  = el.textContent.trim();
    var spans = [];
    /* Screen readers get the intact text; the split spans are decoration —
       inline-block spans would otherwise be announced letter-by-letter */
    el.setAttribute('aria-label', text);
    el.textContent = '';

    if (mode === 'chars') {
      text.split('').forEach(function (ch) {
        if (/\s/.test(ch)) {
          el.appendChild(document.createTextNode(ch));
          return;
        }
        var span = document.createElement('span');
        span.className = 'char';
        span.textContent = ch;
        span.style.setProperty('--i', String(spans.length));
        el.appendChild(span);
        spans.push(span);
      });
    } else {
      var words = text.split(/\s+/).filter(Boolean);
      words.forEach(function (word, i) {
        var span = document.createElement('span');
        span.className = 'word';
        span.textContent = word;
        span.style.setProperty('--i', String(i));
        el.appendChild(span);
        if (i < words.length - 1) {
          el.appendChild(document.createTextNode(' '));
        }
        spans.push(span);
      });
    }
    spans.forEach(function (span) { span.setAttribute('aria-hidden', 'true'); });
    return spans;
  }

  /* Scroll-triggered splits: [data-split="words|chars"] — .split unlocks the parent */
  function initSplitReveal() {
    if (RM.matches || RELEASED) return; // blocks reveal whole — CSS kill-switch keeps them visible
    document.querySelectorAll('[data-split]').forEach(function (el) {
      if (el.classList.contains('split')) return;
      splitElement(el, el.getAttribute('data-split'));
      el.classList.add('split');
    });
  }

  /* Hero tagline keeps its keyframe animation path (wordReveal stagger) */
  function initHeroTagline() {
    if (!heroTagline) return;
    if (RM.matches || RELEASED) return; // reveals as a whole block

    var spans = splitElement(heroTagline, 'words');
    spans.forEach(function (span, i) {
      span.style.animationDelay = (0.35 + i * 0.11) + 's';
    });
    if (spans.length) {
      var brand = spans[spans.length - 1];
      brand.classList.add('word--brand');
      /* second delay drives the brandSheen animation — first sweep at 1.6s */
      brand.style.animationDelay = brand.style.animationDelay + ', 1.6s';
    }
  }

  /* ==========================================================
     2. STICKY NAV — rAF-throttled
     ========================================================== */
  function initNav() {
    if (!nav || !heroEl) return;

    var heroContent = document.querySelector('.hero__content');
    var navProgress = document.querySelector('.nav__progress');
    var hasScrollTimeline = typeof CSS !== 'undefined' && CSS.supports &&
                            CSS.supports('animation-timeline: scroll()');

    var ticking = false;
    var threshold = heroEl.offsetHeight * 0.5;
    var heroH = heroEl.offsetHeight;
    var driftPhase = '';

    function update() {
      var y = window.scrollY;
      nav.classList.toggle('nav--solid', y > threshold);

      /* Scroll progress fallback — CSS scroll-timeline owns it when supported;
         under RM the animation is disabled and JS writes with no smoothing */
      if (navProgress && (!hasScrollTimeline || RM.matches)) {
        var docH = document.documentElement.scrollHeight - window.innerHeight;
        navProgress.style.transform =
          'scaleX(' + (docH > 0 ? Math.min(y / docH, 1) : 0) + ')';
      }

      /* Hero exit drift — content lags the scroll and dissolves (skipped under RM).
         kenburns owns .hero__bg's transform — never double-write it.
         Only the 0<progress<1 window needs per-frame writes; settled states
         write once (driftPhase guard) to avoid style invalidation on every
         scroll frame of the rest of the page. */
      if (heroContent) {
        var progress = Math.min(y / heroH, 1);
        var phase = RM.matches ? 'idle'
                  : progress <= 0 ? 'idle'
                  : progress >= 1 ? 'past' : 'drift';
        if (phase === 'drift') {
          heroContent.style.transform  = 'translate3d(0, ' + (y * 0.18).toFixed(1) + 'px, 0)';
          heroContent.style.opacity    = String(Math.max(1 - progress * 1.15, 0));
          heroContent.style.willChange = 'transform, opacity';
        } else if (phase !== driftPhase) {
          if (phase === 'past') {
            heroContent.style.transform = 'translate3d(0, ' + (heroH * 0.18).toFixed(1) + 'px, 0)';
            heroContent.style.opacity   = '0';
          } else {
            heroContent.style.transform = '';
            heroContent.style.opacity   = '';
          }
          heroContent.style.willChange = '';
        }
        driftPhase = phase;
      }

      ticking = false;
    }

    function onScroll() {
      if (!ticking) {
        requestAnimationFrame(update);
        ticking = true;
      }
    }

    // Recompute threshold on resize (hero height changes on rotation)
    window.addEventListener('resize', function () {
      threshold = heroEl.offsetHeight * 0.5;
      heroH = heroEl.offsetHeight;
      driftPhase = ''; // force a settled-state rewrite with the new heroH
      onScroll();
    }, { passive: true });

    // Tear down / restore the drift mid-session
    RM.addEventListener('change', function () {
      driftPhase = '';
      onScroll();
    });

    window.addEventListener('scroll', onScroll, { passive: true });
    update();
  }

  /* ==========================================================
     2b. SCROLL-SPY — nav link highlights the section in view
     ========================================================== */
  function initScrollSpy() {
    var links = {};
    document.querySelectorAll('.nav__link[href^="#"]').forEach(function (link) {
      links[link.getAttribute('href').slice(1)] = link;
    });

    var sections = [];
    Object.keys(links).forEach(function (id) {
      var section = document.getElementById(id);
      if (section) sections.push(section);
    });
    if (!sections.length) return;

    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var link = links[entry.target.id];
        if (!link) return;
        if (entry.isIntersecting) {
          Object.keys(links).forEach(function (id) {
            links[id].classList.remove('nav__link--active');
            links[id].removeAttribute('aria-current');
          });
          link.classList.add('nav__link--active');
          link.setAttribute('aria-current', 'true');
        } else {
          link.classList.remove('nav__link--active');
          link.removeAttribute('aria-current');
        }
      });
    }, { rootMargin: '-40% 0px -55% 0px', threshold: 0 });

    sections.forEach(function (section) { spy.observe(section); });
  }

  /* ==========================================================
     3. HAMBURGER MENU (Mobile)
     ========================================================== */
  function initBurger() {
    if (!navBurger || !navMenu) return;

    var backdrop   = document.getElementById('navBackdrop');
    var behind     = document.querySelectorAll('main, .footer');
    var items      = Array.prototype.slice.call(navMenu.querySelectorAll('.nav__link, .nav__cta'));
    var focusables = [navBurger].concat(items); // the burger is the close button
    var labelOpen  = navBurger.getAttribute('aria-label');
    var labelClose = navBurger.getAttribute('data-label-close') || labelOpen;

    function isOpen() { return navMenu.classList.contains('open'); }

    function setMenu(open) {
      navMenu.classList.toggle('open', open);
      navBurger.classList.toggle('active', open);
      navBurger.setAttribute('aria-expanded', String(open));
      navBurger.setAttribute('aria-label', open ? labelClose : labelOpen);
      document.body.classList.toggle('menu-open', open); /* shows the backdrop, hides the sticky CTA bar */
      document.body.style.overflow = open ? 'hidden' : '';
      Array.prototype.forEach.call(behind, function (el) {
        if (open) el.setAttribute('inert', '');
        else el.removeAttribute('inert');
      });
      // On open too: Safari does not focus a button on tap
      navBurger.focus({ preventScroll: true });
    }

    function closeMenu() { if (isOpen()) setMenu(false); }

    navBurger.addEventListener('click', function () { setMenu(!isOpen()); });
    items.forEach(function (link) { link.addEventListener('click', closeMenu); });
    if (backdrop) backdrop.addEventListener('click', closeMenu);

    // The header bar stays above the backdrop, a tap on it counts as outside too
    if (nav) nav.addEventListener('click', function (e) {
      if (!navMenu.contains(e.target) && !navBurger.contains(e.target)) closeMenu();
    });

    // From 768 up there is no burger to close it with (tablet turned sideways)
    window.addEventListener('resize', function () {
      if (window.innerWidth >= 768) closeMenu();
    }, { passive: true });

    document.addEventListener('keydown', function (e) {
      if (!isOpen()) return;
      if (e.key === 'Escape') { closeMenu(); return; }
      if (e.key !== 'Tab') return;

      // Focus goes round the burger and the menu, never to the page behind
      var idx  = focusables.indexOf(document.activeElement);
      var last = focusables.length - 1;
      e.preventDefault();
      var next = e.shiftKey ? (idx <= 0 ? last : idx - 1)
                            : (idx === last ? 0 : idx + 1);
      focusables[next].focus();
    });
  }

  /* ==========================================================
     3b. NAV CTA TOUCH SHINE — tap fires the same sweep as hover
     ========================================================== */
  function initNavCtaShine() {
    var cta = document.querySelector('.nav__cta');
    if (!cta) return;

    var clearTimer = null;

    function clearPressed() {
      cta.classList.remove('is-pressed');
      clearTimeout(clearTimer);
    }

    cta.addEventListener('touchstart', function () {
      if (FINE.matches || cta.classList.contains('is-pressed')) return;
      cta.classList.add('is-pressed');
      // Safety net in case animationend never fires
      clearTimer = setTimeout(clearPressed, 900);
    }, { passive: true });

    cta.addEventListener('animationend', clearPressed);
  }

  /* ==========================================================
     4. SCROLL REVEAL — all [data-animate] elements
     ========================================================== */
  function initScrollAnimations() {
    observeReveals(document.querySelectorAll('[data-animate]'));
  }

  /* ==========================================================
     5. PARALLAX — rAF, registration-based (window.__lezvieParallax)
     ========================================================== */
  function initParallax() {
    var els = [];
    var cache = [];
    var ticking = false;
    var resizeTimer = null;
    var enabled = window.innerWidth >= 768 && !RM.matches;

    function recache() {
      /* Prune nodes detached by gallery re-renders (admin storage updates) */
      els = els.filter(function (el) { return el.isConnected; });
      cache = [];
      els.forEach(function (el) {
        var rect = el.getBoundingClientRect();
        cache.push({
          el: el,
          top: rect.top + window.scrollY,
          height: rect.height,
          speed: parseFloat(el.getAttribute('data-parallax')) || 0
        });
      });
    }

    function update() {
      ticking = false;
      if (!enabled) return;

      var scrollY = window.scrollY;
      var viewH = window.innerHeight;

      cache.forEach(function (c) {
        if (scrollY + viewH * 2 > c.top && scrollY < c.top + c.height + viewH) {
          var offset = (scrollY - c.top + viewH) * c.speed;
          c.el.style.transform = 'translate3d(0, ' + offset.toFixed(2) + 'px, 0)';
        }
      });
    }

    function onScroll() {
      if (!ticking) {
        requestAnimationFrame(update);
        ticking = true;
      }
    }

    /* Re-evaluate the ≥768px decision + RM gate; clear stale transforms on disable */
    function setEnabled(next) {
      if (next === enabled) return;
      enabled = next;
      if (!enabled) {
        els.forEach(function (el) { el.style.transform = ''; });
      } else {
        recache();
        onScroll();
      }
    }

    function onResize() {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        setEnabled(window.innerWidth >= 768 && !RM.matches);
        recache();
        onScroll();
      }, 150);
    }

    /* Registration helper for late-rendered nodes (gallery items) */
    window.__lezvieParallax = function (nodes) {
      if (!nodes || !nodes.length) return;
      Array.prototype.forEach.call(nodes, function (el) {
        if (els.indexOf(el) === -1) els.push(el);
      });
      recache();
      onScroll();
    };

    /* Tear down / restore mid-session */
    RM.addEventListener('change', function () {
      setEnabled(window.innerWidth >= 768 && !RM.matches);
    });

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('load', recache);

    window.__lezvieParallax(document.querySelectorAll('[data-parallax]'));
  }

  /* ==========================================================
     6. YANDEX MAPS — lazy init via IntersectionObserver
     ========================================================== */
  function initMaps() {
    var mapEls = document.querySelectorAll('.locations__map');
    if (!mapEls.length) return;

    function fallback(el) {
      el.style.display        = 'flex';
      el.style.alignItems     = 'center';
      el.style.justifyContent = 'center';
      el.style.fontFamily     = 'var(--font-body)';
      el.style.color          = 'rgba(232, 228, 222, 0.72)';
      el.style.fontSize       = '0.9rem';
      el.style.padding        = '1rem';
      el.style.textAlign      = 'center';
      el.textContent          = el.getAttribute('data-address') || 'Карта';
    }

    function buildMap(el) {
      if (el.dataset.mapReady === '1') return;
      el.dataset.mapReady = '1';

      var lat     = parseFloat(el.getAttribute('data-lat'));
      var lon     = parseFloat(el.getAttribute('data-lon'));
      var address = el.getAttribute('data-address') || '';

      /* The fallback text and its inline styles must go before the map measures
         the box, or the address stays beside the map and pushes it aside */
      el.textContent = '';
      el.removeAttribute('style');

      try {
        /* The stock zoom buttons start 108 px down. A phone map is 160 px high,
           so the minus button was cut and sat on the "open in Yandex Maps" button.
           A short map gets the two small buttons at the top instead. */
        var short = el.clientHeight < 220;
        var map = new ymaps.Map(el, {
          center: [lat, lon],
          zoom: 16,
          controls: short ? [] : ['zoomControl']
        });
        if (short) {
          map.controls.add('zoomControl', {
            size: 'small',
            float: 'none',
            position: { top: 10, left: 10 }
          });
        }

        map.geoObjects.add(new ymaps.Placemark([lat, lon], {
          balloonContent: address
        }, {
          preset: 'islands#darkOrangeIcon'
        }));

        map.behaviors.disable('scrollZoom');
      } catch (err) {
        fallback(el); // no map after all: put the address back
      }
    }

    function whenReady() {
      var obs = new IntersectionObserver(function (entries, o) {
        entries.forEach(function (e) {
          if (e.isIntersecting) {
            buildMap(e.target);
            o.unobserve(e.target);
          }
        });
      }, { rootMargin: '200px 0px' });

      mapEls.forEach(function (el) { obs.observe(el); });
    }

    function loadYmapsScript() {
      if (typeof ymaps !== 'undefined') { ymaps.ready(whenReady); return; }
      if (document.getElementById('ymaps-script')) return; // already injected once

      var s = document.createElement('script');
      s.id = 'ymaps-script';
      s.src = 'https://api-maps.yandex.ru/2.1/?apikey=none&lang=ru_RU';
      s.onload = function () {
        if (typeof ymaps !== 'undefined') {
          ymaps.ready(whenReady);
        } else {
          mapEls.forEach(fallback);
        }
      };
      s.onerror = function () { mapEls.forEach(fallback); };
      document.head.appendChild(s);

      // Belt-and-braces: a stalled/blocked request never traps the fallback text
      window.setTimeout(function () {
        if (typeof ymaps === 'undefined') mapEls.forEach(fallback);
      }, 6000);
    }

    // Static fallback text shows immediately; the real map (and its 689KB
    // API) loads only once #locations is ~200px from entering the viewport.
    mapEls.forEach(fallback);

    var locationsSection = document.getElementById('locations');
    if (!locationsSection) { loadYmapsScript(); return; }

    var sectionObs = new IntersectionObserver(function (entries, o) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          o.disconnect();
          loadYmapsScript();
        }
      });
    }, { rootMargin: '200px 0px' });
    sectionObs.observe(locationsSection);
  }

  /* ==========================================================
     7. SMOOTH SCROLL
     ========================================================== */
  /* Sections skipped by content-visibility report a placeholder height, so a
     target measured through them is wrong and moves while we scroll to it.
     Rendering them all settles the layout; the first paint, which is what
     content-visibility is there for, is over by then. The containment it
     brought along stays, so the sections paint exactly as before. */
  function renderAllSections() {
    if (!('contentVisibility' in document.documentElement.style)) return;
    document.querySelectorAll('main > section:not(.hero)').forEach(function (section) {
      section.style.contain = 'content';
      section.style.contentVisibility = 'visible';
    });
  }

  function initSmoothScroll() {
    window.addEventListener('load', function () {
      if ('requestIdleCallback' in window) window.requestIdleCallback(renderAllSections, { timeout: 2000 });
      else setTimeout(renderAllSections, 500);
    });

    document.querySelectorAll('a[href^="#"]').forEach(function (link) {
      link.addEventListener('click', function (e) {
        var href = this.getAttribute('href');
        // Dead-link placeholder — prevent scroll-to-top
        if (href === '#' || href.length < 2) {
          e.preventDefault();
          return;
        }

        var target = document.querySelector(href);
        if (target) {
          e.preventDefault();
          renderAllSections(); // a click can come before the idle pass
          var offsetTop = target.getBoundingClientRect().top + window.scrollY - 72;
          window.scrollTo({ top: offsetTop, behavior: RM.matches ? 'auto' : 'smooth' });
        }
      });
    });
  }

  /* ==========================================================
     7b. BUTTONS — magnetic pull / ripple / CTA idle shimmer
     ========================================================== */
  /* Magnetic pull — [data-magnetic], .cta__button only (FINE pointers) */
  function initMagnetic() {
    var els = document.querySelectorAll('[data-magnetic]');
    if (!els.length || !FINE.matches) return; // never attach on touch

    function clamp(v, min, max) { return Math.min(Math.max(v, min), max); }

    Array.prototype.forEach.call(els, function (el) {
      var ticking = false;
      var mx = 0;
      var my = 0;
      var settleTimer = null;

      function apply() {
        ticking = false;
        el.style.setProperty('--mag-x', mx.toFixed(1) + 'px');
        el.style.setProperty('--mag-y', my.toFixed(1) + 'px');
      }

      function reset() {
        mx = 0;
        my = 0;
        el.style.setProperty('--mag-x', '0px');
        el.style.setProperty('--mag-y', '0px');
        clearTimeout(settleTimer);
        // release settles on the spring transition; drop will-change after it lands
        settleTimer = setTimeout(function () { el.style.willChange = ''; }, 550);
      }

      el.addEventListener('pointerenter', function () {
        if (RM.matches || !FINE.matches) return;
        clearTimeout(settleTimer);
        el.style.willChange = 'transform';
      });

      el.addEventListener('pointermove', function (e) {
        if (RM.matches || !FINE.matches) return;
        var rect = el.getBoundingClientRect();
        mx = clamp((e.clientX - rect.left - rect.width  / 2) * 0.25, -6, 6);
        my = clamp((e.clientY - rect.top  - rect.height / 2) * 0.25, -4, 4);
        if (!ticking) {
          requestAnimationFrame(apply);
          ticking = true;
        }
      }, { passive: true });

      el.addEventListener('pointerleave', reset);

      // Tear down mid-session
      RM.addEventListener('change', function () {
        if (RM.matches) reset();
      });
    });
  }

  /* Ripple — press feedback on the primary CTA (all clicks/taps) */
  function initRipple() {
    var button = document.querySelector('.cta__button');
    if (!button) return;

    button.addEventListener('click', function (e) {
      if (RM.matches) return;
      var rect = button.getBoundingClientRect();
      var x = e.clientX ? e.clientX - rect.left : rect.width  / 2;
      var y = e.clientY ? e.clientY - rect.top  : rect.height / 2;

      var ripple = document.createElement('span');
      ripple.className = 'ripple';
      ripple.style.left = x + 'px';
      ripple.style.top  = y + 'px';
      button.appendChild(ripple);

      ripple.addEventListener('animationend', function () {
        if (ripple.parentNode) ripple.parentNode.removeChild(ripple);
      });
    });
  }

  /* CTA idle shimmer — IO toggles .cta--inview (non-one-shot, pauses off-screen) */
  function initCtaShimmer() {
    var cta = document.querySelector('.cta');
    if (!cta) return;

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        cta.classList.toggle('cta--inview', entry.isIntersecting && !RM.matches);
      });
    }, { threshold: 0.2 });

    io.observe(cta);

    RM.addEventListener('change', function () {
      if (RM.matches) cta.classList.remove('cta--inview');
    });
  }

  /* ==========================================================
     7c. SERVICES — spotlight + border-beam battery pause
     ========================================================== */
  /* Spotlight — one delegated rAF-throttled pointermove on the grid writes
     --mx/--my (card-relative px) onto the hovered card. FINE pointers only. */
  function initSpotlight() {
    var grid = document.querySelector('.services__grid');
    if (!grid || !FINE.matches) return; // never attach on touch

    var ticking = false;
    var card = null;
    var mx = 0;
    var my = 0;

    function apply() {
      ticking = false;
      if (!card) return;
      card.style.setProperty('--mx', mx.toFixed(1) + 'px');
      card.style.setProperty('--my', my.toFixed(1) + 'px');
    }

    grid.addEventListener('pointermove', function (e) {
      if (RM.matches || !FINE.matches) return;
      var target = e.target && e.target.closest ? e.target.closest('.services__card') : null;
      if (!target) return;
      var rect = target.getBoundingClientRect();
      card = target;
      mx = e.clientX - rect.left;
      my = e.clientY - rect.top;
      if (!ticking) {
        requestAnimationFrame(apply);
        ticking = true;
      }
    }, { passive: true });
  }

  /* Border beam battery saver — IO pauses the conic rotation off-screen */
  function initBeamPause() {
    var services = document.querySelector('.services');
    if (!services) return;

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        services.classList.toggle('services--inview', entry.isIntersecting);
      });
    }, { threshold: 0 });

    io.observe(services);
  }

  /* ==========================================================
     7d. SERVICES LEDGER — accordion rows + price tickers
     ========================================================== */
  function initServiceRows() {
    document.querySelectorAll('.services__row').forEach(function (row) {
      var btn = row.querySelector('button.services__row-head');
      if (!btn) return;
      if (RELEASED) { btn.setAttribute('aria-expanded', 'true'); return; } // CSS keeps them all open
      btn.addEventListener('click', function () {
        var open = row.classList.toggle('is-open');
        btn.setAttribute('aria-expanded', String(open));
      });
    });
  }

  /* Number ticker — the price counts up when its row lands. The markup ships
     the final value, so no-JS and RM both show it untouched. */
  function initPriceTickers() {
    var prices = document.querySelectorAll('.services__price[data-ticker]');
    if (!prices.length || RELEASED) return; // already on screen, do not count again

    function run(el) {
      var target = parseInt(el.getAttribute('data-ticker'), 10);
      var prefix = el.getAttribute('data-prefix') || '';
      var suffix = el.getAttribute('data-suffix') || '';
      var start = null;
      var dur = 900;
      function frame(t) {
        if (start === null) start = t;
        var p = Math.min((t - start) / dur, 1);
        var eased = 1 - Math.pow(1 - p, 3);
        el.textContent = prefix + Math.round(target * eased) + suffix;
        if (p < 1) requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    }

    var io = new IntersectionObserver(function (entries, obs) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        obs.unobserve(entry.target);
        if (RM.matches) return; // final value already in the markup
        var row = entry.target.closest('[data-delay]');
        var delay = row ? (parseFloat(row.getAttribute('data-delay')) || 0) : 0;
        setTimeout(function () { run(entry.target); }, delay * 1000);
      });
    }, { threshold: 0.6 });

    prices.forEach(function (el) { io.observe(el); });
  }

  /* ==========================================================
     7b. GOAL TRACKING: delegated clicks -> Metrica reachGoal.
     Inert until window.LEZVIE_METRICA_ID is set (the Metrica
     snippet stays commented out in index.html until there
     is a counter id). Never throws when Metrica is absent.
     ========================================================== */
  function initGoalTracking() {
    var METRICA_ID = window.LEZVIE_METRICA_ID || null;

    function resolveGoal(a) {
      if (a.dataset && a.dataset.goal) return a.dataset.goal;
      var href = a.getAttribute('href') || '';
      if (href.indexOf('tel:') === 0) return 'tel_click';
      if (href.indexOf('t.me') !== -1) return 'tg_click';
      if (href.indexOf('wa.me') !== -1) return 'wa_click';
      if (href.indexOf('dikidi.net') !== -1) return 'booking_click';
      if (href.indexOf('2gis.ru') !== -1) return 'reviews_click';
      if (href.indexOf('yandex.ru/maps') !== -1) return 'route_click';
      return null;
    }

    // One explicit reachGoal call per goal (not a single dynamic call) so
    // each conversion event stays greppable and debuggable on its own line.
    function fireGoal(goal) {
      if (typeof ym !== 'function' || !METRICA_ID) return;
      try {
        if (goal === 'booking_click') ym(METRICA_ID, 'reachGoal', 'booking_click');
        else if (goal === 'tel_click') ym(METRICA_ID, 'reachGoal', 'tel_click');
        else if (goal === 'tg_click') ym(METRICA_ID, 'reachGoal', 'tg_click');
        else if (goal === 'wa_click') ym(METRICA_ID, 'reachGoal', 'wa_click');
        else if (goal === 'reviews_click') ym(METRICA_ID, 'reachGoal', 'reviews_click');
        else if (goal === 'route_click') ym(METRICA_ID, 'reachGoal', 'route_click');
      } catch (err) { /* a broken goal call must never break navigation */ }
    }

    document.addEventListener('click', function (e) {
      var a = e.target.closest(
        'a[data-goal], a[href^="tel:"], a[href*="t.me"], a[href*="wa.me"], ' +
        'a[href*="dikidi.net"], a[href*="2gis.ru"], a[href*="yandex.ru/maps"]'
      );
      if (!a) return;
      var goal = resolveGoal(a);
      if (!goal) return;
      fireGoal(goal);
    }, { passive: true });
  }

  /* ==========================================================
     8. BODY REVEAL
     ========================================================== */
  function revealBody() {
    // Next frame so initial transition applies cleanly
    requestAnimationFrame(function () {
      document.body.classList.add('is-ready');
    });
  }

  /* ==========================================================
     INIT
     ========================================================== */
  /* One broken step must not take the rest of the page down with it */
  function runStep(step, onFail) {
    try {
      step();
    } catch (err) {
      if (window.console && console.error) console.error('[lezvie] init step failed:', step.name, err);
      if (onFail) runStep(onFail);
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    runStep(initHeroTagline);
    runStep(initSplitReveal);
    runStep(initNav);
    runStep(initScrollSpy);
    runStep(initBurger);
    runStep(initNavCtaShine);
    runStep(initScrollAnimations, function () {
      showNow(document.querySelectorAll('[data-animate]'));
    });
    runStep(initParallax);
    runStep(initSmoothScroll);
    runStep(initMagnetic);
    runStep(initRipple);
    runStep(initCtaShimmer);
    runStep(initSpotlight);
    runStep(initBeamPause);
    runStep(initServiceRows);
    runStep(initPriceTickers);
    runStep(initMaps);
    runStep(initGoalTracking);
    runStep(revealBody);
  });

  /* Last line on purpose: tells the failsafe in preloader.js that this file
     parsed, ran to the end and will reveal the page itself */
  window.__lezvieMainReady = true;

})();
