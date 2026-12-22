/* Шапка, нижняя панель телефона, лист меню, просмотр ролика. */
(function () {
  'use strict';

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;

  const NAV_BY_TITLE = {
    'hero-title': '#top', 'advantages-title': '#advantages', 'company-title': '#company', 'spirit-title': '#company',
    'catalog-title': '#catalog', 'where-title': '#where', 'certificates-title': '#info', 'care-title': '#info', 'faq-title': '#info'
  };
  const SWIPE_CLOSE = 72;

  function lockScroll(locked) {
    root.style.overflow = locked ? 'hidden' : '';
  }

  function openDialog(dialog) {
    if (dialog.open) return;
    dialog.showModal();
    lockScroll(true);
  }

  // Закрытие ждёт конца анимации; таймер страхует, если событие не пришло. Уборка за окном в bindDialog.
  function closeDialog(dialog, closingClass) {
    if (!dialog.open || dialog.classList.contains(closingClass)) return;
    lockScroll(false);
    if (reduceMotion.matches) {
      dialog.close();
      return;
    }
    const finish = function (event) {
      if (event && event.target !== dialog) return;
      window.clearTimeout(timer);
      dialog.removeEventListener('animationend', finish);
      dialog.close();
    };
    const timer = window.setTimeout(finish, 420);
    dialog.classList.add(closingClass);
    dialog.addEventListener('animationend', finish);
  }

  function bindDialog(dialog, closingClass) {
    let pressed = null;
    dialog.addEventListener('cancel', function (event) {
      event.preventDefault();
      closeDialog(dialog, closingClass);
    });
    // Повторный Escape браузер исполняет сам, мимо closeDialog: следы закрытия убираются по событию.
    dialog.addEventListener('close', function () {
      dialog.classList.remove(closingClass);
      dialog.style.transform = '';
      lockScroll(false);
    });
    // Нажатие мимо окна приходит на сам dialog; координаты отсекают нажатия по его пустым полям.
    // Начатое внутри (выделение текста, перемотка) и отпущенное снаружи окно не закрывает.
    dialog.addEventListener('pointerdown', function (event) { pressed = event.target; });
    dialog.addEventListener('click', function (event) {
      if (event.target !== dialog || pressed !== dialog) return;
      const box = dialog.getBoundingClientRect();
      const inside = event.clientX >= box.left && event.clientX <= box.right &&
        event.clientY >= box.top && event.clientY <= box.bottom;
      if (!inside) closeDialog(dialog, closingClass);
    });
  }

  // Закрытое окно возвращает фокус на кнопку, которой его открыли. После перехода к разделу он нужен там.
  function closeAndGo(dialog, closingClass, hash) {
    dialog.addEventListener('close', function () {
      const target = document.querySelector(hash);
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
    }, { once: true });
    closeDialog(dialog, closingClass);
  }

  function initHeader() {
    const header = document.querySelector('[data-header]');
    const sync = function () {
      header.classList.toggle('header--solid', window.scrollY > 8);
    };
    window.addEventListener('scroll', sync, { passive: true });
    sync();
  }

  // Пока на первом экране виден крупный логотип, маленький в шапке спрятан: два одинаковых рядом не нужны.
  function initHeroLogo() {
    if (!('IntersectionObserver' in window)) return;
    const header = document.querySelector('[data-header]');
    const observer = new IntersectionObserver(function (entries) {
      header.classList.toggle('header--bare', entries[entries.length - 1].isIntersecting);
    }, { rootMargin: '-' + header.offsetHeight + 'px 0px 0px 0px' });
    observer.observe(document.querySelector('[data-hero-logo]'));
  }

  function initNavSpy() {
    if (!('IntersectionObserver' in window)) return;
    const sections = Array.from(document.querySelectorAll('main section[aria-labelledby]'));
    const visible = new Set();
    const mark = function (selector, activeClass, hash) {
      document.querySelectorAll(selector).forEach(function (link) {
        const active = link.getAttribute('href') === hash;
        link.classList.toggle(activeClass, active);
        if (active) link.setAttribute('aria-current', 'true');
        else link.removeAttribute('aria-current');
      });
    };
    // На границе в полосе наблюдения стоят две секции: активна нижняя, а при прокрутке назад снова верхняя.
    const observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
      });
      const current = sections.filter(function (section) { return visible.has(section); }).pop();
      if (!current) return;
      const hash = NAV_BY_TITLE[current.getAttribute('aria-labelledby')] || '';
      mark('.nav__link', 'nav__link--active', hash);
      mark('[data-dock-link]', 'dock__button--active', hash);
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach(function (section) { observer.observe(section); });
  }

  function initSheetSwipe(sheet) {
    const handle = sheet.querySelector('[data-sheet-handle]');
    let startY = null;
    let shift = 0;
    handle.addEventListener('pointerdown', function (event) {
      startY = event.clientY;
      shift = 0;
      sheet.style.transition = 'none';
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener('pointermove', function (event) {
      if (startY === null) return;
      shift = Math.max(0, event.clientY - startY);
      sheet.style.transform = 'translateY(' + shift + 'px)';
    });
    const release = function () {
      if (startY === null) return;
      startY = null;
      sheet.style.transition = '';
      if (shift > SWIPE_CLOSE) {
        closeDialog(sheet, 'sheet--closing');
        return;
      }
      sheet.style.transition = 'transform 0.2s ease';
      sheet.style.transform = '';
    };
    handle.addEventListener('pointerup', release);
    handle.addEventListener('pointercancel', release);
  }

  // Без скрипта «Меню» ведёт якорем к списку разделов в подвале; со скриптом открывает лист.
  function initMenu() {
    const sheet = document.querySelector('[data-menu]');
    const opener = document.querySelector('[data-menu-open]');
    if (!sheet || !opener || typeof sheet.showModal !== 'function') return;
    const panel = sheet.querySelector('[data-sheet-panel]');
    const open = function (event) {
      event.preventDefault();
      sheet.style.transition = '';
      openDialog(sheet);
      // Фокус встаёт на сам лист: иначе браузер обводит первый пункт, и он выглядит выбранным.
      panel.focus({ preventScroll: true });
    };
    bindDialog(sheet, 'sheet--closing');
    initSheetSwipe(sheet);
    opener.setAttribute('role', 'button');
    opener.setAttribute('aria-haspopup', 'dialog');
    opener.setAttribute('aria-controls', 'menu');
    opener.addEventListener('click', open);
    opener.addEventListener('keydown', function (event) {
      if (event.key === ' ') open(event);
    });
    sheet.querySelectorAll('.sheet__link').forEach(function (link) {
      link.addEventListener('click', function () {
        closeAndGo(sheet, 'sheet--closing', link.getAttribute('href'));
      });
    });
  }

  // Ролик со страницы открывается крупно, с перемоткой и с того же места, на котором его нажали.
  function initViewer() {
    const dialog = document.querySelector('[data-viewer]');
    if (!dialog || typeof dialog.showModal !== 'function') return;
    const video = dialog.querySelector('[data-viewer-video]');
    bindDialog(dialog, 'viewer--closing');
    dialog.querySelector('[data-viewer-close]').addEventListener('click', function () {
      closeDialog(dialog, 'viewer--closing');
    });
    document.addEventListener('clip:open', function (event) {
      const clip = event.detail;
      dialog.style.setProperty('--clip-ratio', clip.ratio);
      video.setAttribute('aria-label', clip.label);
      video.poster = clip.poster;
      video.src = clip.src;
      video.onloadedmetadata = function () { video.currentTime = clip.time; };
      openDialog(dialog);
      // Отказ в запуске не ошибка: у ролика есть свои кнопки, его запустят нажатием.
      video.play().catch(function () {});
    });
    dialog.addEventListener('close', function () {
      // Без источника закрытый ролик не догружается.
      video.pause();
      video.removeAttribute('src');
      video.load();
      document.dispatchEvent(new CustomEvent('clip:close'));
    });
  }

  initHeader();
  initHeroLogo();
  initNavSpy();
  initMenu();
  initViewer();
})();
