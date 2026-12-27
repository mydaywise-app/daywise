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
  // A spare canvas for cross-fades: the still and the clip frame are summed there ('lighter'), so where both are
  // solid he stays solid. Drawn straight onto the scene, two see-through layers let the orb show through him.
  const mix = document.createElement('canvas'), mctx = mix.getContext('2d');
  const poses = [];
  const loaded = [false, false, false, false];
  const frames = [[], [], [], []]; // each move's frames, filled as they load
  const asked = [false, false, false, false];
  // True once every pose is in; false when one could not load.
  const ready = Promise.all(POSES.map((name, k) => load(new URL(`moves/${set}/pose-${name}.webp`, base).href).then((img) => { poses[k] = img; })))
    .then(() => poses.every(Boolean));
  let W = 1, H = 1, DPR = 1;

  function drawFrame(c, img, x, floor, fh, alpha, rtl) {
    const fw = fh * 0.75;
    c.save();
    c.globalAlpha *= alpha;
    if (rtl) { c.translate(x, 0); c.scale(-1, 1); c.translate(-x, 0); }
    c.drawImage(img, x - fw / 2, floor - fh * 0.9, fw, fh);
    c.restore();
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
      mix.width = canvas.width;
      mix.height = canvas.height;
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
      const shown = m.layers.map((l) => [l.kind === 'pose' ? poses[l.index] : frames[l.move][l.index], l.alpha]).filter(([img, a]) => img && a > 0);
      if (shown.length < 2) for (const [img, a] of shown) drawFrame(ctx, img, x, floor, fh, a, rtl);
      else { // a cross-fade: sum the two on the spare canvas, then lay the result on the scene in one piece
        mctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        mctx.clearRect(0, 0, W, H);
        shown.forEach(([img, a], n) => {
          mctx.globalCompositeOperation = n ? 'lighter' : 'source-over';
          drawFrame(mctx, img, x, floor, fh, a, rtl);
        });
        mctx.globalCompositeOperation = 'source-over';
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(mix, 0, 0);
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
