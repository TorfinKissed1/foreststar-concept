(function () {
  'use strict';

  /* Плашка породы сначала поднимается доской, потом срабатывает её ссылка в каталог. */
  const LIFT_TIME = 1000;
  // К этому времени страница уже уехала к каталогу, и возврат плашки не виден.
  const LOWER_TIME = 900;
  const nav = document.querySelector('[data-quick]');
  if (!nav) return;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let lifted = null;
  let timer = 0;
  let following = false;

  function lower() {
    window.clearTimeout(timer);
    if (lifted) lifted.classList.remove('quick__link--lifted');
    lifted = null;
  }

  function follow() {
    following = true;
    lifted.click();
    following = false;
    timer = window.setTimeout(lower, LOWER_TIME);
  }

  function lift(link) {
    lower();
    lifted = link;
    link.classList.add('quick__link--lifted');
    timer = window.setTimeout(follow, LIFT_TIME);
  }

  // На погружении: обработчики самой ссылки (отбор ленты) должны сработать только после подъёма.
  nav.addEventListener('click', function (event) {
    const link = event.target.closest('.quick__link');
    const newTab = event.ctrlKey || event.metaKey || event.shiftKey;
    if (!link || following || newTab || reduceMotion.matches) return;
    event.preventDefault();
    event.stopPropagation();
    if (link !== lifted) lift(link);
  }, true);

  // Страницу листают, пока доска поднимается: переход уже не нужен.
  ['wheel', 'touchmove'].forEach(function (type) {
    window.addEventListener(type, lower, { passive: true });
  });
})();
