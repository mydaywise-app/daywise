// The flowing scene's timeline: where everything is at scroll progress p (0 opening, 1 morning, 2 midday,
// 3 evening, 4 every day). Pure functions only, so the checks can test them without a browser.

export const POSES = ['wave', 'pump', 'cheer', 'sit', 'heart'];
export const SPOTS = ['side', 'top', 'far', 'inside', 'front'];
export const SCREENS = ['home', 'breathing', 'boost', 'journal', 'vision'];
export const SECTIONS = ['top', 'morning', 'midday', 'evening', 'everyday'];
// Orb sky per chapter: core top, core bottom, glow, night (how much the stars show).
export const SKIES = [
  ['#BFE9FF', '#FFFFFF', 1, 0], ['#8FE0FF', '#EAF8FF', 1.1, 0], ['#52BAF5', '#BFE9FF', 1.2, 0],
  ['#4655F0', '#8FE0FF', 0.9, 0.375], ['#0A0F2C', '#4655F0', 0.6, 1],
];
// The mascot's four moves (every second frame of each clip), the part of each clip where he is in the air, and
// the highest his head gets in the frame (share of the frame's height from its top, measured from the frames).
// Each clip's first frame is lined up with its starting still and its last frame with its ending still.
export const MOVES = [
  { dir: 'm1', frames: 49, air: [0.28, 0.6], peak: 0.081 },
  { dir: 'm2', frames: 49, air: [0.58, 0.85], peak: 0.179 },
  { dir: 'm3', frames: 49, air: [0.3, 0.68], peak: 0.125 },
  { dir: 'm4', frames: 49, air: [0.35, 0.8], peak: 0.372 },
];
// The top of his head in the still pictures (the highest of the five), as a share of the frame from its top.
const STILL_TOP = 0.39;
// Places per chapter as fractions of the screen: orb centre and diameter (of the height on computers, of the
// width on phones), the phone's centre and height, and the side the words sit on.
export const LAYOUT = {
  desk: {
    unit: 'h',
    orb: [{ x: 0.80, y: 0.50, d: 0.44 }, { x: 0.79, y: 0.62, d: 0.38 }, { x: 0.17, y: 0.56, d: 0.40 }, { x: 0.78, y: 0.52, d: 0.52 }, { x: 0.79, y: 0.52, d: 0.38 }],
    phone: [{ x: 0.55, y: 0.52, h: 0.70 }, { x: 0.56, y: 0.53, h: 0.70 }, { x: 0.43, y: 0.53, h: 0.70 }, { x: 0.55, y: 0.52, h: 0.70 }, { x: 0.56, y: 0.53, h: 0.70 }],
    text: ['start', 'start', 'end', 'start', 'start'],
  },
  phone: {
    unit: 'w',
    clear: 96, // px kept clear at the bottom: a phone browser's toolbar covers about 90 of the stage while it shows
    orb: [{ x: 0.76, y: 0.52, d: 0.38 }, { x: 0.76, y: 0.58, d: 0.34 }, { x: 0.24, y: 0.55, d: 0.36 }, { x: 0.74, y: 0.56, d: 0.42 }, { x: 0.76, y: 0.57, d: 0.34 }],
    phone: [{ x: 0.36, y: 0.68, h: 0.40 }, { x: 0.36, y: 0.68, h: 0.40 }, { x: 0.64, y: 0.68, h: 0.40 }, { x: 0.36, y: 0.68, h: 0.40 }, { x: 0.36, y: 0.68, h: 0.40 }],
    text: ['start', 'start', 'start', 'start', 'start'],
  },
};

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => t * t * (3 - 2 * t);

export const layoutFor = (W) => (W <= 900 ? LAYOUT.phone : LAYOUT.desk);

/** Scroll position inside the pinned scene → progress 0..4. */
export const progress = (scrollY, top, range) => (range > 0 ? clamp((scrollY - top) / range) * 4 : 0);
/** The scroll position where chapter k rests. */
export const restScroll = (k, top, range) => top + (range * k) / 4;
/** Each chapter rests a little before the next move starts: flat around every whole number. */
export const travel = (t) => smooth(clamp((t - 0.14) / 0.72));

export function chapterAt(p) {
  const q = clamp(p, 0, 4), i = Math.min(3, Math.floor(q)), t = q - i;
  return { i, t, e: travel(t) };
}

export function chapterOfHash(hash) {
  const k = SECTIONS.indexOf(String(hash || '').replace(/^#/, ''));
  return k < 0 ? null : k;
}

/** Orb (centre and radius) and phone (centre and height) in pixels. Hebrew mirrors every place. */
export function placeAt(p, layout, W, H, rtl) {
  const { i, e } = chapterAt(p);
  const mx = (x) => (rtl ? 1 - x : x);
  const A = layout.orb[i], B = layout.orb[i + 1], PA = layout.phone[i], PB = layout.phone[i + 1];
  const unit = layout.unit === 'w' ? W : H;
  const ph = lerp(PA.h, PB.h, e) * H;
  let py = lerp(PA.y, PB.y, e) * H;
  if (layout.clear) py = Math.min(py, H - layout.clear - ph / 2);
  return {
    orb: { cx: mx(lerp(A.x, B.x, e)) * W, cy: lerp(A.y, B.y, e) * H, r: (lerp(A.d, B.d, e) * unit) / 2 },
    phone: { x: mx(lerp(PA.x, PB.x, e)) * W, y: py, h: ph },
  };
}

/** Where the mascot stands for each place, relative to the orb. */
export function spot(name, o, rtl) {
  const r = o.r, side = rtl ? -1 : 1;
  if (name === 'side') return { x: o.cx + side * 1.2 * r, y: o.cy + 0.98 * r, s: 1, ground: 1 };
  if (name === 'top') return { x: o.cx, y: o.cy - 0.9 * r, s: 0.74, ground: 0 };
  if (name === 'far') return { x: o.cx - side * 1.2 * r, y: o.cy + 0.98 * r, s: 1, ground: 1 };
  if (name === 'inside') return { x: o.cx, y: o.cy + 0.5 * r, s: 0.6, ground: 0 };
  return { x: o.cx, y: o.cy + 1.1 * r, s: 1.06, ground: 1 }; // front
}

/** Opacity of each app screen: the next one fades in over the current one, so the phone is never blank. */
export function screensAt(p) {
  const { i, t } = chapterAt(p), next = smooth(clamp((t - 0.3) / 0.4));
  return [0, 1, 2, 3, 4].map((k) => (k === i ? 1 : k === i + 1 ? next : 0));
}

/** Chapter k's words: sharp at their own stop, blurred and gone on either side. */
/** A chapter's words: whole within a tenth of their stop (a phone's toolbar slides away in less scroll), then fading. */
export function textAt(p, k) {
  const d = p - k, a = Math.max(0, Math.abs(d) - 0.1);
  return { opacity: clamp(1 - a * 3.2), blur: Math.min(8, a * 17.5), shift: -d };
}

const minutes = (s) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s).trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
};
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** The big clock: morning → 20 minutes later → midday → evening, then the last label (Every day). */
export function clockAt(p, labels) {
  if (p >= 3.5) return labels[3];
  const [m1, m2, m3] = labels.slice(0, 3).map(minutes);
  const pts = [[0, m1], [1, m1], [1.4, m1 + 20], [1.6, m2], [2.4, m2], [2.6, m3], [3.5, m3]];
  const q = clamp(p, 0, 3.5);
  const k = pts.findIndex(([at], n) => n > 0 && q <= at);
  const [q0, a] = pts[k - 1], [q1, b] = pts[k];
  return hhmm(Math.round(lerp(a, b, smooth(clamp((q - q0) / (q1 - q0))))));
}

export const clockOpacity = (p) => clamp((p - 0.45) * 3) * 0.95;

/** The part of a frame the mascot's body takes (a frame is 3:4 and he stands on a line 90% down it). */
export const bodyBox = (x, floor, fh) => ({ left: x - 0.2 * fh, right: x + 0.2 * fh, top: floor - 0.52 * fh, bottom: floor });

// Share of a move spent fading between still and clip at each end, so a detail the clip redrew doesn't pop.
const FADE = 0.08;

/**
 * The mascot at progress p. At a stop he is the original picture; between stops he is the clip's frames once
 * they have loaded (loaded[i]), and until then he glides between the two stills along an arc. `start` (optional,
 * a spot in pixels) is where the still page showed him at the opening, so the hand-over doesn't jump. In the air
 * his head stays at or below `minTop` (the menu bar's bottom): the jump is lowered, the stops never move.
 */
export function mascotAt(p, o, W, rtl, loaded, start, minTop = -Infinity) {
  const { i, t } = chapterAt(p), mv = MOVES[i], have = Boolean(loaded[i]);
  const u = clamp((t - 0.18) / 0.64);
  const sa = i === 0 && start ? start : spot(SPOTS[i], o, rtl), sb = spot(SPOTS[i + 1], o, rtl);
  const [a0, a1] = have ? mv.air : [0, 1];
  const w = smooth(clamp((u - a0) / (a1 - a0)));
  const lift = have ? 0 : Math.sin(Math.PI * w) * o.r * 0.45;
  const fh = 2.58 * o.r * lerp(sa.s, sb.s, w);
  const lo = 0.2 * fh + 8, hi = W - 0.2 * fh - 8;
  const x = lo <= hi ? clamp(lerp(sa.x, sb.x, w), lo, hi) : W / 2;
  const reach = 0.9 - (have && w > 0 && w < 1 ? mv.peak : STILL_TOP); // head height above the floor, in frames
  let floor = lerp(sa.y, sb.y, w) - lift;
  if (w > 0 && w < 1) floor += Math.max(0, minTop - (floor - reach * fh));
  const ground = lerp(sa.ground, sb.ground, w) * (have ? 1 : 1 - Math.sin(Math.PI * w));
  const inside = (SPOTS[i] === 'inside' ? 1 - w : 0) + (SPOTS[i + 1] === 'inside' ? w : 0);
  let layers;
  if (have) {
    const frame = (alpha) => ({ kind: 'frame', move: i, index: Math.round(u * (mv.frames - 1)), alpha });
    if (u <= 0) layers = [{ kind: 'pose', index: i, alpha: 1 }];
    else if (u >= 1) layers = [{ kind: 'pose', index: i + 1, alpha: 1 }];
    else if (u < FADE) layers = [{ kind: 'pose', index: i, alpha: 1 - u / FADE }, frame(u / FADE)];
    else if (u > 1 - FADE) layers = [frame((1 - u) / FADE), { kind: 'pose', index: i + 1, alpha: 1 - (1 - u) / FADE }];
    else layers = [frame(1)];
  } else if (w <= 0) layers = [{ kind: 'pose', index: i, alpha: 1 }];
  else if (w >= 1) layers = [{ kind: 'pose', index: i + 1, alpha: 1 }];
  else layers = [{ kind: 'pose', index: i, alpha: 1 - w }, { kind: 'pose', index: i + 1, alpha: w }];
  return { x, floor, fh, ground, inside, head: floor - reach * fh, box: bodyBox(x, floor, fh), layers };
}

/** Which moves should be loading at p: each one shortly before its chapter. */
export const movesToLoad = (p) => [0, 1, 2, 3].filter((m) => m <= p + 0.75);

/** True when the scene can't keep up: median frame time over 40 ms (under 25 a second), first 10 frames ignored. */
export function tooSlow(deltasMs) {
  const d = deltasMs.slice(10).sort((a, b) => a - b);
  if (d.length < 60) return false;
  const mid = d.length / 2;
  const median = d.length % 2 ? d[Math.floor(mid)] : (d[mid - 1] + d[mid]) / 2;
  return median > 40;
}

/**
 * True when the screen is too short for the scene: the opening's words alone would fill it. Phones need 720 px of
 * height (a phone's full height, toolbars hidden), wider screens 560 px; shorter ones keep the still page.
 */
export const tooSmall = (W, H) => (W <= 900 ? H < 720 : H < 560);

/** 'off': the still page. 'on': the scene without the speed test (?scene=on). 'auto': the scene, watched for speed. */
export function sceneMode({ reducedMotion, webgl, saveData, param, small }) {
  if (reducedMotion || !webgl || small) return 'off';
  if (param === 'off') return 'off';
  if (param === 'on') return 'on';
  if (saveData) return 'off';
  return 'auto';
}
