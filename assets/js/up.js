/* «Наверх» и соцсети у правого края: на компьютере видны после первого экрана, на телефоне только при прокрутке вверх. */
(function () {
  'use strict';

  const bar = document.querySelector('[data-up]');
  const phone = window.matchMedia('(max-width: 1023px)');
  // Дрожание пальца и отскок у края страницы направление не меняют.
  const TURN = 24;
  let turned = window.scrollY;
  let rising = false;

  function sync() {
    const now = window.scrollY;
    if (Math.abs(now - turned) >= TURN) {
      rising = now < turned;
      turned = now;
    }
    const below = now > window.innerHeight * 0.8;
    bar.classList.toggle('up--hidden', !below || (phone.matches && !rising));
  }

  window.addEventListener('scroll', sync, { passive: true });
  phone.addEventListener('change', sync);
  sync();
})();
