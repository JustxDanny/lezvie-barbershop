/* ============================================================
   ЛЕЗВИЕ 2.0 — Design C "ДВИЖЕНИЕ"
   reviews.js — 2ГИС reviews carousel, shuffle-bag rotation
   ============================================================ */

(function () {
  'use strict';

  /* ---------- Global gates ---------- */
  var RM   = window.matchMedia('(prefers-reduced-motion: reduce)');
  var EASE_OUT = 'cubic-bezier(0.16,1,0.3,1)';
  var EASE_IN  = 'cubic-bezier(0.7,0,0.84,0)';

  var AUTOPLAY_MS = 6000; // keep in sync with .reviews__progress span animation-duration in CSS

  /* Real 5-star reviews pulled from the shop's 2ГИС profile (Пушкинская 270,
     4.9/5, 360+ reviews). Refresh this list every few months. */
  var REVIEWS = [
    { name: 'Илья Т.',            text: 'Лучший барбершоп в Ижевске! Хожу уже много лет. Отдельное спасибо барберу Рашаду.' },
    { name: 'Сергей Филиппов',    text: 'Уже много лет стрижемся с сыном у Рашада! Всегда идеально.' },
    { name: 'Alex Alex',          text: 'Рашад — мой мастер уже более 5 лет. Стрижёт красиво, стабильно качественно и быстро.' },
    { name: 'Константин Беков',   text: 'Посещали студию... Идеальное место... В общем, 10 из 10.' },
    { name: 'Дмитрий Горынцев',   text: 'Стригусь тут больше года — всё отлично.' },
    { name: 'Городской житель',   text: 'Был у барбера Георгия, это высший уровень — быстро, чётко и профессионально.' },
    { name: 'khinkal',            text: 'Приятный персонал, стажёр-барбер Заур постриг хорошо, результатом доволен.' },
    { name: 'Александр Ахмадеев', text: 'Барбер Рашад сделал всё по красоте.' },
    { name: 'Влад Юшков',         text: 'Рекомендую это место, несколько лет посещаю — Насибу отдельный респект.' },
    { name: 'Александр Бушмелев', text: 'Постоянно стригусь здесь, Насиб лучший, своё дело знает!' },
    { name: 'Артур Ильдарович',   text: 'Асиф — отличный барбер: высокий профессионализм, аккуратность, вежливость.' },
    { name: 'Тимур Цатиев',       text: 'Хожу сюда не в первый раз к мастеру Асифу — настоящий мастер.' },
    { name: 'Данил Димитрович',   text: 'Отлично подстригал, молодец Асиф, зайду ещё.' },
    { name: 'Кирилл Байков',      text: 'Очень приятная атмосфера, был впервые и нисколько не пожалел!' },
    { name: 'Намик Мустафаев',    text: 'Очень понравилось, как стриг топ-барбер Мустафа.' },
    { name: 'Хасрат Гадирли',     text: 'Постригаюсь только у Мустафы — делает такие вещи, что в шоке. Спасибо!' },
    { name: 'Ильнур Хайруллин',   text: 'Хожу к мастеру своего дела Рашаду — ребята знают своё дело.' }
  ];

  var HISTORY_MAX = 20; // how far back the "previous" arrow can walk

  var trackEl, progressEl, prevBtn, nextBtn;
  var cards = [];        // one per review, all stacked in the same grid cell
  var bag = [];
  var shown = [];        // review indexes in the order they were on screen
  var shownAt = -1;      // where we are in that history
  var currentIndex = -1;
  var timer = null;
  var transitioning = false; // hard lock — never start a swap while one is running

  /* Why autoplay is on hold. Kept apart, so that ending one reason (the finger
     lifts) cannot cancel another (the block is off screen). */
  var holds = { offscreen: false, hover: false, focus: false, touch: false };

  /* ---------- Shuffle-bag rotation — no repeat until every review has played,
     and never the one already on screen ---------- */
  function refillBag() {
    bag = REVIEWS.map(function (_, i) { return i; });
    for (var i = bag.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = bag[i]; bag[i] = bag[j]; bag[j] = tmp;
    }
  }

  function nextFromBag() {
    var index;
    do {
      if (!bag.length) refillBag();
      index = bag.pop();
    } while (index === currentIndex && REVIEWS.length > 1);
    return index;
  }

  /* Back walks the reviews already shown; forward replays them, then draws a new one */
  function pick(dir) {
    if (dir < 0) {
      if (shownAt > 0) shownAt--;
      else shown.unshift(nextFromBag()); // nothing earlier: a new one goes in front
    } else {
      if (shownAt === shown.length - 1) shown.push(nextFromBag());
      shownAt++;
    }
    if (shown.length > HISTORY_MAX) {
      if (dir < 0) shown.pop();
      else { shown.shift(); shownAt--; }
    }
    return shown[shownAt];
  }

  /* ---------- Render ---------- */
  function buildCard(review) {
    var card = document.createElement('div');
    card.className = 'reviews__card';

    var stars = document.createElement('div');
    stars.className = 'reviews__stars';
    stars.setAttribute('aria-label', '5 из 5 звёзд');
    stars.textContent = '★★★★★';

    var text = document.createElement('p');
    text.className = 'reviews__text';
    text.textContent = review.text;

    var meta = document.createElement('div');
    meta.className = 'reviews__meta';

    var name = document.createElement('span');
    name.className = 'reviews__name';
    name.textContent = review.name;

    var source = document.createElement('span');
    source.className = 'reviews__source';
    source.textContent = '2ГИС';

    meta.appendChild(name);
    meta.appendChild(source);
    card.appendChild(stars);
    card.appendChild(text);
    card.appendChild(meta);
    return card;
  }

  function showCard(index, dir) {
    var outgoing = cards[currentIndex];
    var incoming = cards[index];
    currentIndex = index;
    incoming.classList.add('reviews__card--current');

    if (!outgoing || outgoing === incoming || RM.matches || !('animate' in Element.prototype)) {
      if (outgoing && outgoing !== incoming) outgoing.classList.remove('reviews__card--current');
      restartProgress();
      return;
    }

    transitioning = true;

    var leave = outgoing.animate(
      [{ opacity: 1, transform: 'translateX(0)' },
       { opacity: 0, transform: 'translateX(' + (dir * -18) + 'px)' }],
      { duration: 220, easing: EASE_IN, fill: 'forwards' });
    function left() {
      outgoing.classList.remove('reviews__card--current');
      leave.cancel(); // the card is hidden now, drop the forwards fill for its next turn
    }
    leave.finished.then(left, left);

    function unlock() { transitioning = false; }
    incoming.animate(
      [{ opacity: 0, transform: 'translateX(' + (dir * 18) + 'px)' },
       { opacity: 1, transform: 'translateX(0)' }],
      { duration: 320, delay: 100, easing: EASE_OUT, fill: 'backwards' }
    ).finished.then(unlock, unlock);

    restartProgress();
  }

  /* Returns false when ignored: never overlap two swaps */
  function step(dir) {
    if (transitioning) return false;
    showCard(pick(dir), dir);
    return true;
  }

  /* ---------- Autoplay + its progress bar, always started and stopped together ---------- */
  function isHeld() {
    return holds.offscreen || holds.hover || holds.focus || holds.touch;
  }

  function progressBar() {
    return progressEl ? progressEl.firstElementChild : null;
  }

  function restartProgress() {
    var bar = progressBar();
    if (!bar || RM.matches) return;
    bar.classList.remove('reviews__progress-fill--run');
    // Force reflow so the animation restarts from 0
    void bar.offsetWidth;
    bar.classList.add('reviews__progress-fill--run');
    bar.style.animationPlayState = isHeld() ? 'paused' : 'running';
  }

  function scheduleNext() {
    clearTimeout(timer);
    if (RM.matches || isHeld()) return;
    timer = setTimeout(function () {
      step(1);
      scheduleNext();
    }, AUTOPLAY_MS);
  }

  function setHold(reason, on) {
    var before = isHeld();
    holds[reason] = on;
    var now = isHeld();
    if (now === before) return;
    if (now) {
      clearTimeout(timer);
      var bar = progressBar();
      if (bar) bar.style.animationPlayState = 'paused';
    } else {
      // A full turn again: the visitor may still be reading
      restartProgress();
      scheduleNext();
    }
  }

  /* ---------- INIT ---------- */
  function init() {
    trackEl    = document.getElementById('reviewsTrack');
    progressEl = document.getElementById('reviewsProgress');
    if (!trackEl) return;

    var stage = trackEl.closest('.reviews__stage');
    prevBtn = stage ? stage.querySelector('.reviews__arrow--prev') : null;
    nextBtn = stage ? stage.querySelector('.reviews__arrow--next') : null;

    // All of them at once: the tallest one sets the height, so nothing below moves
    cards = REVIEWS.map(function (review) {
      var card = buildCard(review);
      trackEl.appendChild(card);
      return card;
    });
    showCard(pick(1), 1);

    if (prevBtn) prevBtn.addEventListener('click', function () { if (step(-1)) scheduleNext(); });
    if (nextBtn) nextBtn.addEventListener('click', function () { if (step(1))  scheduleNext(); });

    // A finger on the card holds it. Reading is not over while it is down.
    trackEl.addEventListener('touchstart', function () { setHold('touch', true); }, { passive: true });
    ['touchend', 'touchcancel'].forEach(function (type) {
      trackEl.addEventListener(type, function (e) {
        if (!e.touches.length) setHold('touch', false);
      }, { passive: true });
    });

    var section = document.getElementById('reviews');
    if (section) {
      // Mouse only: after a tap, phones report a hover that never ends
      section.addEventListener('pointerenter', function (e) {
        if (e.pointerType === 'mouse') setHold('hover', true);
      });
      section.addEventListener('pointerleave', function () { setHold('hover', false); });
      section.addEventListener('focusin',  function () { setHold('focus', true); });
      section.addEventListener('focusout', function (e) {
        if (!section.contains(e.relatedTarget)) setHold('focus', false);
      });

      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (entries) {
          setHold('offscreen', !entries[entries.length - 1].isIntersecting);
        }).observe(section);
      }
    }

    scheduleNext();
  }

  document.addEventListener('DOMContentLoaded', init);

})();
