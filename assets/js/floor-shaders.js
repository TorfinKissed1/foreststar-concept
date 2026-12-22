/* Шейдеры сцены первого экрана: планки ёлки, тени от летящих планок, туман с лучами и пылинки. Запускает их hero-floor.js.
   Мир: x вправо, y вверх, z от зрителя к лесу; пол лежит на y = 0. */
window.FLOOR_SHADERS = (function () {
  'use strict';

  const HEAD = '#version 300 es\nprecision highp float;\n';

  const CAMERA = `
uniform vec2 uLens;      // фокус по x и по y
uniform float uHorizon;  // высота горизонта, от -1 до 1
uniform vec3 uEye;

vec4 project(vec3 world) {
  vec3 view = world - uEye;
  // Ближняя граница 0.3, дальняя 30: горизонт сдвинут объективом, поэтому стволы не заваливаются.
  return vec4(view.x * uLens.x, view.y * uLens.y + uHorizon * view.z, view.z * 1.0202 - 0.606, view.z);
}
`;

  const NOISE = `
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(cell), hash(cell + vec2(1.0, 0.0)), f.x),
             mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), f.x), f.y);
}
`;

  /* Место планки в ёлке и её движение. aCorner: вдоль, поперёк, верх или низ. aPlank: x, z, наклон, случайное число. */
  const PLANK_MOTION = `
in vec3 aCorner;
in vec4 aPlank;
in vec2 aDelay;          // задержка вылета и расстояние до центра волны
uniform vec3 uSize;      // ширина столбца, ширина планки вдоль z, толщина
uniform float uIntro;    // секунды от начала укладки
uniform float uFlip;     // секунды от начала переворота, меньше нуля: пол лежит

const float FLIGHT = 1.25;
const float TURN = 0.85;
const float PI = 3.14159265;

float easeOut(float t) { return 1.0 - pow(1.0 - t, 3.0); }

float landed() { return easeOut(clamp((uIntro - aDelay.x) / FLIGHT, 0.0, 1.0)); }

float turned() {
  float t = clamp((uFlip - aDelay.y) / TURN, 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

mat3 rotation(vec3 axis, float angle) {
  float s = sin(angle);
  float c = cos(angle);
  vec3 k = axis * (1.0 - c);
  return mat3(k.x * axis.x + c, k.x * axis.y + s * axis.z, k.x * axis.z - s * axis.y,
              k.y * axis.x - s * axis.z, k.y * axis.y + c, k.y * axis.z + s * axis.x,
              k.z * axis.x + s * axis.y, k.z * axis.y - s * axis.x, k.z * axis.z + c);
}

/* Планка переворачивается вокруг длинной оси. Скос торцов идёт за косинусом угла:
   на полпути торцы прямые, а в конце параллелограмм снова ложится в свою ячейку. */
vec3 place(vec3 corner, vec3 face, out vec3 normal) {
  vec3 along = normalize(vec3(1.0, 0.0, aPlank.z));
  vec3 across = vec3(-along.z, 0.0, along.x);
  vec3 center = vec3(aPlank.x + uSize.x * 0.5, -uSize.z * 0.5, aPlank.y + (uSize.x + uSize.y) * 0.5);
  float turn = turned() * PI;
  float c = cos(turn);
  float s = sin(turn);
  float halfWidth = uSize.y * across.z * 0.5;
  float side = (corner.y * 2.0 - 1.0) * halfWidth;
  float rise = (corner.z - 0.5) * uSize.z;
  float reach = (corner.x - 0.5) * uSize.x * 1.41421356 + side * c * aPlank.z;
  vec3 local = along * reach + across * (side * c - rise * s) + vec3(0.0, side * s + rise * c, 0.0);
  normal = along * face.x + across * (face.y * c - face.z * s) + vec3(0.0, face.y * s + face.z * c, 0.0);
  local.y += sin(turn) * (halfWidth + 0.10 + 0.10 * aPlank.w);

  float air = 1.0 - landed();
  float seed = aPlank.w;
  float other = fract(seed * 7.31);
  mat3 spin = rotation(normalize(vec3(seed - 0.5, 0.35, other - 0.5)), air * (seed * 5.0 - 2.5))
            * rotation(along, air * (other * 7.0 - 3.5));
  normal = spin * normal;
  return center + spin * local + air * vec3((other - 0.5) * 2.6, 0.5 + 2.1 * seed, 1.4 + 2.2 * other);
}
`;

  const PLANK_VERTEX = HEAD + CAMERA + PLANK_MOTION + `
in vec3 aFace;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vCorner;
out float vSide;         // 0 верх, 1 низ, 2 кромка
out float vShow;
flat out vec2 vSeed;

void main() {
  vec3 normal;
  vec3 world = place(aCorner, aFace, normal);
  vWorld = world;
  vNormal = normal;
  vCorner = aCorner;
  vSide = aFace.z > 0.5 ? 0.0 : (aFace.z < -0.5 ? 1.0 : 2.0);
  vShow = clamp((uIntro - aDelay.x) / 0.3, 0.0, 1.0);
  vSeed = vec2(aPlank.w, fract(aPlank.w * 13.7));
  gl_Position = project(world);
}
`;

  const PLANK_FRAGMENT = HEAD + NOISE + `
in vec3 vWorld;
in vec3 vNormal;
in vec3 vCorner;
in float vSide;
in float vShow;
flat in vec2 vSeed;
uniform sampler2D uWood;
uniform sampler2D uNextWood;
uniform sampler2D uForest;
uniform vec3 uEye;
uniform vec3 uSize;
uniform vec4 uPhoto;     // лес на холсте: левый край, верх, ширина, высота, в долях холста
uniform vec2 uCanvas;
uniform vec2 uSun;       // x солнца на полу и его удаление
uniform vec3 uPointer;   // точка указателя на полу и сила пятна
uniform float uHorizon;
uniform float uTime;
uniform float uFar;
out vec4 color;

vec3 linear(vec3 c) { return pow(c, vec3(2.2)); }

vec2 boardUv(vec2 at) {
  float strip = floor(vSeed.x * 4.999);
  vec2 uv = vec2(vSeed.y > 0.5 ? at.x : 1.0 - at.x, fract(vSeed.y * 5.0) > 0.5 ? at.y : 1.0 - at.y);
  return vec2(uv.x, (strip + mix(0.03, 0.97, uv.y)) / 5.0);
}

// Кромка доски: лицевой слой и фанера с чередованием волокон.
vec3 plywood(float height) {
  float layer = floor(height * 7.0);
  return mix(vec3(0.50, 0.38, 0.25), vec3(0.30, 0.21, 0.13), mod(layer, 2.0));
}

// Свет между стволами: полосы сходятся к солнцу, поверх них дрожит тень крон.
float sunlight(vec2 p) {
  float ray = (p.x - uSun.x) / (uSun.y - p.y);
  float trunks = smoothstep(0.30, 0.62, noise(vec2(ray * 17.0 + 4.0, uTime * 0.03)));
  float crowns = noise(p * vec2(2.1, 1.0) + vec2(uTime * 0.05, uTime * 0.11))
               * 0.65 + noise(p * vec2(5.3, 2.4) - vec2(uTime * 0.09, 0.0)) * 0.35;
  return trunks * smoothstep(0.25, 0.70, crowns);
}

void main() {
  vec3 normal = normalize(vNormal);
  vec3 toEye = normalize(uEye - vWorld);
  if (dot(normal, toEye) < 0.0) normal = -normal;

  vec3 wood;
  float groove = 1.0;
  if (vSide > 1.5) {
    wood = plywood(vCorner.z);
  } else if (vSide > 0.5) {
    wood = linear(texture(uNextWood, boardUv(vec2(vCorner.x, 1.0 - vCorner.y))).rgb);
  } else {
    wood = linear(texture(uWood, boardUv(vCorner.xy)).rgb);
  }
  if (vSide < 1.5) {
    vec2 edge = min(vCorner.xy, 1.0 - vCorner.xy) * vec2(uSize.x * 1.414, uSize.y * 0.707);
    vec2 soft = max(vec2(0.0045), fwidth(vCorner.xy) * vec2(uSize.x * 1.414, uSize.y * 0.707) * 1.2);
    vec2 cut = smoothstep(vec2(0.0), soft, edge);
    groove = mix(1.0, cut.x * cut.y, clamp(0.007 / max(soft.x, soft.y), 0.25, 0.85));
  }
  wood *= 0.80 + 0.36 * fract(vSeed.x * 31.7);

  vec3 toSun = normalize(vec3(uSun.x - vWorld.x, 7.2, uSun.y - vWorld.z));
  float sun = sunlight(vWorld.xz) * smoothstep(0.0, 1.0, max(dot(normal, toSun), 0.0) * 2.6);
  float nearPointer = exp(-dot(vWorld.xz - uPointer.xy, vWorld.xz - uPointer.xy) * 1.3) * uPointer.z;
  vec3 light = vec3(0.205, 0.240, 0.205) * (0.55 + 0.45 * normal.y)
             + vec3(1.95, 1.56, 1.04) * sun
             + vec3(0.62, 0.52, 0.36) * nearPointer;
  vec3 lit = wood * light * groove;

  // Полуматовый лак: размытый лес, отражённый от горизонта, и дорожка солнца.
  vec2 at = gl_FragCoord.xy / uCanvas;
  float horizon = uHorizon * 0.5 + 0.5;
  float grain = dot(wood, vec3(0.33));
  vec2 mirrored = vec2(at.x + normal.x * 0.10 + (vSeed.y - 0.5) * 0.02, horizon + (horizon - at.y) * 0.62 + (grain - 0.2) * 0.08);
  vec2 photo = vec2((mirrored.x - uPhoto.x) / uPhoto.z, (1.0 - mirrored.y - uPhoto.y) / uPhoto.w);
  float facing = clamp(dot(normal, toEye), 0.0, 1.0);
  float gloss = 0.05 + 0.75 * pow(1.0 - facing, 3.0);
  vec3 mirror = linear(texture(uForest, clamp(photo, 0.01, 0.99)).rgb);
  vec3 halfway = normalize(toSun + toEye);
  float track = pow(max(dot(normal, halfway), 0.0), 70.0);
  lit += mirror * gloss * groove * 1.25 + vec3(1.0, 0.84, 0.58) * track * (0.12 + 0.50 * sun) * groove;

  float mist = 1.0 - smoothstep(uFar * 0.28, uFar * 0.95, vWorld.z);
  float alpha = mist * vShow;
  vec3 shown = pow(lit / (1.0 + lit * 0.28), vec3(1.0 / 2.2));
  color = vec4(shown * alpha, alpha);
}
`;

  /* Тень летящей планки: та же планка, прижатая к полу. Чем выше планка, тем тень слабее. */
  const SHADOW_VERTEX = HEAD + CAMERA + PLANK_MOTION + `
uniform float uFar;
out float vDark;

void main() {
  vec3 normal;
  vec3 world = place(aCorner, vec3(0.0, 0.0, 1.0), normal);
  float height = max(world.y, 0.0);
  float moving = step(0.001, 1.0 - landed()) + step(0.001, turned()) * step(turned(), 0.999);
  vDark = min(moving, 1.0) * 0.42 * exp(-height * 1.5) * smoothstep(0.0, 0.05, height)
        * step(aDelay.x, uIntro) * (1.0 - smoothstep(uFar * 0.25, uFar * 0.6, world.z));
  gl_Position = project(vec3(world.x, 0.004, world.z - height * 0.35));
}
`;

  const SHADOW_FRAGMENT = HEAD + `
in float vDark;
out vec4 color;

void main() { color = vec4(0.02, 0.04, 0.035, 1.0) * vDark; }
`;

  /* Воздух: лучи от солнца и полосы тумана у горизонта. */
  const AIR_VERTEX = HEAD + `
in vec2 aScreen;
out vec2 vAt;

void main() {
  vAt = aScreen * 0.5 + 0.5;
  gl_Position = vec4(aScreen, 0.0, 1.0);
}
`;

  const AIR_FRAGMENT = HEAD + NOISE + `
in vec2 vAt;
uniform vec2 uCanvas;
uniform vec2 uGlow;      // солнце на холсте, в долях
uniform float uHorizon;
uniform float uTime;
out vec4 color;

void main() {
  float aspect = uCanvas.x / uCanvas.y;
  vec2 from = (vAt - uGlow) * vec2(aspect, 1.0);
  float away = length(from);
  float angle = atan(from.x, -from.y);
  float beams = noise(vec2(angle * 9.0, uTime * 0.07)) * 0.6 + noise(vec2(angle * 23.0 + 7.0, uTime * 0.11)) * 0.4;
  float down = smoothstep(1.9, 0.5, abs(angle));
  float rays = smoothstep(0.42, 0.85, beams) * down * exp(-away * 2.3) * smoothstep(0.02, 0.22, away);

  float level = vAt.y - (uHorizon * 0.5 + 0.5);
  vec2 drift = vec2(vAt.x * aspect * 2.2, vAt.y * 9.0);
  float wisps = noise(drift + vec2(uTime * 0.06, 0.0)) * 0.6 + noise(drift * 2.3 - vec2(uTime * 0.10, uTime * 0.02)) * 0.4;
  float mist = smoothstep(0.30, 0.85, wisps) * exp(-level * level * 130.0) * (0.25 + 0.55 * exp(-away * 1.6));

  vec3 glow = vec3(0.92, 0.84, 0.66) * rays * 0.34;
  vec3 haze = vec3(0.62, 0.68, 0.58) * mist;
  // Соседние оттенки тёмного разведены на полшага шумом, иначе на тумане видны ступени.
  float dither = (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 255.0;
  color = vec4(glow + haze + dither, mist);
}
`;

  /* Пылинки и пыльца в луче. */
  const DUST_VERTEX = HEAD + CAMERA + `
in vec4 aMote;
uniform float uTime;
uniform float uPixel;
uniform vec2 uSun;
out float vLight;

void main() {
  vec3 world = vec3(uSun.x * 0.35 + (aMote.x - 0.5) * 5.0 + sin(uTime * 0.13 + aMote.w * 40.0) * 0.25,
                    0.05 + fract(aMote.y + uTime * 0.008 * (0.5 + aMote.w)) * 1.9,
                    1.7 + aMote.z * 4.0);
  gl_Position = project(world);
  gl_PointSize = uPixel * (5.0 + 7.0 * aMote.w) / world.z;
  float edge = fract(aMote.y + uTime * 0.008 * (0.5 + aMote.w));
  vLight = (0.35 + 0.65 * sin(uTime * (0.4 + aMote.w) + aMote.x * 30.0)) * smoothstep(0.0, 0.15, edge) * smoothstep(1.0, 0.7, edge);
}
`;

  const DUST_FRAGMENT = HEAD + `
in float vLight;
out vec4 color;

void main() {
  float spot = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5));
  color = vec4(vec3(1.0, 0.92, 0.72) * spot * max(vLight, 0.0) * 0.55, 0.0);
}
`;

  return {
    plank: [PLANK_VERTEX, PLANK_FRAGMENT],
    shadow: [SHADOW_VERTEX, SHADOW_FRAGMENT],
    air: [AIR_VERTEX, AIR_FRAGMENT],
    dust: [DUST_VERTEX, DUST_FRAGMENT]
  };
})();
