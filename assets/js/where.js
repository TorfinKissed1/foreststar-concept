/* Где купить: выбор города вкладкой или точкой на карте показывает его салоны. */
(function () {
  'use strict';

  const root = document.querySelector('[data-where]');
  if (!root) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const tabList = root.querySelector('[data-city-tabs]');
  const tabs = Array.from(root.querySelectorAll('[data-city-tab]'));
  const panels = Array.from(root.querySelectorAll('[data-city-panel]'));
  const dots = Array.from(root.querySelectorAll('[data-city]'));
  const KEY_STEPS = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

  // На телефоне вкладки идут строкой с прокруткой: город, выбранный точкой на карте, должен попасть в окно.
  function revealTab(tab) {
    if (tabList.scrollWidth <= tabList.clientWidth) return;
    const pad = parseFloat(window.getComputedStyle(tabList).paddingLeft) || 0;
    tabList.scrollTo({
      left: tab.offsetLeft - tabList.offsetLeft - pad,
      behavior: reduceMotion.matches ? 'auto' : 'smooth'
    });
  }

  function select(city) {
    tabs.forEach(function (tab) {
      const active = tab.getAttribute('data-city-tab') === city;
      tab.classList.toggle('city-tab--active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      if (active) revealTab(tab);
    });
    panels.forEach(function (panel) {
      panel.classList.toggle('city-panel--active', panel.getAttribute('data-city-panel') === city);
    });
    dots.forEach(function (dot) {
      const active = dot.getAttribute('data-city') === city;
      dot.classList.toggle('map__city--active', active);
      if (active) dot.setAttribute('aria-current', 'true');
      else dot.removeAttribute('aria-current');
    });
    document.dispatchEvent(new CustomEvent('city:select', { detail: city }));
  }

  function onKey(event) {
    const index = tabs.indexOf(document.activeElement);
    if (index === -1) return;
    let next = -1;
    if (event.key in KEY_STEPS) next = (index + KEY_STEPS[event.key] + tabs.length) % tabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;
    if (next === -1) return;
    event.preventDefault();
    select(tabs[next].getAttribute('data-city-tab'));
    tabs[next].focus();
  }

  function init() {
    tabList.hidden = false;
    tabList.setAttribute('role', 'tablist');
    tabs.forEach(function (tab) {
      tab.setAttribute('role', 'tab');
      tab.addEventListener('click', function () { select(tab.getAttribute('data-city-tab')); });
    });
    panels.forEach(function (panel) {
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', 'tab-' + panel.getAttribute('data-city-panel'));
    });
    // Без скрипта точка ведёт якорем к списку города; со скриптом список меняется на месте.
    dots.forEach(function (dot) {
      dot.addEventListener('click', function (event) {
        event.preventDefault();
        select(dot.getAttribute('data-city'));
      });
    });
    tabList.addEventListener('keydown', onKey);
    root.classList.add('where--ready');
    select('msk');
  }

  init();
})();
