/* Шапка, нижняя панель телефона, лист меню, поиск по разделам и декорам, просмотр ролика. */
(function () {
  'use strict';

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;

  // Раздел поиска: что показать, куда вести и по каким словам находить.
  const SECTIONS = [
    { title: 'Преимущества FOREST STAR', meta: 'Конструкция, экологичность, покрытие', hash: '#advantages', words: 'стабильная геометрия безопасность формальдегид износостойкое' },
    { title: 'О компании', meta: 'Производство, цифры, миссия', hash: '#company', words: 'форестар рус vidar циндао завод дух природы' },
    { title: 'Технологии FOREST STAR', meta: 'Пиленый слой, браширование, селекции, размеры', hash: '#technology', words: 'паркет доска экстра прайм шлифовка шип-паз замок click толщина длина ширина' },
    { title: 'Каталог', meta: 'Породы, размеры, декоры', hash: '#catalog', words: 'дуб ясень орех палуба ёлка версаль форматы толщина ширина длина упаковка' },
    { title: 'Где купить', meta: '30 салонов в пяти городах', hash: '#where', words: 'салоны партнёры карта москва санкт-петербург екатеринбург ростов сочи' },
    { title: 'Объекты', meta: 'Ролики с объектов, склад, доставка', hash: '#objects', words: 'форестар рус поставщик скидки индивидуальный заказ' },
    { title: 'Отзывы', meta: 'Что говорят клиенты', hash: '#reviews', words: 'клиенты мнения' },
    { title: 'Сертификаты', meta: 'FSC, FloorScore', hash: '#certificates', words: 'environmental choice международные coc' },
    { title: 'Укладка и уход', meta: 'Укладка, уход, база знаний', hash: '#care', words: 'влажность микроклимат уборка ремонт браширование' },
    { title: 'Вопросы и ответы', meta: 'Тёплый пол, вода, кухня', hash: '#faq', words: 'хранение замена доски' },
    { title: 'Контакты', meta: 'Москва, ул. Одесская, 2', hash: '#footer', words: 'офис склад химки реквизиты огрн инн адрес telegram вконтакте форестар рус' }
  ];
  // У каждой секции есть пункт меню: при прокрутке подсветка идёт слева направо и не гаснет.
  const NAV_BY_TITLE = {
    'hero-title': '#top', 'advantages-title': '#advantages', 'company-title': '#company',
    'technology-title': '#technology', 'catalog-title': '#catalog', 'where-title': '#where',
    'objects-title': '#info', 'reviews-title': '#info', 'certificates-title': '#info', 'care-title': '#info', 'faq-title': '#info'
  };
  const START_DECORS = 8;
  const SWIPE_CLOSE = 72;
  // Курсор, срезавший угол мимо списка, успевает вернуться.
  const NAV_LEAVE_MS = 180;

  // Окна открываются и поверх друг друга: страница стоит, пока открыто хотя бы одно.
  const openDialogs = new Set();

  function lockScroll(dialog, locked) {
    if (locked) openDialogs.add(dialog);
    else openDialogs.delete(dialog);
    root.style.overflow = openDialogs.size ? 'hidden' : '';
  }

  function openDialog(dialog) {
    if (dialog.open) return;
    dialog.showModal();
    lockScroll(dialog, true);
  }

  // Закрытие ждёт конца анимации; таймер страхует, если событие не пришло. Уборка за окном в bindDialog.
  function closeDialog(dialog, closingClass) {
    if (!dialog.open || dialog.classList.contains(closingClass)) return;
    lockScroll(dialog, false);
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

  function bindDialog(dialog, closingClass, close) {
    let pressed = null;
    dialog.addEventListener('cancel', function (event) {
      event.preventDefault();
      close();
    });
    // Повторный Escape браузер исполняет сам, мимо closeDialog: следы закрытия убираются по событию.
    dialog.addEventListener('close', function () {
      dialog.classList.remove(closingClass);
      dialog.style.transform = '';
      lockScroll(dialog, false);
    });
    // Нажатие мимо окна приходит на сам dialog; координаты отсекают нажатия по его пустым полям.
    // Начатое внутри (выделение текста, перемотка) и отпущенное снаружи окно не закрывает.
    dialog.addEventListener('pointerdown', function (event) { pressed = event.target; });
    dialog.addEventListener('click', function (event) {
      if (event.target !== dialog || pressed !== dialog) return;
      const box = dialog.getBoundingClientRect();
      const inside = event.clientX >= box.left && event.clientX <= box.right &&
        event.clientY >= box.top && event.clientY <= box.bottom;
      if (!inside) close();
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
    const sync = function () { header.classList.toggle('header--solid', window.scrollY > 8); };
    window.addEventListener('scroll', sync, { passive: true });
    sync();
  }

  // Пока на первом экране виден крупный логотип, маленький в шапке спрятан: два одинаковых рядом не нужны.
  function initHeroLogo() {
    const logo = document.querySelector('[data-hero-logo]');
    if (!logo || !('IntersectionObserver' in window)) return;
    const header = document.querySelector('[data-header]');
    const observer = new IntersectionObserver(function (entries) {
      header.classList.toggle('header--bare', entries[entries.length - 1].isIntersecting);
    }, { rootMargin: '-' + header.offsetHeight + 'px 0px 0px 0px' });
    observer.observe(logo);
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

  // Без скрипта пункт остаётся якорем; со скриптом раскрывает список своих разделов.
  function initNavGroup() {
    const group = document.querySelector('[data-nav-group]');
    if (!group) return;
    const toggle = group.querySelector('[data-nav-toggle]');
    let timer = 0;
    let hovered = false;
    const isOpen = function () { return group.classList.contains('nav__group--open'); };
    const setOpen = function (open) {
      window.clearTimeout(timer);
      group.classList.toggle('nav__group--open', open);
      toggle.setAttribute('aria-expanded', String(open));
      if (!open) hovered = false;
    };
    const press = function (event) {
      event.preventDefault();
      // Список уже открыт наведением: первое нажатие его оставляет, иначе он пропал бы из-под курсора.
      setOpen(hovered || !isOpen());
      hovered = false;
    };
    toggle.setAttribute('role', 'button');
    toggle.setAttribute('aria-controls', 'nav-info');
    setOpen(false);
    toggle.addEventListener('click', press);
    toggle.addEventListener('keydown', function (event) {
      if (event.key === ' ') press(event);
    });
    group.addEventListener('pointerenter', function (event) {
      if (event.pointerType !== 'mouse') return;
      window.clearTimeout(timer);
      if (isOpen()) return;
      setOpen(true);
      hovered = true;
    });
    group.addEventListener('pointerleave', function (event) {
      if (event.pointerType === 'mouse') timer = window.setTimeout(setOpen, NAV_LEAVE_MS, false);
    });
    group.addEventListener('focusout', function (event) {
      if (event.relatedTarget && !group.contains(event.relatedTarget)) setOpen(false);
    });
    group.querySelectorAll('.nav__item').forEach(function (link) {
      link.addEventListener('click', function () { setOpen(false); });
    });
    document.addEventListener('pointerdown', function (event) {
      if (!group.contains(event.target)) setOpen(false);
    });
    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape' || !isOpen()) return;
      if (group.contains(document.activeElement)) toggle.focus();
      setOpen(false);
    });
  }

  function initSheetSwipe(sheet) {
    const handle = sheet.querySelector('[data-sheet-handle]');
    let startY = null;
    let shift = 0;
    handle.addEventListener('pointerdown', function (event) {
      if (event.target.closest('button')) return;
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

  function initSheet(sheet, opener) {
    const panel = sheet.querySelector('[data-sheet-panel]');
    const open = function (event) {
      event.preventDefault();
      sheet.style.transition = '';
      openDialog(sheet);
      // Фокус встаёт на сам лист: иначе браузер обводит первый пункт, и он выглядит выбранным.
      panel.focus({ preventScroll: true });
    };
    bindDialog(sheet, 'sheet--closing', function () { closeDialog(sheet, 'sheet--closing'); });
    initSheetSwipe(sheet);
    opener.setAttribute('role', 'button');
    opener.setAttribute('aria-haspopup', 'dialog');
    opener.setAttribute('aria-controls', sheet.id);
    opener.addEventListener('click', open);
    opener.addEventListener('keydown', function (event) {
      if (event.key === ' ') open(event);
    });
  }

  // Без скрипта «Меню» ведёт якорем к списку разделов в подвале; со скриптом открывает лист.
  // «Полезная информация» открывает поверх него второй, со своими разделами.
  function initMenu() {
    const menu = document.querySelector('[data-menu]');
    const opener = document.querySelector('[data-menu-open]');
    if (!menu || !opener || typeof menu.showModal !== 'function') return;
    const submenu = document.querySelector('[data-submenu]');
    const submenuOpener = menu.querySelector('[data-submenu-open]');
    const closeSubmenu = function () { closeDialog(submenu, 'sheet--closing'); };
    initSheet(menu, opener);
    initSheet(submenu, submenuOpener);
    submenu.querySelector('[data-submenu-back]').addEventListener('click', closeSubmenu);
    [menu, submenu].forEach(function (sheet) {
      sheet.querySelectorAll('.sheet__link').forEach(function (link) {
        if (link === submenuOpener) return;
        link.addEventListener('click', function () {
          closeSubmenu();
          closeAndGo(menu, 'sheet--closing', link.getAttribute('href'));
        });
      });
    });
  }

  function normalize(text) {
    return text.toLowerCase().replace(/ё/g, 'е').trim();
  }

  function collectDecors() {
    return Array.from(document.querySelectorAll('[data-decor]')).map(function (card) {
      return {
        title: card.querySelector('.decor__name').textContent,
        meta: card.querySelector('.decor__meta').textContent,
        hash: '#decors',
        decor: card.getAttribute('data-decor'),
        words: ''
      };
    });
  }

  // Скрытый на странице раздел не попадает и в поиск.
  function shownSections() {
    return SECTIONS.filter(function (entry) { return !document.querySelector(entry.hash).hidden; });
  }

  function matches(entry, words) {
    const haystack = normalize(entry.title + ' ' + entry.meta + ' ' + entry.words);
    return words.every(function (word) {
      return haystack.indexOf(word) !== -1;
    });
  }

  function resultItem(entry) {
    const link = document.createElement('a');
    link.className = 'search__item';
    link.href = entry.hash;
    if (entry.decor) link.setAttribute('data-decor-link', entry.decor);
    const name = document.createElement('span');
    name.className = 'search__name';
    name.textContent = entry.title;
    const meta = document.createElement('span');
    meta.className = 'search__meta';
    meta.textContent = entry.meta;
    link.append(name, meta);
    return link;
  }

  function resultGroup(title, entries) {
    const group = document.createElement('div');
    group.className = 'search__group';
    const heading = document.createElement('p');
    heading.className = 'search__heading';
    heading.textContent = title;
    group.append(heading);
    entries.forEach(function (entry) {
      group.append(resultItem(entry));
    });
    return group;
  }

  function renderResults(box, status, query, decors) {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    const sections = shownSections().filter(function (entry) { return matches(entry, words); });
    const found = decors.filter(function (entry) { return matches(entry, words); });
    const shown = words.length ? found : found.slice(0, START_DECORS);
    box.textContent = '';
    status.textContent = words.length ? 'Найдено: ' + (sections.length + shown.length) : '';
    if (sections.length) box.append(resultGroup('Разделы', sections));
    if (shown.length) box.append(resultGroup('Декоры', shown));
    if (sections.length || shown.length) return;
    const empty = document.createElement('p');
    empty.className = 'search__empty';
    empty.textContent = 'Ничего не нашлось';
    box.append(empty);
  }

  function moveFocus(box, input, step) {
    const items = Array.from(box.querySelectorAll('.search__item'));
    const next = items.indexOf(document.activeElement) + step;
    if (next < 0) {
      input.focus();
      return;
    }
    if (items[next]) items[next].focus();
  }

  // Escape закрывает поиск с первого нажатия: иначе поле типа search сперва очищает запрос, а окно остаётся.
  function handleSearchKey(event, input, box, close) {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      moveFocus(box, input, event.key === 'ArrowDown' ? 1 : -1);
      return;
    }
    if (event.key === 'Enter' && event.target === input && input.value.trim()) {
      const first = box.querySelector('.search__item');
      if (first) first.click();
    }
  }

  function initSearch() {
    const dialog = document.querySelector('[data-search]');
    if (!dialog || typeof dialog.showModal !== 'function') return;
    const input = dialog.querySelector('[data-search-input]');
    const box = dialog.querySelector('[data-search-results]');
    const status = dialog.querySelector('[data-search-status]');
    const decors = collectDecors();
    const close = function () { closeDialog(dialog, 'search--closing'); };
    bindDialog(dialog, 'search--closing', close);
    document.querySelectorAll('[data-search-open]').forEach(function (button) {
      button.hidden = false;
      button.addEventListener('click', function () {
        input.value = '';
        renderResults(box, status, '', decors);
        openDialog(dialog);
        input.focus();
      });
    });
    dialog.querySelector('[data-search-close]').addEventListener('click', close);
    input.addEventListener('input', function () { renderResults(box, status, input.value, decors); });
    dialog.addEventListener('keydown', function (event) { handleSearchKey(event, input, box, close); });
    box.addEventListener('click', function (event) {
      const link = event.target.closest('.search__item');
      if (!link) return;
      const decor = link.getAttribute('data-decor-link');
      closeAndGo(dialog, 'search--closing', link.getAttribute('href'));
      if (decor) document.dispatchEvent(new CustomEvent('decor:show', { detail: decor }));
    });
  }

  // Ролик со страницы открывается крупно, с перемоткой и с того же места, на котором его нажали.
  function initViewer() {
    const dialog = document.querySelector('[data-viewer]');
    if (!dialog || typeof dialog.showModal !== 'function') return;
    const video = dialog.querySelector('[data-viewer-video]');
    const close = function () { closeDialog(dialog, 'viewer--closing'); };
    bindDialog(dialog, 'viewer--closing', close);
    dialog.querySelector('[data-viewer-close]').addEventListener('click', close);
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

  // Окно с текстом открывает кнопка с data-window-open="id окна"; без скрипта кнопка скрыта. Фокус берёт само окно, а не первая ссылка.
  function initWindows() {
    document.querySelectorAll('[data-window-open]').forEach(function (button) {
      const dialog = document.getElementById(button.getAttribute('data-window-open'));
      const close = function () { closeDialog(dialog, 'info-window--closing'); };
      bindDialog(dialog, 'info-window--closing', close);
      dialog.querySelector('[data-window-close]').addEventListener('click', close);
      button.hidden = false;
      button.addEventListener('click', function () {
        openDialog(dialog);
        dialog.querySelector('[data-window-panel]').focus();
      });
    });
  }

  // Фото декора раскрывается на всё окно, нажатия по нему разбирает photo-zoom.js; без скрипта ссылка ведёт на сам файл.
  function initPhoto() {
    const dialog = document.querySelector('[data-photo]');
    if (!dialog || typeof dialog.showModal !== 'function') return;
    const image = new Image();
    image.className = 'photo__image';
    let card = null;
    // Положение карточки считается перед каждым движением: за время просмотра окно могли повернуть.
    const aim = function () {
      const from = card.getBoundingClientRect();
      const width = dialog.offsetWidth;
      const x = from.left + from.width / 2 - window.innerWidth / 2;
      const y = from.top + from.height / 2 - window.innerHeight / 2;
      dialog.style.setProperty('--from-x', x + 'px');
      dialog.style.setProperty('--from-y', y + 'px');
      dialog.style.setProperty('--from-scale', from.width / width);
    };
    const close = function () {
      if (dialog.open) aim();
      zoom.reset();
      closeDialog(dialog, 'photo--closing');
    };
    const zoom = window.createPhotoZoom(dialog, image);
    dialog.prepend(image);
    bindDialog(dialog, 'photo--closing', close);
    dialog.querySelector('[data-photo-close]').addEventListener('click', close);
    document.querySelectorAll('[data-photo-open]').forEach(function (link) {
      link.setAttribute('aria-haspopup', 'dialog');
      link.addEventListener('click', function (event) {
        // Открыть файл в новой вкладке по Ctrl и колесу остаётся за браузером.
        if (event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        const preview = link.querySelector('img');
        card = preview;
        image.alt = preview.alt;
        image.style.backgroundImage = 'url("' + preview.currentSrc + '")';
        image.src = link.href;
        dialog.style.setProperty('--photo-ratio', link.getAttribute('data-photo-ratio'));
        openDialog(dialog);
        zoom.opened();
        aim();
      });
    });
    dialog.addEventListener('close', function () {
      zoom.reset();
      image.removeAttribute('src');
    });
  }

  /* Заставка скрыта стилями, пока открыт адрес #top. Уйди с него ссылкой, и её анимация началась бы заново. */
  function initPreloader() {
    const curtain = document.querySelector('.preloader');
    if (window.location.hash === '#top') {
      curtain.remove();
      return;
    }
    curtain.addEventListener('animationend', function (event) {
      if (event.target === curtain) curtain.remove();
    });
    window.addEventListener('hashchange', function () { curtain.remove(); }, { once: true });
  }

  initPreloader();
  initHeader();
  initHeroLogo();
  initNavSpy();
  initNavGroup();
  initMenu();
  initSearch();
  initViewer();
  initWindows();
  initPhoto();
})();
