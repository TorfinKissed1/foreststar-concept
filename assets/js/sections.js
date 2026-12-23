/* Поведение секций: появление блоков, ролики, лента декоров, таблица размеров, вопросы и ответы. */
(function () {
  'use strict';

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const canObserve = 'IntersectionObserver' in window;
  const SWITCH_MS = 200;
  const FOUND_MS = 2600;
  const DRAG_START = 5;
  const ANSWER_MS = 420;
  const FOLD_PEEK = 72;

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

  // Стрелка листает на карточки, видные целиком, и встаёт ровно по краю карточки. Ширина у карточек разная.
  function stepRibbon(ribbon, direction) {
    const shown = ribbon.cards.filter(function (card) { return !card.classList.contains('decor--hidden'); });
    if (shown.length < 2) return;
    const room = ribbon.track.clientWidth - trackPad(ribbon.track);
    const starts = shown.map(function (card) { return card.offsetLeft - shown[0].offsetLeft; });
    const here = ribbon.track.scrollLeft;
    const first = Math.max(0, starts.findIndex(function (start) { return start >= here - 2; }));
    let index;
    if (direction > 0) {
      // Первая карточка, которая не поместилась целиком.
      index = shown.findIndex(function (card, i) { return i > first && starts[i] + card.offsetWidth > here + room; });
      if (index === -1) index = shown.length - 1;
    } else {
      // Самая левая, от которой до нынешней первой всё помещается на экран.
      index = starts.findIndex(function (start, i) {
        return i === first - 1 || (i < first && starts[first - 1] + shown[first - 1].offsetWidth - start <= room);
      });
      index = Math.max(0, index);
    }
    ribbon.track.scrollTo({ left: starts[index], behavior: scrollMode() });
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
    let moved = false;
    track.addEventListener('pointerdown', function (event) {
      moved = false;
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      active = true;
      startX = event.clientX;
      startLeft = track.scrollLeft;
    });
    window.addEventListener('pointermove', function (event) {
      if (!active) return;
      const shift = event.clientX - startX;
      if (Math.abs(shift) < DRAG_START) return;
      moved = true;
      track.classList.add('ribbon__track--dragging');
      track.scrollLeft = startLeft - shift;
    });
    const stop = function () {
      active = false;
      track.classList.remove('ribbon__track--dragging');
    };
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    // Отпущенная после перетаскивания кнопка мыши не открывает фото под курсором.
    track.addEventListener('click', function (event) {
      if (!moved) return;
      moved = false;
      event.preventDefault();
      event.stopPropagation();
    }, true);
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

  // Подсказка с рукой появляется, когда таблица не влезла по ширине, и держится до первого листания.
  function showSizesHint(root, track) {
    const hint = root.querySelector('[data-sizes-hint]');
    const observer = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting || !root.classList.contains('sizes--more')) return;
      observer.disconnect();
      root.classList.add('sizes--hint');
    }, { rootMargin: '0px 0px -12% 0px', threshold: 1 });
    observer.observe(hint);
    track.addEventListener('scroll', function () {
      observer.disconnect();
      root.classList.remove('sizes--hint');
    }, { once: true, passive: true });
  }

  // Свёрнутая таблица кончается посреди первого скрытого формата. Без скрипта она открыта целиком.
  function initSizesFold(root, track) {
    const button = root.querySelector('[data-sizes-toggle]');
    const extra = Array.from(root.querySelectorAll('[data-sizes-extra]'));
    const page = document.documentElement;
    let folded = true;
    let motion = null;
    let release = 0;
    function foldedHeight() {
      return extra[0].offsetTop + FOLD_PEEK;
    }
    function apply() {
      track.style.height = folded ? foldedHeight() + 'px' : '';
      root.classList.toggle('sizes--folded', folded);
      button.textContent = folded ? 'Развернуть таблицу' : 'Свернуть таблицу';
      button.setAttribute('aria-expanded', String(!folded));
      // Ссылки под срезом не должны ловить фокус.
      extra.forEach(function (group) { group.inert = folded; });
    }
    button.addEventListener('click', function () {
      const from = track.offsetHeight;
      if (motion) motion.cancel();
      // Иначе браузер удерживает на месте кнопку под таблицей и уводит вверх сами строки.
      page.style.overflowAnchor = 'none';
      clearTimeout(release);
      release = setTimeout(function () { page.style.overflowAnchor = ''; }, ANSWER_MS + 200);
      folded = !folded;
      apply();
      if (folded && root.getBoundingClientRect().top < 0) root.scrollIntoView({ behavior: scrollMode() });
      if (reduceMotion.matches) return;
      motion = track.animate({ height: [from + 'px', track.offsetHeight + 'px'] }, { duration: ANSWER_MS, easing: 'ease-in-out' });
    });
    window.addEventListener('resize', function () { if (folded) apply(); });
    button.hidden = false;
    apply();
  }

  function initSizes() {
    const root = document.querySelector('[data-sizes]');
    if (!root) return;
    const track = root.querySelector('[data-sizes-scroll]');
    const hint = root.querySelector('[data-sizes-hint]');
    const firstRow = root.querySelector('.sizes__caption');
    function sync() {
      const hidden = track.scrollWidth - track.clientWidth;
      root.classList.toggle('sizes--more', hidden - track.scrollLeft > 2);
      // С клавиатуры на таблицу встают, только когда её есть куда листать.
      if (hidden > 2) track.tabIndex = 0;
      else track.removeAttribute('tabindex');
      hint.style.top = firstRow.offsetTop + firstRow.offsetHeight / 2 + 'px';
    }
    track.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    initSizesFold(root, track);
    sync();
    if (canObserve) showSizesHint(root, track);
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
  initSizes();
  initFaq();
})();
