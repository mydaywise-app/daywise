// The flowing scene. After the page has loaded, the opening and the four chapters move onto one pinned stage:
// scrolling moves the orb, the app phone and the mascot between their places, and each chapter's words fade in
// at their stop. Without this script (or with reduced motion, no WebGL or data saver) the still page stays.
import {
  SECTIONS, SCREENS, SPOTS, SKIES, LAYOUT, layoutFor, progress, restScroll, chapterAt, chapterOfHash, placeAt, screensAt, textAt,
  clockAt, clockOpacity, mascotAt, movesToLoad, tooSlow, sceneMode, tooSmall, lerp,
} from './timeline.js';
import { createMascot } from './mascot.js';

const root = document.documentElement;
const rtl = root.dir === 'rtl';
const lang = root.lang === 'he' ? 'he' : 'en';
const assets = new URL('../', import.meta.url);
// A standing pose's body takes this share of its frame's height (pose-wave: 534 of 1112 pixels).
const BODY = 534 / 1112;

function webgl() {
  try {
    const c = document.createElement('canvas');
    const g = c.getContext('webgl2') || c.getContext('webgl');
    g?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(g);
  } catch {
    return false;
  }
}

/** The screen's full height with a phone's toolbars hidden (100lvh), where the browser knows it. */
function fullHeight() {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;top:0;width:0;height:100vh;height:100lvh;visibility:hidden';
  document.body.append(probe);
  const h = probe.offsetHeight;
  probe.remove();
  return h;
}

const mode = sceneMode({
  reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  webgl: webgl(),
  saveData: Boolean(navigator.connection?.saveData),
  param: new URLSearchParams(location.search).get('scene'),
  small: tooSmall(innerWidth, fullHeight()),
});

const jump = (top) => scrollTo({ top, behavior: 'instant' });
let fallBack = null; // set once the stage is built: puts the still page back

const css = () => new Promise((resolve, reject) => {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('../scene.css', import.meta.url).href;
  link.onload = resolve;
  link.onerror = reject;
  document.head.append(link);
});

/** Where the still opening shows the orb, the phone and the mascot, in pixels from the opening's top. */
function measureStill(top, STILL) {
  const base = top.getBoundingClientRect();
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, top: r.top - base.top, bottom: r.bottom - base.top, w: r.width, h: r.height };
  };
  const orb = box(top.querySelector('.figure .orb')), phone = box(top.querySelector('.hero-phone'));
  const mascot = box(top.querySelector('.figure .mascot'));
  return {
    orb: { cx: orb.x, cy: orb.top + (0.5 - STILL.below) * orb.w, r: STILL.r * orb.w },
    phone: { x: phone.x, y: (phone.top + phone.bottom) / 2, h: phone.h },
    mascot: { x: mascot.x, y: mascot.bottom, fh: mascot.h / BODY },
  };
}

/**
 * Where the reader is before the page changes: the chapter a link named, or the still chapter nearest the top of
 * the screen; past the five chapters, the first thing in view and how far down it is.
 */
function whereIsReader(sections) {
  const k = chapterOfHash(location.hash);
  if (k !== null) return { k };
  const head = document.querySelector('header.top')?.offsetHeight ?? 0;
  if (sections[4].getBoundingClientRect().bottom > head) {
    const gaps = sections.map((s) => Math.abs(s.getBoundingClientRect().top - head));
    return { k: gaps.indexOf(Math.min(...gaps)) };
  }
  const el = [...document.querySelectorAll('main > section, body > footer')].find((x) => !sections.includes(x) && x.getBoundingClientRect().bottom > head);
  return el ? { el, top: el.getBoundingClientRect().top } : { k: 4 };
}

async function start() {
  await css();
  const { createOrb, STILL } = await import('./orb.js');
  const sections = SECTIONS.map((id) => document.getElementById(id));
  const top = sections[0], heroPhone = top.querySelector('.hero-phone'), stillFigure = top.querySelector('.figure');
  const still = measureStill(top, STILL);
  const arrive = whereIsReader(sections);
  const labels = sections.slice(1).map((s) => s.querySelector('.clock')?.textContent.trim() ?? '');

  // Build the stage: one pinned box holding the canvases, the phone, the clock and the five chapters' words.
  const scene = document.createElement('div'), stage = document.createElement('div');
  scene.className = 'scene';
  stage.className = 'stage';
  scene.append(stage);
  top.before(scene);
  const canvas = (cls) => Object.assign(document.createElement('canvas'), { className: cls });
  const gl = canvas('scene-gl'), mk = canvas('scene-mascot');
  gl.setAttribute('aria-hidden', 'true');
  mk.setAttribute('aria-hidden', 'true');
  const clock = Object.assign(document.createElement('p'), { className: 'scene-clock' });
  clock.setAttribute('aria-hidden', 'true');
  stage.append(gl, mk, ...sections, clock);
  stage.append(heroPhone);
  for (const name of SCREENS.slice(1)) {
    heroPhone.append(Object.assign(new Image(300, 652), {
      src: new URL(`img/app-${name}-${lang}.webp`, assets).href, alt: '', decoding: 'async',
    }));
  }
  const screens = [...heroPhone.querySelectorAll('img')];
  stage.querySelectorAll('.pending').forEach((el) => el.classList.remove('pending'));
  stillFigure.classList.add('scene-still');
  root.classList.add('scene-on');

  let W = 0, H = 0, DPR = 1, layout = LAYOUT.desk, measured = true, start0 = null, menuBottom = 0;
  let cur = 0, target = 0, raf = 0, io = null, orbView = null, slow = mode === 'auto' ? [] : null;
  let arrived = false, stopped = false;
  const ac = new AbortController(), on = { signal: ac.signal };
  const menuHeight = () => document.querySelector('header.top')?.offsetHeight ?? 0;

  // Back to the still page (a slow device, lost 3D, a screen grown too short, or an error), keeping the reader's
  // place: the chapter they were on inside the scene, the same lines below it, or where they arrived.
  fallBack = () => {
    fallBack = () => {};
    stopped = true;
    let place = arrive;
    if (arrived) {
      const sceneEnd = sceneTop() + range();
      if (target < 4 || scrollY <= sceneEnd + 1) place = { k: Math.min(4, Math.max(0, Math.round(cur))) };
      else {
        const el = [...document.querySelectorAll('main > section, body > footer')]
          .find((x) => !sections.includes(x) && x.getBoundingClientRect().bottom > menuHeight());
        place = el ? { el, top: el.getBoundingClientRect().top } : { k: 4 };
      }
    }
    cancelAnimationFrame(raf);
    ac.abort();
    io?.disconnect();
    try { orbView?.dispose(); } catch { /* already gone with the lost context */ }
    stillFigure.prepend(heroPhone);
    screens.slice(1).forEach((img) => img.remove());
    [heroPhone, screens[0], ...sections].forEach((el) => el.removeAttribute('style'));
    sections.forEach((sec) => sec.classList.remove('text-end'));
    stillFigure.classList.remove('scene-still', 'scene-gone');
    scene.before(...sections);
    scene.remove();
    root.classList.remove('scene-on');
    root.classList.add('scene-off');
    delete window.DaywiseScene;
    if (place.k !== undefined) jump(sections[place.k].getBoundingClientRect().top + scrollY - menuHeight());
    else jump(scrollY + place.el.getBoundingClientRect().top - place.top);
    requestAnimationFrame(() => requestAnimationFrame(() => smooth(true)));
  };
  orbView = createOrb(gl, () => fallBack());
  const mascot = createMascot(mk, assets.href, innerWidth <= 900 ? 'phone' : 'desk');
  let posesReady = false;

  function size() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (w === W && h === H) return false; // a phone's toolbar coming and going doesn't change the stage
    if (W && w !== W) measured = false; // the still page's places only hold for the size it was measured at
    W = w; H = h; DPR = Math.min(devicePixelRatio || 1, 2);
    const L = layoutFor(W), unit = L.unit === 'w' ? W : H, mx = (x) => (rtl ? 1 - x : x);
    layout = L;
    if (measured) {
      const o = still.orb, ph = still.phone;
      layout = {
        ...L,
        orb: [{ x: mx(o.cx / W), y: o.cy / H, d: (2 * o.r) / unit }, ...L.orb.slice(1)],
        phone: [{ x: mx(ph.x / W), y: ph.y / H, h: ph.h / H }, ...L.phone.slice(1)],
      };
    }
    menuBottom = document.querySelector('header.top')?.offsetHeight ?? 0;
    stage.style.setProperty('--scene-top', `${menuBottom}px`);
    sections.forEach((s, k) => s.classList.toggle('text-end', layout.text[k] === 'end'));
    orbView.resize(W, H, DPR);
    mascot.resize(W, H, DPR);
    return true;
  }
  size();
  const phoneW = heroPhone.offsetWidth, phoneH = heroPhone.offsetHeight;

  function sceneTop() { return scene.getBoundingClientRect().top + scrollY; }
  function range() { return scene.offsetHeight - H; }
  // Arriving: go to the chapter the link named, or the one the reader was looking at; after the scene, stay put.
  if (arrive.k !== undefined) {
    if (arrive.k > 0 || scrollY > sceneTop()) jump(restScroll(arrive.k, sceneTop(), range()));
  } else jump(scrollY + arrive.el.getBoundingClientRect().top - arrive.top);
  cur = target = progress(scrollY, sceneTop(), range());
  arrived = true;
  let last = 0, t0 = null, drawn = false;
  let snap = null;

  function draw(p, now) {
    if (t0 === null) t0 = now;
    const { i, t, e } = chapterAt(p);
    const pl = placeAt(p, layout, W, H, rtl);
    const bob = Math.sin(((now - t0) / 1000) * 0.8) * pl.orb.r * 0.025;
    const o = { ...pl.orb, bob };
    orbView.draw(o, SKIES[i], SKIES[i + 1], e, now);

    const ph = pl.phone, s = ph.h / phoneH;
    heroPhone.style.transform = `translate(${ph.x - phoneW / 2}px, ${ph.y - phoneH / 2}px) scale(${s})`;
    screensAt(p).forEach((a, k) => { screens[k].style.opacity = a; });

    sections.forEach((sec, k) => {
      const tx = textAt(p, k), st = sec.style;
      st.opacity = tx.opacity;
      // Faded words stay readable to screen readers and find-in-page, as on the still page, but let clicks through.
      // The opening holds links, so a faded opening is hidden outright.
      if (k === 0) st.visibility = tx.opacity > 0.01 ? 'visible' : 'hidden';
      st.pointerEvents = tx.opacity > 0.5 ? '' : 'none';
      st.filter = tx.blur > 0.05 ? `blur(${tx.blur}px)` : 'none';
      const centred = k > 0 && layout.unit === 'h'; // on computers the words sit halfway down their side
      st.transform = centred ? `translateY(calc(-50% + ${tx.shift * 60}px))` : `translateY(${tx.shift * 40}px)`;
    });
    clock.textContent = clockAt(p, labels);
    clock.style.opacity = clockOpacity(p);
    clock.classList.toggle('text-end', layout.text[Math.round(p)] === 'end');

    const sm = still.mascot;
    const startSpot = measured ? { x: sm.x, y: sm.y, s: sm.fh / (2.58 * pl.orb.r), ground: 1 } : null;
    const m = mascotAt(p, pl.orb, W, rtl, mascot.loaded, startSpot, menuBottom + 8);
    const rides = (k) => (SPOTS[k] === 'top' || SPOTS[k] === 'inside' ? 1 : 0);
    mascot.draw(m, rtl, bob * lerp(rides(i), rides(i + 1), e), o);
    const shown = m.layers.filter((l) => l.alpha > 0); // 'blend': two pictures mixed
    snap = {
      p, W, H, orb: { cx: pl.orb.cx, cy: pl.orb.cy, r: pl.orb.r },
      phone: { left: ph.x - (phoneW * s) / 2, right: ph.x + (phoneW * s) / 2, top: ph.y - ph.h / 2, bottom: ph.y + ph.h / 2 },
      mascot: { ...m.box, head: m.head, source: shown.length > 1 ? 'blend' : shown[0].kind },
    };
    if (start0 === null) start0 = { p, stillOrb: still.orb, liveOrb: orbView.measure() };
    drawn = true;
  }

  function frame(now) {
    if (stopped) return;
    raf = requestAnimationFrame(frame);
    if (slow && last) { // the first 70 frames tell whether this device keeps up
      slow.push(now - last);
      if (slow.length >= 70) {
        const tooSlowHere = tooSlow(slow);
        slow = null;
        if (tooSlowHere) return fallBack();
      }
    }
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    target = progress(scrollY, sceneTop(), range());
    cur += (target - cur) * (1 - 0.88 ** (dt * 60));
    if (Math.abs(target - cur) < 1e-4) cur = target;
    movesToLoad(cur).forEach((k) => mascot.loadMove(k));
    try { draw(cur, now); } catch (e) { console.warn(e); fallBack(); }
  }

  addEventListener('resize', () => {
    // Whether the reader is inside the story comes from the last frame: the page's sizes have already changed.
    const inScene = target > 0 && target < 4, keep = cur;
    if (tooSmall(innerWidth, fullHeight())) { fallBack(); return; } // a phone turned sideways, or zoomed in
    if (!size() || !inScene) return;
    jump(restScroll(keep, sceneTop(), range())); // keep the reader at the same point of the story
    cur = target = keep;
  }, on);
  // Menu links to a chapter glide to its stop (the browser alone would jump into the pinned stage); other links on
  // the page glide to their place, as they do on the still page.
  const go = (k) => scrollTo({ top: restScroll(k, sceneTop(), range()), behavior: 'smooth' });
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href^="#"]'), id = a?.getAttribute('href').slice(1);
    if (!id || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const k = chapterOfHash(id), el = document.getElementById(id);
    if (k === null && !el) return;
    e.preventDefault();
    if (k !== null) go(k);
    else el.scrollIntoView({ behavior: 'smooth' });
    if (location.hash !== `#${id}`) history.pushState(null, '', `#${id}`);
    // As following a link does on the still page: the keyboard and screen readers go on from the place it named.
    const to = k !== null ? sections[k] : el;
    if (!to.hasAttribute('tabindex')) to.setAttribute('tabindex', '-1');
    to.focus({ preventScroll: true });
  }, on);
  addEventListener('popstate', () => {
    const k = chapterOfHash(location.hash);
    if (k !== null) go(k);
  }, on);
  // Only draw while the stage is on screen; leaving it, the story is at its end (or start).
  io = new IntersectionObserver(([en]) => {
    if (stopped) return;
    cancelAnimationFrame(raf);
    last = 0;
    if (en.isIntersecting) raf = requestAnimationFrame(frame);
    else cur = target = progress(scrollY, sceneTop(), range());
  });
  io.observe(scene);
  draw(cur, performance.now());
  // The still pictures fade once the live mascot can be drawn; if his poses can't load, the still page comes back.
  mascot.ready.then((ok) => {
    if (stopped) return;
    if (!ok) { fallBack(); return; }
    posesReady = true;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      stillFigure.classList.add('scene-gone');
      setTimeout(() => stillFigure.classList.remove('scene-still', 'scene-gone'), 600);
    }));
  });

  window.DaywiseScene = {
    snapshot: () => ({
      mode, settled: drawn && posesReady && cur === target, loaded: [...mascot.loaded], start: start0, ...snap,
    }),
    scrollFor: (p) => Math.round(restScroll(p, sceneTop(), range())),
  };
}

// The scene moves the page itself. With the page's smooth scrolling on, the browser's own glide to a linked
// chapter would start after the scene's jump and carry the reader past it, so scrolling is instant while the scene
// may run (the scene glides its links itself), and smooth again once the still page is back.
const smooth = (on) => (on ? root.style.removeProperty('scroll-behavior') : root.style.setProperty('scroll-behavior', 'auto'));

if (mode !== 'off') {
  smooth(false);
  const go = () => start().catch((e) => {
    console.warn(e);
    if (fallBack) fallBack();
    else { // failed before the page changed: nothing to put back
      root.classList.add('scene-off');
      smooth(true);
    }
  });
  if (document.readyState === 'complete') go();
  else addEventListener('load', go, { once: true });
}
