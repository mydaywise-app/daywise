// The mascot, drawn on a 2D canvas over the orb: the original pose pictures at the stops, and (once a move's frames
// have loaded, Task 6) the clip's frames between them. A frame is 3:4 and he stands on a line 90% down it.
import { POSES, MOVES } from './timeline.js';

const load = (src) => new Promise((resolve) => {
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => resolve(img);
  img.onerror = () => resolve(null);
  img.src = src;
});

/** base: the URL of site/assets/; set: 'desk' or 'phone' (smaller frames). */
export function createMascot(canvas, base, set) {
  const ctx = canvas.getContext('2d');
  const poses = [];
  const loaded = [false, false, false, false];
  const frames = [[], [], [], []]; // each move's frames, filled as they load
  const asked = [false, false, false, false];
  // True once every pose is in; false when one could not load.
  const ready = Promise.all(POSES.map((name, k) => load(new URL(`moves/${set}/pose-${name}.webp`, base).href).then((img) => { poses[k] = img; })))
    .then(() => poses.every(Boolean));
  let W = 1, H = 1, DPR = 1;

  function drawFrame(img, x, floor, fh, alpha, rtl) {
    if (!img || alpha <= 0) return;
    const fw = fh * 0.75;
    ctx.save();
    ctx.globalAlpha *= alpha;
    if (rtl) { ctx.translate(x, 0); ctx.scale(-1, 1); ctx.translate(-x, 0); }
    ctx.drawImage(img, x - fw / 2, floor - fh * 0.9, fw, fh);
    ctx.restore();
  }

  return {
    ready,
    loaded,
    /** Loads and decodes all of move k's frames; loaded[k] turns true only when every one is ready. Never throws. */
    async loadMove(k) {
      if (asked[k]) return; // one try: if a frame fails, the two stills stand in for the move
      asked[k] = true;
      const { dir, frames: n } = MOVES[k];
      try {
        frames[k] = await Promise.all(Array.from({ length: n }, (_, i) => {
          const img = new Image();
          img.src = new URL(`moves/${set}/${dir}/${String(i + 1).padStart(2, '0')}.webp`, base).href;
          return img.decode().then(() => img);
        }));
        loaded[k] = true;
      } catch {
        frames[k] = [];
      }
    },
    resize(w, h, dpr) {
      W = w; H = h; DPR = dpr;
      canvas.width = Math.round(W * DPR);
      canvas.height = Math.round(H * DPR);
    },
    /** m: a mascotAt result; o: the orb (for the glass); ride: how far up he floats with the orb, in pixels. */
    draw(m, rtl, ride, o) {
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const { x, fh } = m, floor = m.floor - ride;
      if (m.ground > 0.02) { // a soft contact shadow, squashed into an ellipse
        ctx.save();
        ctx.globalAlpha = 0.22 * m.ground;
        const gr = ctx.createRadialGradient(x, m.floor, 0, x, m.floor, fh * 0.2);
        gr.addColorStop(0, 'rgba(60,52,40,1)');
        gr.addColorStop(1, 'rgba(60,52,40,0)');
        ctx.fillStyle = gr;
        ctx.setTransform(DPR, 0, 0, DPR * 0.22, 0, m.floor * DPR * 0.78);
        ctx.fillRect(x - fh * 0.2, m.floor - fh * 0.2, fh * 0.4, fh * 0.4);
        ctx.restore();
      }
      const inGlass = m.inside > 0.5, gy = o.cy - (o.bob || 0);
      ctx.save();
      if (inGlass) {
        ctx.beginPath();
        ctx.arc(o.cx, gy, o.r * 0.8, 0, Math.PI * 2);
        ctx.clip();
        ctx.globalAlpha = 0.94;
      }
      for (const l of m.layers) {
        const img = l.kind === 'pose' ? poses[l.index] : frames[l.move][l.index];
        drawFrame(img, x, floor, fh, l.alpha, rtl);
      }
      ctx.restore();
      if (inGlass) { // a touch of glass over him
        const hx = o.cx - o.r * 0.35 * (rtl ? -1 : 1), hy = gy - o.r * 0.4;
        const gl = ctx.createRadialGradient(hx, hy, 0, hx, hy, o.r * 0.9);
        gl.addColorStop(0, 'rgba(255,255,255,.28)');
        gl.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = gl;
        ctx.beginPath();
        ctx.arc(o.cx, gy, o.r * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    },
  };
}
