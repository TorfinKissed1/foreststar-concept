/* Живой пол комнаты: новая раскладка расходится от нажатого образца планка за планкой.
   Формулы раскладок и камеры те же, что в рендере комнаты: планки проявляются ровно по швам. */
(function () {
  'use strict';

  const FLOOR = { width: 11000, depth: 5600 };
  const HALF = Math.SQRT1_2;
  // Камера рендера: фокус, горизонт и верх полосы пола в долях кадра, сдвиг и высота в метрах.
  // Камера смотрит вниз, поэтому горизонт выше кадра и доля отрицательная.
  const VIEWS = {
    desk: { focal: 28 / 36, shift: 0, height: 2.9, horizon: -0.16, ratio: 16 / 9, top: 0.4, size: [2000, 675] },
    phone: { focal: 45 / 36, shift: 2.3, height: 2.85, horizon: -0.01, ratio: 0.8, top: 0.385, size: [960, 738] }
  };
  const NEAR = 1.4;
  const WAVE_MS = 950;
  const PLANK_MS = 340;
  const STEPS = 8;

  // Псевдослучайная доля от 0 до 1: целые числа, чтобы браузер и рендер получали одни и те же стыки.
  function share(row, index) {
    return ((row * 7919 + index * 104729 + 31) % 97) / 96;
  }

  function planks(width, longest) {
    const boards = [];
    for (let row = 0; row < Math.ceil(FLOOR.width / width); row += 1) {
      let y = -longest * share(row, 0);
      for (let index = 1; y < FLOOR.depth; index += 1) {
        const length = longest * (0.62 + 0.38 * share(row, index));
        const x = row * width;
        boards.push([[x, y], [x + width, y], [x + width, y + length], [x, y + length]]);
        y += length;
      }
    }
    return boards;
  }

  function turn(point) {
    return [(point[0] - point[1]) * HALF + FLOOR.width / 2, (point[0] + point[1]) * HALF];
  }

  function english(width, length) {
    const boards = [];
    const columns = Math.ceil(FLOOR.width / (length * HALF * 2)) + 1;
    const steps = Math.ceil(FLOOR.depth / (width * HALF * 2)) + Math.ceil(length / width) + 1;
    for (let m = -columns; m <= columns; m += 1) {
      for (let n = -Math.ceil(length / width) - 1; n < steps; n += 1) {
        const x = n * width + m * length;
        const y = n * width - m * length;
        boards.push([[x, y], [x + length, y], [x + length, y + width], [x, y + width]].map(turn));
        const left = x + length;
        const low = y + width - length;
        boards.push([[left, low + length], [left, low], [left + width, low], [left + width, low + length]].map(turn));
      }
    }
    return boards;
  }

  function french(width, length) {
    const boards = [];
    const column = length * HALF;
    const pitch = width / HALF;
    for (let c = 0; c < Math.ceil(FLOOR.width / column); c += 1) {
      const near = c % 2 ? column : 0;
      const far = c % 2 ? 0 : column;
      for (let n = -Math.ceil(column / pitch) - 1; n <= Math.ceil(FLOOR.depth / pitch); n += 1) {
        const y = n * pitch;
        const left = c * column;
        const right = left + column;
        boards.push([[left, y + near], [right, y + far], [right, y + far + pitch], [left, y + near + pitch]]);
      }
    }
    return boards;
  }

  function versal(size) {
    const boards = [];
    for (let x = 0; x < FLOOR.width; x += size) {
      for (let y = 0; y < FLOOR.depth; y += size) {
        boards.push([[x, y], [x + size, y], [x + size, y + size], [x, y + size]]);
      }
    }
    return boards;
  }

  function layout(decor) {
    if (decor.format === 'plank') return planks(decor.width, Math.min(decor.longest, 1500));
    if (decor.format === 'english') return english(decor.width, decor.longest);
    if (decor.format === 'french') return french(decor.width, decor.longest);
    return versal(decor.width);
  }

  // Точка пола в миллиметрах становится точкой полотна.
  function project(view, point) {
    // Доска, что уходит под камеру, обрезается: за плоскостью камеры проекция выворачивается.
    const depth = Math.max(point[1], -800) / 1000 + NEAR;
    const across = 0.5 + view.focal * (point[0] / 1000 - FLOOR.width / 2000 - view.shift) / depth;
    const down = view.horizon + view.focal * view.height / depth * view.ratio;
    return [across * view.size[0], (down - view.top) / (1 - view.top) * view.size[1]];
  }

  function onCanvas(view, corners) {
    const xs = corners.map(function (corner) { return corner[0]; });
    const ys = corners.map(function (corner) { return corner[1]; });
    return Math.max.apply(null, xs) > 0 && Math.min.apply(null, xs) < view.size[0] &&
      Math.max.apply(null, ys) > 0 && Math.min.apply(null, ys) < view.size[1];
  }

  // Планки кадра с очередью: чем дальше от нажатого образца по полу, тем позже.
  function schedule(view, decor, origin) {
    const nearest = view.focal * view.height * view.ratio / (1 - view.horizon);
    const startX = (origin - 0.5) * nearest / view.focal + view.shift;
    const boards = layout(decor).map(function (points, index) {
      const x = (points[0][0] + points[2][0]) / 2000 - FLOOR.width / 2000;
      const y = (points[0][1] + points[2][1]) / 2000 + NEAR;
      return {
        corners: points.map(function (point) { return project(view, point); }),
        away: Math.hypot(x - startX, y - nearest),
        delay: share(index, 3) * 90
      };
    }).filter(function (board) { return onCanvas(view, board.corners); });
    const farthest = boards.reduce(function (most, board) { return Math.max(most, board.away); }, 1);
    boards.forEach(function (board) { board.delay += board.away / farthest * WAVE_MS; });
    return boards;
  }

  function trace(path, corners) {
    path.moveTo(corners[0][0], corners[0][1]);
    path.lineTo(corners[1][0], corners[1][1]);
    path.lineTo(corners[2][0], corners[2][1]);
    path.lineTo(corners[3][0], corners[3][1]);
    path.closePath();
  }

  function drawThrough(context, boards, image, alpha) {
    if (!boards.length) return;
    const path = new Path2D();
    boards.forEach(function (board) { trace(path, board.corners); });
    context.save();
    context.globalAlpha = alpha;
    context.clip(path);
    context.drawImage(image, 0, 0, context.canvas.width, context.canvas.height);
    context.restore();
  }

  window.createForestFloor = function (canvas, viewName) {
    const view = VIEWS[viewName];
    const context = canvas.getContext('2d');
    // Готовая часть пола копится отдельно: на каждом кадре поверх неё рисуются только планки в движении.
    const ready = document.createElement('canvas');
    const readyContext = ready.getContext('2d');
    let frame = 0;

    canvas.width = ready.width = view.size[0];
    canvas.height = ready.height = view.size[1];

    function fill(image) {
      window.cancelAnimationFrame(frame);
      readyContext.drawImage(image, 0, 0, ready.width, ready.height);
      context.drawImage(ready, 0, 0);
    }

    function wave(image, decor, origin) {
      window.cancelAnimationFrame(frame);
      let waiting = schedule(view, decor, origin);
      let start = 0;
      const step = function (now) {
        if (!start) start = now;
        const landed = [];
        const moving = Array.from({ length: STEPS }, function () { return []; });
        waiting = waiting.filter(function (board) {
          const progress = (now - start - board.delay) / PLANK_MS;
          if (progress >= 1) {
            landed.push(board);
            return false;
          }
          if (progress > 0) moving[Math.floor(progress * STEPS)].push(board);
          return true;
        });
        drawThrough(readyContext, landed, image, 1);
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.drawImage(ready, 0, 0);
        moving.forEach(function (boards, index) {
          drawThrough(context, boards, image, (index + 0.5) / STEPS);
        });
        if (waiting.length) frame = window.requestAnimationFrame(step);
        else fill(image);
      };
      frame = window.requestAnimationFrame(step);
    }

    return { fill: fill, wave: wave };
  };
})();
