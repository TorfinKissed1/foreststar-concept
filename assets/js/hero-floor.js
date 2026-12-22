/* Сцена первого экрана: из леса вылетают планки и ложатся французской ёлкой, при смене породы пол волной переворачивается.
   Чистый WebGL2, шейдеры в floor-shaders.js, доски в floor-textures.js. Без WebGL2 остаётся готовая картинка пола. */
(function () {
  'use strict';

  const COLUMN = 0.74;
  const ROW = 0.3;
  const THICKNESS = 0.045;
  const EYE_HEIGHT = 1.3;
  // Фокус объектива: на узком экране шире угол, иначе в кадр входит один столбец ёлки.
  const LENS_WIDE = 1.35;
  const LENS_TALL = 0.95;
  // Насколько указатель у края экрана сдвигает взгляд и снимок леса.
  const EYE_SHIFT = 0.14;
  const PHOTO_SHIFT = 10;
  const FAR = 17;
  const SUN_DEPTH = 21;
  const DUST = 70;
  const LANDED = 100;
  // Прелоадер начинает растворяться на 1,7 секунды: первые планки летят уже под ним.
  const INTRO_AT = 1500;
  const FLIP_SPEED = 0.13;
  const FLIP_TURN = 0.85;
  // Горизонт и солнце на снимках леса, в долях кадра.
  const PHOTO_WIDE = { horizon: 0.688, sunX: 0.57, sunY: 0.38, mirror: 'forestWide' };
  const PHOTO_TALL = { horizon: 0.712, sunX: 0.49, sunY: 0.66, mirror: 'forestTall' };
  const SPECIES = ['oak', 'ash', 'walnut'];

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function buildProgram(gl, sources, attributes) {
    const program = gl.createProgram();
    [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].forEach(function (type, index) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, sources[index]);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    });
    attributes.forEach(function (name, index) { gl.bindAttribLocation(program, index, name); });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    const uniforms = {};
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i += 1) {
      const name = gl.getActiveUniform(program, i).name;
      uniforms[name] = gl.getUniformLocation(program, name);
    }
    return { program: program, uniforms: uniforms };
  }

  /* Числа разной длины в uniform-переменные: длина массива выбирает вызов. */
  function setUniforms(gl, target, values) {
    gl.useProgram(target.program);
    Object.keys(values).forEach(function (name) {
      const place = target.uniforms[name];
      if (!place) return;
      const value = [].concat(values[name]);
      gl['uniform' + value.length + 'fv'](place, value);
    });
  }

  function fillBuffer(gl, index, size, data, perInstance) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, perInstance ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, size, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(index, perInstance ? 1 : 0);
    return buffer;
  }

  /* Брусок из шести граней: вдоль, поперёк, по толщине. */
  function boxGeometry() {
    const corners = [];
    const faces = [];
    [0, 1, 2].forEach(function (axis) {
      [0, 1].forEach(function (end) {
        const face = [0, 0, 0];
        face[axis] = end * 2 - 1;
        [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]].forEach(function (pair) {
          const corner = [0, 0, 0];
          corner[axis] = end;
          corner[(axis + 1) % 3] = pair[0];
          corner[(axis + 2) % 3] = pair[1];
          corners.push.apply(corners, corner);
          faces.push.apply(faces, face);
        });
      });
    });
    return { corners: new Float32Array(corners), faces: new Float32Array(faces), count: corners.length / 3 };
  }

  /* Планки, которые попадают в кадр, от дальних к ближним: прозрачный дальний край смешивается по порядку. */
  function layPlanks(slope, nearest) {
    const planks = [];
    for (let row = Math.ceil(FAR / ROW); row * ROW > nearest - COLUMN - ROW * 2; row -= 1) {
      const z = row * ROW;
      const half = (z + COLUMN + ROW) * slope + 0.4;
      const columns = Math.ceil(half / COLUMN);
      for (let column = -columns; column < columns; column += 1) {
        planks.push({ x: column * COLUMN, z: z, lean: column % 2 === 0 ? 1 : -1, seed: Math.random() });
      }
    }
    return planks;
  }

  function loadTexture(gl, source, repeat) {
    const image = new Image();
    image.src = source;
    return image.decode().then(function () {
      const texture = gl.createTexture();
      const anisotropy = gl.getExtension('EXT_texture_filter_anisotropic');
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (anisotropy) gl.texParameterf(gl.TEXTURE_2D, anisotropy.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      return texture;
    });
  }

  function loadTextures(gl) {
    const names = Object.keys(window.FLOOR_TEXTURES);
    return Promise.all(names.map(function (name) {
      return loadTexture(gl, window.FLOOR_TEXTURES[name], false);
    })).then(function (textures) {
      const byName = {};
      names.forEach(function (name, index) { byName[name] = textures[index]; });
      return byName;
    });
  }

  /* Без видеокарты браузер рисовал бы сцену процессором и тормозил всю страницу: тогда контекста нет и остаётся картинка. */
  function createScene(canvas, photo) {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, failIfMajorPerformanceCaveat: true });
    if (!gl) return null;

    const shaders = window.FLOOR_SHADERS;
    const plankAttributes = ['aCorner', 'aFace', 'aPlank', 'aDelay'];
    const plank = buildProgram(gl, shaders.plank, plankAttributes);
    const shadow = buildProgram(gl, shaders.shadow, plankAttributes);
    const air = buildProgram(gl, shaders.air, ['aScreen']);
    const dust = buildProgram(gl, shaders.dust, ['aMote']);

    const box = boxGeometry();
    const plankShape = gl.createVertexArray();
    gl.bindVertexArray(plankShape);
    fillBuffer(gl, 0, 3, box.corners, false);
    fillBuffer(gl, 1, 3, box.faces, false);
    const placeBuffer = fillBuffer(gl, 2, 4, new Float32Array(4), true);
    const delayBuffer = fillBuffer(gl, 3, 2, new Float32Array(2), true);

    const screenShape = gl.createVertexArray();
    gl.bindVertexArray(screenShape);
    fillBuffer(gl, 0, 2, new Float32Array([-1, -1, 3, -1, -1, 3]), false);

    const dustShape = gl.createVertexArray();
    gl.bindVertexArray(dustShape);
    fillBuffer(gl, 0, 4, new Float32Array(DUST * 4).map(Math.random), false);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthFunc(gl.LEQUAL);

    const state = {
      textures: null, planks: [], view: null, quality: 1,
      wood: 'oak', next: 'oak', queued: null, wave: [0, 2],
      introFrom: null, flipFrom: null, flipFor: 0,
      pointer: { x: 0, y: 0, glow: 0, lean: 0, toX: 0, toY: 0, toGlow: 0, toLean: 0 }
    };

    function writeDelays() {
      const delays = new Float32Array(state.planks.length * 2);
      state.flipFor = 0;
      state.planks.forEach(function (item, index) {
        const wave = Math.hypot(item.x + COLUMN / 2 - state.wave[0], item.z - state.wave[1]) * FLIP_SPEED + item.seed * 0.12;
        delays[index * 2] = (FAR - item.z) * 0.075 + item.seed * 0.55;
        delays[index * 2 + 1] = wave;
        state.flipFor = Math.max(state.flipFor, wave + FLIP_TURN);
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, delayBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, delays, gl.DYNAMIC_DRAW);
    }

    function writePlanks() {
      const places = new Float32Array(state.planks.length * 4);
      state.planks.forEach(function (item, index) { places.set([item.x, item.z, item.lean, item.seed], index * 4); });
      gl.bindBuffer(gl.ARRAY_BUFFER, placeBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, places, gl.DYNAMIC_DRAW);
      writeDelays();
    }

    /* Размер холста и место снимка на нём: горизонт пола берётся со снимка, поэтому лес и пол сходятся при любом окне. */
    function measure() {
      const box = canvas.getBoundingClientRect();
      const shot = photo.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const facts = photo.naturalHeight > photo.naturalWidth ? PHOTO_TALL : PHOTO_WIDE;
      // Больше трёх миллионов точек холст не рисует: на 4K разницы не видно, а карта греется.
      const density = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3e6 / (box.width * box.height))) * state.quality;
      canvas.width = Math.round(box.width * density);
      canvas.height = Math.round(box.height * density);

      const rect = [(shot.left - box.left) / box.width, (shot.top - box.top) / box.height, shot.width / box.width, shot.height / box.height];
      const aspect = box.width / box.height;
      const horizon = 1 - 2 * (rect[1] + rect[3] * facts.horizon);
      const glow = [rect[0] + rect[2] * facts.sunX, 1 - rect[1] - rect[3] * facts.sunY];
      const focus = aspect < 1 ? LENS_TALL : LENS_WIDE;
      const lens = [focus / aspect, focus];
      state.view = {
        rect: rect, horizon: horizon, glow: glow, lens: lens, density: density, mirror: facts.mirror,
        sun: [(glow[0] * 2 - 1) / lens[0] * SUN_DEPTH * 0.5, SUN_DEPTH]
      };
      const nearest = focus * EYE_HEIGHT / (horizon + 1);
      const key = Math.round(aspect * 50) + ':' + Math.round(nearest * 20);
      if (key !== state.layout) {
        state.layout = key;
        state.planks = layPlanks(aspect / focus, nearest);
        writePlanks();
      }
    }

    /* Точка пола под указателем. Выше горизонта пола нет, пятно света гаснет. */
    function floorPoint(atX, atY) {
      const depth = state.view.lens[1] * EYE_HEIGHT / Math.max(state.view.horizon - atY, 0.12);
      return [atX * depth / state.view.lens[0], depth];
    }

    function movePointer(atX, atY) {
      const point = floorPoint(atX, atY);
      state.pointer.toX = point[0];
      state.pointer.toY = point[1];
      state.pointer.toGlow = atY < state.view.horizon - 0.06 ? 1 : 0;
      state.pointer.toLean = -atX;
    }

    function showWood(name, atX, now) {
      if (state.flipFrom !== null) {
        state.queued = { name: name, atX: atX };
        return;
      }
      if (name === state.wood) return;
      state.next = name;
      state.wave = floorPoint(atX, -1);
      writeDelays();
      state.flipFrom = now;
    }

    function finishFlip(now) {
      state.wood = state.next;
      state.flipFrom = null;
      const queued = state.queued;
      state.queued = null;
      if (queued) showWood(queued.name, queued.atX, now);
    }

    function setWood(name) {
      state.wood = name;
      state.next = name;
      state.flipFrom = null;
    }

    function drawPlanks(target) {
      gl.useProgram(target.program);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, box.count, state.planks.length);
    }

    function bindTexture(unit, texture, name) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(plank.uniforms[name], unit);
    }

    function draw(now) {
      const view = state.view;
      const pointer = state.pointer;
      const seconds = now / 1000;
      if (state.flipFrom !== null && seconds - state.flipFrom / 1000 > state.flipFor) finishFlip(now);
      pointer.x += (pointer.toX - pointer.x) * 0.07;
      pointer.y += (pointer.toY - pointer.y) * 0.07;
      pointer.glow += (pointer.toGlow - pointer.glow) * 0.05;
      if (Math.abs(pointer.toLean - pointer.lean) > 0.002) {
        pointer.lean += (pointer.toLean - pointer.lean) * 0.05;
        photo.style.setProperty('--shift', (pointer.lean * PHOTO_SHIFT).toFixed(1) + 'px');
      }

      const shared = {
        uLens: view.lens, uHorizon: view.horizon, uEye: [-pointer.lean * EYE_SHIFT, EYE_HEIGHT, 0], uSize: [COLUMN, ROW, THICKNESS],
        uIntro: state.introFrom === null ? LANDED : (now - state.introFrom) / 1000,
        uFlip: state.flipFrom === null ? -1 : (now - state.flipFrom) / 1000,
        uTime: seconds % 3600, uFar: FAR, uCanvas: [canvas.width, canvas.height], uPhoto: view.rect, uSun: view.sun,
        uGlow: view.glow, uPointer: [pointer.x, pointer.y, pointer.glow], uPixel: view.density
      };
      [plank, shadow, air, dust].forEach(function (target) { setUniforms(gl, target, shared); });

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.bindVertexArray(plankShape);
      gl.useProgram(plank.program);
      bindTexture(0, state.textures[state.wood], 'uWood');
      bindTexture(1, state.textures[state.next], 'uNextWood');
      bindTexture(2, state.textures[view.mirror], 'uForest');
      drawPlanks(plank);

      gl.depthMask(false);
      if (shared.uFlip >= 0 || shared.uIntro < 4) drawPlanks(shadow);
      gl.bindVertexArray(dustShape);
      gl.useProgram(dust.program);
      gl.drawArrays(gl.POINTS, 0, DUST);
      gl.disable(gl.DEPTH_TEST);
      gl.bindVertexArray(screenShape);
      gl.useProgram(air.program);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.depthMask(true);
    }

    return {
      load: function () {
        return loadTextures(gl).then(function (textures) { state.textures = textures; });
      },
      measure: measure,
      draw: draw,
      showWood: showWood,
      setWood: setWood,
      movePointer: movePointer,
      startIntro: function (now) { state.introFrom = now; },
      isMoving: function (now) {
        return state.flipFrom !== null || (state.introFrom !== null && now - state.introFrom < 4000);
      },
      lowerQuality: function () {
        if (state.quality <= 0.5) return;
        state.quality *= 0.8;
        measure();
      }
    };
  }

  /* Кадры идут, пока экран виден. В покое рисуется каждый второй: свет плывёт медленно, а батарея тратится вдвое меньше. */
  function createLoop(scene) {
    let request = 0;
    let previous = 0;
    let odd = false;
    let slow = 0;
    let shown = false;

    function watchSpeed(gap) {
      slow = gap > 26 && gap < 200 ? slow + 1 : Math.max(slow - 1, 0);
      if (slow < 24) return;
      slow = 0;
      scene.lowerQuality();
    }

    function tick(now) {
      request = window.requestAnimationFrame(tick);
      watchSpeed(now - previous);
      previous = now;
      odd = !odd;
      if (odd || scene.isMoving(now)) scene.draw(now);
    }

    function sync() {
      const run = shown && !document.hidden;
      if (run && !request) request = window.requestAnimationFrame(tick);
      if (!run && request) {
        window.cancelAnimationFrame(request);
        request = 0;
      }
    }

    document.addEventListener('visibilitychange', sync);
    return { show: function (visible) { shown = visible; sync(); } };
  }

  /* Породы сменяются сами, пока полоску под названием не дорисует CSS. Указатель или фокус на породе держит её. */
  function initSpecies(hero, scene) {
    const nav = hero.querySelector('[data-hero-species]');
    const links = Array.from(nav.querySelectorAll('[data-filter-link]'));
    let current = 0;

    function show(index) {
      links[current].classList.remove('quick__link--shown');
      current = index;
      links[index].classList.add('quick__link--shown');
      const name = links[index].getAttribute('data-filter-link');
      if (reduceMotion.matches) {
        scene.setWood(name);
        scene.draw(0);
        return;
      }
      const box = links[index].getBoundingClientRect();
      scene.showWood(name, (box.left + box.width / 2) / window.innerWidth * 2 - 1, window.performance.now());
    }

    function hold(index) {
      nav.classList.add('quick--held');
      if (index !== current) show(index);
    }

    links.forEach(function (link, index) {
      link.addEventListener('pointerenter', function (event) {
        if (event.pointerType === 'mouse') hold(index);
      });
      link.addEventListener('focus', function () { hold(index); });
      link.addEventListener('blur', function () { nav.classList.remove('quick--held'); });
    });
    nav.addEventListener('pointerleave', function () { nav.classList.remove('quick--held'); });
    nav.addEventListener('animationend', function () { show((current + 1) % links.length); });
    links[0].classList.add('quick__link--shown');
    return { run: function (running) { nav.classList.toggle('quick--running', running); } };
  }

  /* Указатель ведёт по полу солнечное пятно и чуть сдвигает лес. */
  function initPointer(hero, canvas, scene) {
    if (!window.matchMedia('(hover: hover)').matches) return;
    hero.addEventListener('pointermove', function (event) {
      const box = canvas.getBoundingClientRect();
      const atX = (event.clientX - box.left) / box.width * 2 - 1;
      const atY = 1 - (event.clientY - box.top) / box.height * 2;
      scene.movePointer(atX, atY);
    });
    hero.addEventListener('pointerleave', function () { scene.movePointer(0, 1); });
  }

  /* Укладка начинается под растворяющимся прелоадером. Если текстуры опоздали и экран уже открыт, пол показывается готовым. */
  function planIntro(scene, begin) {
    const curtain = document.querySelector('.preloader');
    const leaving = curtain && curtain.getAnimations ? curtain.getAnimations()[0] : null;
    const passed = leaving ? leaving.currentTime : INTRO_AT;
    if (passed === null || passed > INTRO_AT + 900) {
      begin();
      return;
    }
    window.setTimeout(function () {
      scene.startIntro(window.performance.now());
      begin();
    }, Math.max(INTRO_AT - passed, 0));
  }

  function showStill(stage) {
    const still = new Image();
    still.className = 'hero__still';
    still.alt = '';
    still.src = stage.getAttribute('data-still');
    stage.append(still);
  }

  function init() {
    const hero = document.querySelector('[data-hero]');
    const canvas = hero.querySelector('[data-hero-floor]');
    const stage = hero.querySelector('[data-hero-stage]');
    const photo = hero.querySelector('[data-hero-photo]');
    let scene = null;
    try {
      scene = createScene(canvas, photo);
    } catch (error) {
      console.warn('Сцена первого экрана не собралась', error);
    }
    if (!scene) {
      showStill(stage);
      return;
    }

    canvas.addEventListener('webglcontextlost', function () {
      canvas.hidden = true;
      showStill(stage);
    }, { once: true });

    Promise.all([scene.load(), photo.decode()]).then(function () {
      scene.measure();
      const species = initSpecies(hero, scene);
      if (reduceMotion.matches) {
        scene.draw(0);
        new ResizeObserver(function () { scene.measure(); scene.draw(0); }).observe(canvas);
        return;
      }
      const loop = createLoop(scene);
      new ResizeObserver(scene.measure).observe(canvas);
      initPointer(hero, canvas, scene);
      planIntro(scene, function () {
        new IntersectionObserver(function (entries) {
          const visible = entries[entries.length - 1].isIntersecting;
          loop.show(visible);
          species.run(visible);
        }).observe(canvas);
      });
    }).catch(function (error) {
      console.warn('Сцена первого экрана не загрузилась', error);
      showStill(stage);
    });
  }

  init();
})();
