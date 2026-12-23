/* Раскрытое фото декора: нажатие приближает к месту нажатия, следующее возвращает, приближённое фото двигается.
   Окно открывает и складывает ui.js. */
(function () {
  'use strict';

  const root = document.documentElement;
  const ZOOM = 2;
  // Второе нажатие двойного не отменяет того, что сделало первое: открыло фото или приблизило его.
  const REPEAT_MS = 400;
  const DRAG_START = 6;
  const REST = { x: 0, y: 0, scale: 1 };

  function between(value, edge) {
    return Math.min(edge, Math.max(-edge, value));
  }

  window.createPhotoZoom = function (dialog, image) {
    let place = REST;
    let grab = null;
    let openedAt = 0;
    let pressedAt = 0;

    // Фото шире окна не отрывается краем от края окна, фото уже окна стоит посередине.
    function show(next) {
      place = {
        x: between(next.x, Math.max(0, (image.offsetWidth * next.scale - root.clientWidth) / 2)),
        y: between(next.y, Math.max(0, (image.offsetHeight * next.scale - root.clientHeight) / 2)),
        scale: next.scale
      };
      image.style.transform = 'translate(' + place.x + 'px, ' + place.y + 'px) scale(' + place.scale + ')';
      dialog.classList.toggle('photo--zoomed', place.scale > 1);
    }

    function release() {
      grab = null;
      image.classList.remove('photo__image--dragged');
    }

    function reset() {
      release();
      show(REST);
    }

    // Точка снимка под нажатием остаётся на месте.
    function zoomAt(event) {
      const box = dialog.getBoundingClientRect();
      show({
        x: (box.left + box.width / 2 - event.clientX) * (ZOOM - 1),
        y: (box.top + box.height / 2 - event.clientY) * (ZOOM - 1),
        scale: ZOOM
      });
    }

    function onDown(event) {
      if (!event.isPrimary || event.button !== 0) return;
      image.setPointerCapture(event.pointerId);
      grab = { id: event.pointerId, x: event.clientX, y: event.clientY, place: place, moved: false };
    }

    function onMove(event) {
      if (!grab || event.pointerId !== grab.id) return;
      const x = event.clientX - grab.x;
      const y = event.clientY - grab.y;
      if (!grab.moved && Math.hypot(x, y) < DRAG_START) return;
      grab.moved = true;
      if (place.scale === 1) return;
      image.classList.add('photo__image--dragged');
      show({ x: grab.place.x + x, y: grab.place.y + y, scale: grab.place.scale });
    }

    // Нажатие разбирается здесь, а не по click: после быстрого сдвига пальцем Chrome следующий click не присылает.
    function onUp(event) {
      if (!grab || event.pointerId !== grab.id) return;
      const pressed = !grab.moved;
      release();
      if (!pressed || event.timeStamp - openedAt < REPEAT_MS || event.timeStamp - pressedAt < REPEAT_MS) return;
      pressedAt = event.timeStamp;
      if (place.scale > 1) show(REST);
      else zoomAt(event);
    }

    // Второе нажатие по карточке могло попасть мимо фото или на крестик. У нажатия с клавиатуры detail равен нулю.
    function dropRepeat(event) {
      if (event.detail !== 0 && event.timeStamp - openedAt < REPEAT_MS) event.stopImmediatePropagation();
    }

    image.draggable = false;
    dialog.addEventListener('click', dropRepeat, true);
    image.addEventListener('pointerdown', onDown);
    image.addEventListener('pointermove', onMove);
    image.addEventListener('pointerup', onUp);
    image.addEventListener('pointercancel', release);
    window.addEventListener('resize', function () {
      if (dialog.open) show(place);
    });

    return {
      reset: reset,
      opened: function () { openedAt = window.performance.now(); }
    };
  };
})();
