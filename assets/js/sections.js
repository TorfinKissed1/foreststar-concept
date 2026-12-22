/* Поведение секций: появление блоков, ролики, лента декоров, слои доски, вопросы и ответы. */
(function () {
  'use strict';

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const canObserve = 'IntersectionObserver' in window;
  const SWITCH_MS = 200;
  const FOUND_MS = 2600;
  const DRAG_START = 5;
  const ANSWER_MS = 420;

  function scrollMode() {
    return reduceMotion.matches ? 'auto' : 'smooth';
  }

  // Классы скрытия ставит только скрипт: без него и при отключённой анимации блоки видны сразу.
  function initReveal() {
    if (!canObserve || reduceMotion.matches) return;
    const observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('reveal--in');
        observer.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
    document.querySelectorAll('[data-reveal]').forEach(function (block) {
      block.classList.add('reveal');
      observer.observe(block);
    });
  }

  function playVideo(video) {
    const started = video.play();
    // Автозапуск запрещён (режим экономии заряда): остаётся заставка, ролик открывают нажатием.
    if (started) started.catch(function () {});
  }

  function openButton(video) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'frame__open';
    button.setAttribute('aria-label', 'Открыть ролик: ' + video.getAttribute('aria-label'));
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('data-clip-open', '');
    button.innerHTML = '<span class="frame__badge"><svg class="frame__icon" aria-hidden="true">' +
      '<use href="#icon-expand"/></svg></span>';
    return button;
  }

  // Вместо кнопок браузера у ролика одна своя: нажатие открывает его крупно, с перемоткой.
  function initClips() {
    if (typeof HTMLDialogElement === 'undefined') return;
    const videos = Array.from(document.querySelectorAll('[data-video]'));
    let playing = [];
    videos.forEach(function (video) {
      const button = openButton(video);
      video.removeAttribute('controls');
      video.parentElement.append(button);
      button.addEventListener('click', function () {
        // Пока открыт просмотр, ролики страницы стоят; после закрытия продолжают те, что играли.
        playing = videos.filter(function (item) { return !item.paused; });
        playing.forEach(function (item) { item.pause(); });
        document.dispatchEvent(new CustomEvent('clip:open', {
          detail: {
            src: video.querySelector('source').getAttribute('src'),
            poster: video.getAttribute('poster'),
            label: video.getAttribute('aria-label'),
            ratio: video.getAttribute('width') / video.getAttribute('height'),
            time: video.currentTime
          }
        }));
      });
    });
    document.addEventListener('clip:close', function () {
      playing.forEach(playVideo);
      playing = [];
    });
  }

  // Ролики играют только на экране. При отключённой анимации остаётся заставка.
  function initVideos() {
    if (!canObserve || reduceMotion.matches) return;
    const observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) playVideo(entry.target);
        else entry.target.pause();
      });
    }, { threshold: 0.2 });
    document.querySelectorAll('[data-video], [data-hero-video]').forEach(function (video) {
      observer.observe(video);
    });
  }

  function readRibbon(root) {
    const track = root.querySelector('[data-ribbon-track]');
    return {
      track: track,
      cards: Array.from(track.children),
      chips: Array.from(root.querySelectorAll('[data-filter]')),
      prev: root.querySelector('[data-ribbon-prev]'),
      next: root.querySelector('[data-ribbon-next]'),
      filter: 'all',
      timer: 0
    };
  }

  function syncArrows(ribbon) {
    const end = ribbon.track.scrollWidth - ribbon.track.clientWidth;
    ribbon.prev.disabled = ribbon.track.scrollLeft <= 2;
    ribbon.next.disabled = ribbon.track.scrollLeft >= end - 2;
  }

  function applyFilter(ribbon, filter) {
    ribbon.filter = filter;
    ribbon.cards.forEach(function (card) {
      const tags = card.getAttribute('data-tags').split(' ');
      card.classList.toggle('decor--hidden', filter !== 'all' && tags.indexOf(filter) === -1);
    });
    ribbon.chips.forEach(function (chip) {
      const active = chip.getAttribute('data-filter') === filter;
      chip.classList.toggle('chip--active', active);
      chip.setAttribute('aria-pressed', String(active));
    });
    ribbon.track.scrollLeft = 0;
    syncArrows(ribbon);
  }

  // Смена набора идёт через короткое затухание ленты, чтобы карточки не прыгали на глазах.
  function setFilter(ribbon, filter, instant) {
    window.clearTimeout(ribbon.timer);
    ribbon.track.classList.remove('ribbon__track--switching');
    if (filter === ribbon.filter) return;
    if (instant || reduceMotion.matches) {
      applyFilter(ribbon, filter);
      return;
    }
    ribbon.track.classList.add('ribbon__track--switching');
    ribbon.timer = window.setTimeout(function () {
      applyFilter(ribbon, filter);
      ribbon.track.classList.remove('ribbon__track--switching');
    }, SWITCH_MS);
  }

  function trackPad(track) {
    return parseFloat(window.getComputedStyle(track).paddingLeft) || 0;
  }

  // Стрелка листает на число карточек, видных целиком, и встаёт ровно по краю карточки.
  function stepRibbon(ribbon, direction) {
    const shown = ribbon.cards.filter(function (card) { return !card.classList.contains('decor--hidden'); });
    if (shown.length < 2) return;
    const unit = shown[1].offsetLeft - shown[0].offsetLeft;
    const gap = unit - shown[0].offsetWidth;
    const room = ribbon.track.clientWidth - trackPad(ribbon.track) + gap;
    const perView = Math.max(1, Math.floor(room / unit));
    const index = Math.round(ribbon.track.scrollLeft / unit) + direction * perView;
    ribbon.track.scrollTo({ left: index * unit, behavior: scrollMode() });
  }

  function showDecor(ribbon, slug) {
    const card = ribbon.cards.find(function (item) { return item.getAttribute('data-decor') === slug; });
    if (!card) return;
    setFilter(ribbon, 'all', true);
    const left = card.offsetLeft - ribbon.track.offsetLeft - trackPad(ribbon.track);
    ribbon.track.scrollTo({ left: left, behavior: scrollMode() });
    card.classList.add('decor--found');
    window.setTimeout(function () { card.classList.remove('decor--found'); }, FOUND_MS);
  }

  // Перетаскивание мышью; палец листает ленту сам, поэтому касания не трогаем.
  function initDrag(track) {
    let startX = 0;
    let startLeft = 0;
    let active = false;
    track.addEventListener('pointerdown', function (event) {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      active = true;
      startX = event.clientX;
      startLeft = track.scrollLeft;
    });
    window.addEventListener('pointermove', function (event) {
      if (!active) return;
      const shift = event.clientX - startX;
      if (Math.abs(shift) < DRAG_START) return;
      track.classList.add('ribbon__track--dragging');
      track.scrollLeft = startLeft - shift;
    });
    const stop = function () {
      active = false;
      track.classList.remove('ribbon__track--dragging');
    };
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  }

  // Стрелки и перетаскивание, общие для лент декоров и отзывов.
  function wireRibbon(root) {
    const ribbon = readRibbon(root);
    const sync = function () { syncArrows(ribbon); };
    root.querySelector('[data-ribbon-arrows]').hidden = false;
    ribbon.prev.addEventListener('click', function () { stepRibbon(ribbon, -1); });
    ribbon.next.addEventListener('click', function () { stepRibbon(ribbon, 1); });
    ribbon.track.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    initDrag(ribbon.track);
    sync();
    return ribbon;
  }

  function initReviews() {
    const root = document.querySelector('[data-reviews]');
    if (root) wireRibbon(root);
  }

  function initRibbon() {
    const root = document.querySelector('[data-ribbon]');
    if (!root) return;
    const ribbon = wireRibbon(root);
    root.querySelector('[data-ribbon-filters]').hidden = false;
    ribbon.chips.forEach(function (chip) {
      chip.addEventListener('click', function () { setFilter(ribbon, chip.getAttribute('data-filter'), false); });
    });
    // Ссылки пород и форматов ведут к ленте и сразу ставят её фильтр.
    document.querySelectorAll('[data-filter-link]').forEach(function (link) {
      link.addEventListener('click', function () { setFilter(ribbon, link.getAttribute('data-filter-link'), true); });
    });
    document.addEventListener('decor:show', function (event) { showDecor(ribbon, event.detail); });
  }

  function initScheme() {
    const scheme = document.querySelector('[data-scheme]');
    if (!scheme) return;
    const buttons = Array.from(document.querySelectorAll('[data-layer]'));
    const marks = Array.from(scheme.querySelectorAll('[data-scheme-mark]'));
    const layers = Array.from(scheme.querySelectorAll('[data-scheme-layer]'));
    let pinned = '';

    function show(id) {
      scheme.classList.toggle('scheme--focus', id !== '');
      layers.forEach(function (layer) {
        layer.classList.toggle('scheme__layer--active', layer.getAttribute('data-scheme-layer') === id);
      });
      marks.forEach(function (mark) {
        mark.classList.toggle('scheme__mark--active', mark.getAttribute('data-scheme-mark') === id);
      });
      buttons.forEach(function (button) {
        button.classList.toggle('layer--active', button.getAttribute('data-layer') === id);
      });
    }

    function pin(id) {
      pinned = pinned === id ? '' : id;
      buttons.forEach(function (button) {
        button.setAttribute('aria-pressed', String(button.getAttribute('data-layer') === pinned));
      });
      show(pinned);
    }

    buttons.forEach(function (button) {
      const id = button.getAttribute('data-layer');
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', function () { pin(id); });
      // Наведение мышью показывает слой на время, нажатие закрепляет его.
      button.addEventListener('pointerenter', function (event) {
        if (event.pointerType === 'mouse') show(id);
      });
      button.addEventListener('pointerleave', function (event) {
        if (event.pointerType === 'mouse') show(pinned);
      });
    });
    marks.forEach(function (mark) {
      mark.addEventListener('click', function () { pin(mark.getAttribute('data-scheme-mark')); });
    });
  }

  // Высоту вопроса ведёт скрипт: сам details раскрывается и схлопывается рывком.
  // Повторное нажатие посреди движения разворачивает его с того же места.
  function toggleAnswer(item) {
    const opening = !item.open || item.classList.contains('faq__item--closing');
    const from = item.offsetHeight;
    if (item.faqMotion) item.faqMotion.cancel();
    item.open = true;
    item.classList.toggle('faq__item--closing', !opening);
    item.classList.add('faq__item--moving');
    const full = item.offsetHeight;
    const to = opening ? full : full - item.querySelector('.faq__answer').offsetHeight;
    const motion = item.animate({ height: [from + 'px', to + 'px'] }, { duration: ANSWER_MS, easing: 'ease-in-out' });
    item.faqMotion = motion;
    motion.onfinish = function () {
      item.faqMotion = null;
      item.open = opening;
      item.classList.remove('faq__item--closing', 'faq__item--moving');
    };
  }

  function initFaq() {
    document.querySelectorAll('[data-faq]').forEach(function (item) {
      item.querySelector('.faq__question').addEventListener('click', function (event) {
        if (reduceMotion.matches) return;
        event.preventDefault();
        toggleAnswer(item);
      });
    });
  }

  initReveal();
  initClips();
  initVideos();
  initRibbon();
  initReviews();
  initScheme();
  initFaq();
})();
