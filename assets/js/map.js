/* Карта «Где купить»: перетаскивание, приближение кнопками и щипком, показ выбранного города. */
(function () {
  'use strict';

  const view = document.querySelector('[data-map-view]');
  if (!view) return;

  const map = view.querySelector('[data-map]');
  const zoom = view.querySelector('[data-map-zoom]');
  const zoomIn = zoom.querySelector('[data-zoom-in]');
  const zoomOut = zoom.querySelector('[data-zoom-out]');
  const text = document.querySelector('[data-map-text]');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const MAX_SCALE = 3;
  const ZOOM_STEP = 1.5;
  const GLIDE_MS = 420;
  const DRAG_START = 6;
  // Город ближе этого к краю окна считается спрятанным: точка с подписью уже не читается.
  const CITY_EDGE = 16;

  const pointers = new Map();
  let base = null;
  let place = { x: 0, y: 0, scale: 1 };
  let grab = null;
  let moved = false;
  let frame = 0;

  // Исходное положение карты задают стили; свободная ширина кончается там, где поверх карты стоит текст.
  function measure() {
    const width = view.clientWidth;
    const textLeft = text.getBoundingClientRect().left - view.getBoundingClientRect().left;
    base = {
      left: map.offsetLeft,
      top: map.offsetTop,
      width: map.offsetWidth,
      height: map.offsetHeight,
      viewWidth: width,
      viewHeight: view.clientHeight,
      free: textLeft > width * 0.3 ? textLeft : width
    };
    base.minScale = Math.min(1, width / base.width);
  }

  function between(value, low, high) {
    return Math.min(high, Math.max(low, value));
  }

  // Карту нельзя утащить целиком: середина свободной области всегда остаётся на ней.
  function limit(next) {
    const scale = between(next.scale, base.minScale, MAX_SCALE);
    const right = base.free / 2 - base.left;
    const bottom = base.viewHeight / 2 - base.top;
    return {
      x: between(next.x, right - base.width * scale, right),
      y: between(next.y, bottom - base.height * scale, bottom),
      scale: scale
    };
  }

  function apply(next) {
    place = limit(next);
    map.style.transform = 'translate(' + place.x + 'px, ' + place.y + 'px) scale(' + place.scale + ')';
    map.style.setProperty('--map-scale', place.scale);
    zoomIn.disabled = place.scale >= MAX_SCALE - 0.001;
    zoomOut.disabled = place.scale <= base.minScale + 0.001;
  }

  function stopGlide() {
    window.cancelAnimationFrame(frame);
  }

  function glide(next) {
    const from = place;
    const to = limit(next);
    stopGlide();
    if (reduceMotion.matches) {
      apply(to);
      return;
    }
    const start = window.performance.now();
    const tick = function (now) {
      const part = between((now - start) / GLIDE_MS, 0, 1);
      const eased = 1 - Math.pow(1 - part, 3);
      apply({
        x: from.x + (to.x - from.x) * eased,
        y: from.y + (to.y - from.y) * eased,
        scale: from.scale + (to.scale - from.scale) * eased
      });
      if (part < 1) frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
  }

  // Точка карты под (x, y) остаётся на месте, меняется только масштаб вокруг неё.
  function scaledAround(x, y, from, wanted) {
    const scale = between(wanted, base.minScale, MAX_SCALE);
    const ratio = scale / from.scale;
    return {
      x: x - base.left - (x - base.left - from.x) * ratio,
      y: y - base.top - (y - base.top - from.y) * ratio,
      scale: scale
    };
  }

  function zoomBy(factor) {
    glide(scaledAround(base.free / 2, base.viewHeight / 2, place, place.scale * factor));
  }

  // Выбранный город, который виден, карту не двигает; спрятанный плавно встаёт в середину.
  function showCity(city) {
    const dot = map.querySelector('[data-city="' + city + '"]');
    if (!dot) return;
    const x = parseFloat(dot.style.getPropertyValue('--x')) / 100 * base.width * place.scale;
    const y = parseFloat(dot.style.getPropertyValue('--y')) / 100 * base.height * place.scale;
    const left = base.left + place.x + x;
    const top = base.top + place.y + y;
    const seen = left >= CITY_EDGE && left <= base.free - CITY_EDGE &&
      top >= CITY_EDGE && top <= base.viewHeight - CITY_EDGE;
    if (seen) return;
    glide({ x: base.free / 2 - base.left - x, y: base.viewHeight / 2 - base.top - y, scale: place.scale });
  }

  // Середина пальцев и расстояние между ними; у одного пальца расстояние 0.
  function readPointers() {
    const box = view.getBoundingClientRect();
    const points = Array.from(pointers.values());
    const first = points[0];
    const last = points[points.length - 1];
    return {
      x: (first.x + last.x) / 2 - box.left,
      y: (first.y + last.y) / 2 - box.top,
      spread: Math.hypot(first.x - last.x, first.y - last.y)
    };
  }

  function startGrab() {
    const now = readPointers();
    grab = { x: now.x, y: now.y, spread: now.spread, place: place };
  }

  function onDown(event) {
    if (event.target.closest('[data-map-zoom]')) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (pointers.size === 2) return;
    if (pointers.size === 0) moved = false;
    stopGlide();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    startGrab();
  }

  function onMove(event) {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const now = readPointers();
    if (!moved) {
      if (pointers.size === 1 && Math.hypot(now.x - grab.x, now.y - grab.y) < DRAG_START) return;
      moved = true;
      // Захват только с началом сдвига: иначе нажатие на город досталось бы карте.
      view.setPointerCapture(event.pointerId);
      view.classList.add('where__map--dragging');
    }
    const wanted = grab.spread > 0 ? grab.place.scale * now.spread / grab.spread : grab.place.scale;
    const next = scaledAround(grab.x, grab.y, grab.place, wanted);
    apply({ x: next.x + now.x - grab.x, y: next.y + now.y - grab.y, scale: next.scale });
  }

  function onUp(event) {
    if (!pointers.delete(event.pointerId)) return;
    if (pointers.size > 0) {
      startGrab();
      return;
    }
    view.classList.remove('where__map--dragging');
  }

  // Колесо само по себе прокручивает страницу; с Ctrl (и щипком на тачпаде) приближает карту.
  function onWheel(event) {
    if (!event.ctrlKey) return;
    event.preventDefault();
    stopGlide();
    const box = view.getBoundingClientRect();
    const factor = Math.exp(-between(event.deltaY, -60, 60) * 0.008);
    apply(scaledAround(event.clientX - box.left, event.clientY - box.top, place, place.scale * factor));
  }

  function reset() {
    stopGlide();
    measure();
    apply({ x: 0, y: 0, scale: 1 });
  }

  function init() {
    view.classList.add('where__map--live');
    zoom.hidden = false;
    reset();
    zoomIn.addEventListener('click', function () { zoomBy(ZOOM_STEP); });
    zoomOut.addEventListener('click', function () { zoomBy(1 / ZOOM_STEP); });
    view.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    view.addEventListener('wheel', onWheel, { passive: false });
    // Точки городов это ссылки: браузер не должен тащить их мышью и нажимать после сдвига карты.
    view.addEventListener('dragstart', function (event) { event.preventDefault(); });
    // У нажатия с клавиатуры detail равен нулю, сдвиг карты его не касается.
    view.addEventListener('click', function (event) {
      if (!moved || event.detail === 0 || event.target.closest('[data-map-zoom]')) return;
      moved = false;
      event.preventDefault();
      event.stopPropagation();
    }, true);
    // Город, до которого дошли клавишей Tab, должен быть в окне карты.
    view.addEventListener('focusin', function (event) {
      const dot = event.target.closest('[data-city]');
      if (dot && dot.matches(':focus-visible')) showCity(dot.getAttribute('data-city'));
    });
    document.addEventListener('city:select', function (event) { showCity(event.detail); });
    window.addEventListener('resize', function () {
      // Адресная строка телефона меняет только высоту окна: сдвиг карты при этом не сбрасываем.
      if (view.clientWidth !== base.viewWidth || view.clientHeight !== base.viewHeight) reset();
    });
  }

  init();
})();
