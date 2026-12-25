import { GLYPH_COUNT, GLYPH_DOT, LEVELS } from "../glyphs";
import { CARD_PAPER, HOLE } from "../card";
import { LETTER_ROWS } from "../letter";
import { LOOK, OCCLUSION_TAPS, SEAM_TAPS } from "../look";
import { CARD_ID } from "../mesh";
import { CAMERA_DISTANCE, FAR, NEAR, SUB_X, SUB_Y } from "../view";

/** Depth is stored in 16 bits over this range of view space, about 0.0001 per step. */
const DEPTH_MIN = -4;
const DEPTH_RANGE = 8;

function float(n: number): string {
  const s = String(n);
  return /[.e]/.test(s) ? s : `${s}.0`;
}

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;
`;

/** Pass 1. Blends unwrap keyframes, then projects. */
export const GEOMETRY_VS = `${HEAD}
layout(location = 0) in vec3 aPrev;
layout(location = 1) in vec3 aFrom;
layout(location = 2) in vec3 aTo;
layout(location = 3) in vec3 aNext;
layout(location = 4) in vec4 aColor;
layout(location = 5) in uvec2 aIds;
uniform vec4 uBlend;
uniform vec4 uView[3];
uniform vec2 uFocal;
out vec3 vPos;
out vec4 vColor;
flat out uvec2 vIds;

void main() {
  vec4 p = vec4(aPrev * uBlend.x + aFrom * uBlend.y + aTo * uBlend.z + aNext * uBlend.w, 1.0);
  vPos = vec3(dot(uView[0], p), dot(uView[1], p), dot(uView[2], p));
  vColor = aColor;
  vIds = aIds;
  float w = ${float(CAMERA_DISTANCE)} - vPos.z;
  // y points down, so row 0 of every texture is the top row of the picture.
  gl_Position = vec4(
    vPos.x * uFocal.x,
    -vPos.y * uFocal.y,
    w * ${float((FAR + NEAR) / (FAR - NEAR))} - ${float((2 * FAR * NEAR) / (FAR - NEAR))},
    w
  );
}
`;

export const GEOMETRY_FS = `${HEAD}
in vec3 vPos;
in vec4 vColor;
flat in uvec2 vIds;
layout(location = 0) out vec4 oColor;
layout(location = 1) out uvec4 oMeta;

void main() {
  // The flat normal of the triangle. Petals are lit on both sides, so it is turned to the camera.
  vec3 n = cross(dFdx(vPos), dFdy(vPos));
  n /= max(length(n), 1e-12);
  if (n.z < 0.0) n = -n;
  float facing = dot(n, vec3(${LOOK.light.map(float).join(", ")}));
  float light = ${float(LOOK.ambient)} + ${float(LOOK.diffuse)} * max(0.0, facing * ${float(LOOK.wrapScale)} + ${float(LOOK.wrapBias)});
  oColor = vec4(vColor.rgb, light * vColor.a);
  float depth = clamp((vPos.z - ${float(DEPTH_MIN)}) / ${float(DEPTH_RANGE)}, 0.0, 1.0);
  oMeta = uvec4(vIds, uint(depth * 65535.0 + 0.5), 1u);
}
`;

export const FULLSCREEN_VS = `${HEAD}
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

function taps(list: readonly (readonly [number, number])[], call: string): string {
  let out = "";
  for (const [x, y] of list) out += `  ${call}(at, me, size, ivec2(${x}, ${y}));\n`;
  return out;
}

/** Pass 2. Seams between petals, occlusion, tone curve. */
export const SHADE_FS = `${HEAD}
uniform sampler2D uColor;
uniform usampler2D uMeta;
out vec4 oTone;

bool seam = false;
float occlusion = 0.0;

bool look(ivec2 to, ivec2 size, out uvec4 other) {
  if (to.x < 0 || to.y < 0 || to.x >= size.x || to.y >= size.y) return false;
  other = texelFetch(uMeta, to, 0);
  return other.x != 0u;
}

float closer(uvec4 other, uvec4 me) {
  return (float(other.z) - float(me.z)) * ${float(DEPTH_RANGE / 65535)};
}

void seamTap(ivec2 at, uvec4 me, ivec2 size, ivec2 offset) {
  uvec4 other;
  if (!look(at + offset, size, other)) return;
  if (other.x != me.x && closer(other, me) > ${float(LOOK.seamDepth)}) seam = true;
}

void occlusionTap(ivec2 at, uvec4 me, ivec2 size, ivec2 offset) {
  uvec4 other;
  if (!look(at + offset, size, other)) return;
  float dz = closer(other, me);
  if (dz > ${float(LOOK.occlusionStart)}) {
    occlusion += min(1.0, dz * ${float(LOOK.occlusionGain)}) * (other.y != me.y ? ${float(LOOK.otherHead)} : ${float(LOOK.sameHead)});
  }
}

void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  ivec2 size = textureSize(uMeta, 0);
  uvec4 me = texelFetch(uMeta, at, 0);
  if (me.x == 0u) {
    oTone = vec4(0.0);
    return;
  }
${taps(SEAM_TAPS, "seamTap")}${taps(OCCLUSION_TAPS, "occlusionTap")}
  vec4 color = texelFetch(uColor, at, 0);
  float light = color.a * max(${float(LOOK.occlusionFloor)}, 1.0 - ${float(LOOK.occlusionStrength)} * occlusion);
  if (me.x == ${CARD_ID}u) {
    oTone = vec4(color.rgb, min(1.0, ${float(LOOK.cardBase)} + ${float(LOOK.cardLight)} * light));
    return;
  }
  if (seam) light *= ${float(LOOK.seamTone)};
  float value = max(color.r, max(color.g, color.b));
  float tone = ${float(LOOK.gain)} * pow(light, ${float(LOOK.gamma)}) * (${float(LOOK.toneBase)} + ${float(LOOK.toneColor)} * value);
  tone = (1.0 - exp(${float(-LOOK.shoulder)} * tone)) * ${float(1 / (1 - Math.exp(-LOOK.shoulder * LOOK.white)))};
  oTone = vec4(color.rgb, min(1.0, tone));
}
`;

/** Pass 3. Reduces each block of samples to a glyph and a color. */
export const GLYPH_FS = `${HEAD}
uniform sampler2D uTone;
uniform usampler2D uMeta;
uniform vec4 uCoverage[${GLYPH_COUNT * 2}];
out vec4 oCell;

void main() {
  ivec2 cell = ivec2(gl_FragCoord.xy);
  ivec2 origin = cell * ivec2(${SUB_X}, ${SUB_Y});
  float v[8];
  vec3 color = vec3(0.0);
  float sum = 0.0;
  float top = 0.0;
  float hits = 0.0;
  for (int j = 0; j < ${SUB_Y}; j++) {
    for (int i = 0; i < ${SUB_X}; i++) {
      ivec2 at = origin + ivec2(i, j);
      uint id = texelFetch(uMeta, at, 0).x;
      v[j * ${SUB_X} + i] = 0.0;
      // The letter is drawn as a sheet. Glyphs only show what stands in front of it.
      if (id == 0u || id == ${CARD_ID}u) continue;
      vec4 s = texelFetch(uTone, at, 0);
      v[j * ${SUB_X} + i] = s.a;
      color += s.rgb * s.a;
      sum += s.a;
      top = max(top, s.a);
      hits += 1.0;
    }
  }
  if (hits == 0.0) {
    oCell = vec4(0.0);
    return;
  }

  // Contrast inside the cell picks the shape, overall brightness picks the density.
  float density = pow(top, ${float(LOOK.densityPower)});
  float peak = max(top, 1e-4);
  for (int i = 0; i < 8; i++) {
    float level = pow(v[i] / peak, ${float(LOOK.shapePower)}) * density;
    v[i] = min(${float(LEVELS)}, floor(level * ${float(LEVELS)} + 0.5)) / ${float(LEVELS)};
  }
  vec4 upper = vec4(v[0], v[1], v[2], v[3]);
  vec4 lower = vec4(v[4], v[5], v[6], v[7]);

  ivec3 best = ivec3(0);
  vec3 dist = vec3(1e9);
  for (int g = 0; g < ${GLYPH_COUNT}; g++) {
    vec4 a = uCoverage[g * 2] - upper;
    vec4 b = uCoverage[g * 2 + 1] - lower;
    float d = dot(a, a) + dot(b, b);
    if (d < dist.x) {
      dist = vec3(d, dist.xy);
      best = ivec3(g, best.xy);
    } else if (d < dist.y) {
      dist = vec3(dist.x, d, dist.y);
      best = ivec3(best.x, g, best.y);
    } else if (d < dist.z) {
      dist.z = d;
      best.z = g;
    }
  }
  // Variety among near-equal glyphs depends on the position only, so nothing shimmers.
  float limit = dist.x * 1.25 + 0.03;
  int choice = (cell.y * 7 + cell.x * 13 + ((cell.y * cell.x) >> 2)) % 3;
  int glyph = best.x;
  if (choice == 1 && dist.y <= limit) glyph = best.y;
  if (choice == 2 && dist.z <= limit) glyph = best.z;
  // A cell that shows something never turns into a gap.
  if (glyph == 0) glyph = ${GLYPH_DOT};

  float gain = (${float(LOOK.colorBase)} + ${float(LOOK.colorTone)} * (sum / hits)) / max(sum, 1e-4);
  // The brightest channel stops at 1 and takes the others with it, so pale petals keep their tint.
  gain = min(gain, 1.0 / max(max(color.r, max(color.g, color.b)), 1e-4));
  oCell = vec4(color * gain, float(glyph) / 255.0);
}
`;

/** Loose petals. Each one is a point that covers one cell of pass 3 and brings its own glyph. */
export const PETAL_VS = `${HEAD}
layout(location = 0) in vec3 aPos;
/** Index of the glyph, then r, g, b. */
layout(location = 1) in vec4 aLook;
uniform vec4 uView[3];
uniform vec2 uFocal;
uniform vec2 uGrid;
flat out vec4 vLook;
flat out float vDepth;

void main() {
  vec4 p = vec4(aPos, 1.0);
  vDepth = dot(uView[2], p);
  vec2 at = vec2(dot(uView[0], p), -dot(uView[1], p)) * uFocal / (${float(CAMERA_DISTANCE)} - vDepth);
  vec2 cell = floor((at * 0.5 + 0.5) * uGrid) + 0.5;
  gl_Position = vec4(cell / uGrid * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = 1.0;
  vLook = aLook;
}
`;

export const PETAL_FS = `${HEAD}
uniform usampler2D uMeta;
flat in vec4 vLook;
flat in float vDepth;
out vec4 oCell;

void main() {
  uvec4 other = texelFetch(uMeta, ivec2(gl_FragCoord.xy) * ivec2(${SUB_X}, ${SUB_Y}) + ivec2(${SUB_X / 2}, ${SUB_Y / 2}), 0);
  if (other.x != 0u && float(other.z) * ${float(DEPTH_RANGE / 65535)} + ${float(DEPTH_MIN)} > vDepth) discard;
  oCell = vec4(vLook.yzw, vLook.x / 255.0);
}
`;

/** Values of uMode. */
export const CARD_MODES = { none: 0, lines: 1, text: 2 } as const;

/** Pass 4. Draws the glyphs at whole device pixels, and the letter with its text. */
export const COMPOSITE_FS = `${HEAD}
uniform sampler2D uCells;
uniform sampler2D uAtlas;
uniform sampler2D uTone;
uniform usampler2D uMeta;
uniform sampler2D uLetter;
uniform ivec2 uCellSize;
uniform int uHeight;
uniform vec3 uBackground;
uniform int uMode;
uniform vec3 uThread;
/** Card coordinates count columns from the middle of the card, to the right and down. */
uniform mat3 uToPixels;
uniform mat3 uToCard;
uniform vec2 uHalf;
/** Text: top left corner of the bitmap. Lines: x is where the rows start. */
uniform ivec2 uSpot;
uniform int uColumn;
uniform float uCols;
uniform int uRows;
/** First and last column of every row. */
uniform vec2 uLines[${LETTER_ROWS}];
out vec4 oColor;

vec2 through(mat3 m, vec2 p) {
  vec3 q = m * vec3(p, 1.0);
  return q.xy / q.z;
}

/** \`b\` is the row of the pixel on the card. */
vec4 letter(ivec2 pixel, float b) {
  ivec2 size = textureSize(uLetter, 0);
  int below = size.y - uColumn * 2;
  if (uMode == ${CARD_MODES.text}) {
    ivec2 at = pixel - uSpot;
    if (at.x < 0 || at.y < 0 || at.x >= size.x || at.y >= below) return vec4(0.0);
    return texelFetch(uLetter, at, 0);
  }
  if (uMode == ${CARD_MODES.none}) return vec4(0.0);
  // From the side every row is a string of "~". The signs keep their size and follow the slant of the card.
  int row = int(floor((b + float(uRows)) * 0.5));
  if (row < 0 || row >= uRows) return vec4(0.0);
  float middle = float(row * 2 + 1 - uRows);
  float slot = floor(float(pixel.x - uSpot.x) / float(uColumn));
  float at = float(uSpot.x) + (slot + 0.5) * float(uColumn);
  vec3 start = uToPixels * vec3(0.0, middle, 1.0);
  float a = (at * start.z - start.x) / (uToPixels[0].x - at * uToPixels[0].z);
  float col = a + uCols * 0.5;
  if (col < uLines[row].x || col >= uLines[row].y) return vec4(0.0);
  int y = pixel.y - int(floor(through(uToPixels, vec2(a, middle)).y + 0.5)) + uColumn;
  if (y < 0 || y >= uColumn * 2) return vec4(0.0);
  return texelFetch(uLetter, ivec2(pixel.x - uSpot.x - int(slot) * uColumn, below + y), 0);
}

void main() {
  ivec2 pixel = ivec2(int(gl_FragCoord.x), uHeight - 1 - int(gl_FragCoord.y));
  ivec2 cell = pixel / uCellSize;
  ivec2 inside = pixel - cell * uCellSize;
  ivec2 at = cell * ivec2(${SUB_X}, ${SUB_Y}) + (inside * ivec2(${SUB_X}, ${SUB_Y})) / uCellSize;
  if (texelFetch(uMeta, at, 0).x == ${CARD_ID}u) {
    vec2 p = through(uToCard, vec2(pixel) + 0.5);
    if (abs(p.x) <= uHalf.x && abs(p.y) <= uHalf.y) {
      float light = texelFetch(uTone, at, 0).a;
      float under = p.y - uHalf.y + ${float(HOLE.up)};
      vec3 paper = vec3(${CARD_PAPER.map(float).join(", ")}) * light;
      if (length(vec2(p.x, under)) < ${float(HOLE.radius)}) paper = uBackground;
      else if (under > 0.0 && abs(abs(p.x) - ${float(HOLE.thread)}) < ${float(HOLE.width)}) paper = uThread * light;
      vec4 text = letter(pixel, p.y);
      oColor = vec4(mix(paper, text.rgb, text.a), 1.0);
      return;
    }
  }
  vec4 c = texelFetch(uCells, cell, 0);
  int glyph = int(c.a * 255.0 + 0.5);
  float ink = texelFetch(uAtlas, ivec2(glyph * uCellSize.x + inside.x, inside.y), 0).r;
  oColor = vec4(mix(uBackground, c.rgb, ink), 1.0);
}
`;
