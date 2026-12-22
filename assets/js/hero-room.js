/* Первый экран с комнатой: лоток образцов, этикетка выбранного декора, смена пола. Сам пол рисует room-floor.js. */
(function () {
  'use strict';

  const FIRST = 'dub-panettone-125';
  const decors = window.FOREST_DECORS;
  const byKey = new Map(decors.map(function (decor) { return [decor.key, decor]; }));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = window.matchMedia('(max-width: 768px)');

  const scene = document.querySelector('[data-scene]');
  const canvas = document.querySelector('[data-floor]');
  const tray = document.querySelector('[data-tray]');
  const samples = Array.from(document.querySelectorAll('[data-color]'));
  const pick = document.querySelector('[data-pick]');
  const pickName = pick.querySelector('[data-pick-name]');
  const pickSpec = pick.querySelector('[data-pick-spec]');
  const pickWood = pick.querySelector('[data-pick-wood]');
  const pickVariants = pick.querySelector('[data-pick-variants]');
  const pickMore = pick.querySelector('[data-pick-more]');

  let current = byKey.get(FIRST);
  let shown = FIRST;
  let floor = null;
  let visible = true;
  let waiting = null;

  function stripUrl(key) {
    return 'assets/img/room/' + (narrow.matches ? 'phone-' : 'desk-') + key + '.webp';
  }

  function loadStrip(key) {
    const image = new Image();
    image.src = stripUrl(key);
    return image.decode().then(function () { return image; });
  }

  function lay(decor, origin, instant) {
    const strip = loadStrip(decor.key);
    strip.then(function (image) {
      // Пока картинка грузилась, могли выбрать другой пол или увести комнату с экрана.
      if (current !== decor) return;
      if (!visible && !instant) {
        waiting = { decor: decor, origin: origin };
        return;
      }
      floor = floor || window.createForestFloor(canvas, narrow.matches ? 'phone' : 'desk');
      if (instant || reduceMotion.matches) floor.fill(image);
      else floor.wave(image, decor, origin);
      shown = decor.key;
    }).catch(function () {
      // Картинка пола не загрузилась: этикетка возвращается к тому, что видно в комнате.
      if (current === decor) choose(shown, 0.5, true);
    });
  }

  function sampleCell(color) {
    const sample = samples.find(function (item) { return item.getAttribute('data-color') === color; });
    return sample.style.getPropertyValue('--cell');
  }

  function showVariants(box, decor, onPick) {
    const same = decors.filter(function (item) { return item.color === decor.color; });
    box.textContent = '';
    same.forEach(function (item) {
      const button = document.createElement('button');
      const active = item.key === decor.key;
      button.type = 'button';
      button.className = 'variant' + (active ? ' variant--active' : '');
      button.setAttribute('aria-pressed', String(active));
      button.textContent = item.chip;
      button.addEventListener('click', function () {
        const place = same.indexOf(item);
        onPick(item);
        // Кнопки перерисованы: клавиатура остаётся на том же месте ряда.
        if (box.children[place]) box.children[place].focus({ preventScroll: true });
      });
      box.append(button);
    });
  }

  function markSample(color) {
    samples.forEach(function (sample) {
      const active = sample.getAttribute('data-color') === color;
      sample.classList.toggle('sample--active', active);
      sample.setAttribute('aria-pressed', String(active));
    });
  }

  // На телефоне лоток листается: выбранный образец должен быть в окне и при открытии страницы.
  function revealSample(color) {
    if (tray.scrollWidth <= tray.clientWidth) return;
    const sample = samples.find(function (item) { return item.getAttribute('data-color') === color; });
    const box = sample.getBoundingClientRect();
    const frame = tray.getBoundingClientRect();
    if (box.left >= frame.left && box.right <= frame.right) return;
    tray.scrollTo({
      left: tray.scrollLeft + box.left - frame.left - (frame.width - box.width) / 2,
      behavior: reduceMotion.matches ? 'auto' : 'smooth'
    });
  }

  function choose(key, origin, instant) {
    const decor = byKey.get(key);
    if (!decor) return;
    const changed = decor !== current || instant;
    current = decor;
    waiting = null;
    pickName.textContent = decor.name;
    pickSpec.textContent = decor.spec;
    pickWood.style.setProperty('--cell', sampleCell(decor.color));
    showVariants(pickVariants, decor, function (item) { choose(item.key, origin); });
    markSample(decor.color);
    revealSample(decor.color);
    pickMore.setAttribute('data-filter-link', decor.species);
    if (changed) lay(decor, origin, instant);
  }

  // У нового цвета остаётся прежняя укладка, если она в нём есть.
  function bestVariant(color) {
    const same = decors.filter(function (decor) { return decor.color === color; });
    return same.find(function (decor) { return decor.format === current.format; }) || same[0];
  }

  function originOf(element) {
    const box = element.getBoundingClientRect();
    const frame = scene.getBoundingClientRect();
    return Math.min(1, Math.max(0, (box.left + box.width / 2 - frame.left) / frame.width));
  }

  function initTray() {
    tray.classList.add('tray__groups--live');
    document.querySelectorAll('[data-samples]').forEach(function (row) { row.hidden = false; });
    pick.hidden = false;
    samples.forEach(function (sample) {
      const color = sample.getAttribute('data-color');
      sample.title = sample.textContent;
      sample.addEventListener('click', function () {
        if (color !== current.color) choose(bestVariant(color).key, originOf(sample));
      });
      // Картинка пола едет заранее, пока мышь идёт к образцу: смена начинается сразу после нажатия.
      sample.addEventListener('pointerenter', function (event) {
        if (event.pointerType === 'mouse') new Image().src = stripUrl(bestVariant(color).key);
      });
    });
  }

  function initVisibility() {
    if (!('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(function (entries) {
      visible = entries[entries.length - 1].isIntersecting;
      if (!visible || !waiting) return;
      const next = waiting;
      waiting = null;
      lay(next.decor, next.origin, false);
    }, { threshold: 0.45 });
    observer.observe(scene);
  }

  // При переходе через ширину телефона меняется сам кадр: пол кладётся заново под его камеру.
  narrow.addEventListener('change', function () {
    floor = null;
    canvas.width = 0;
    if (current.key !== FIRST) lay(current, 0.5, true);
  });

  initTray();
  initVisibility();
  choose(FIRST, 0.5);
})();
