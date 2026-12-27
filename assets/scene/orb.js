// The live orb: the same glass, sky and stars as the still orb pictures (landing/tools/orb.html), with the same
// camera. Each frame the camera's view is scaled and shifted so the orb lands at the asked place on the screen,
// which makes the live orb at the opening match the still picture it replaces.
import * as THREE from '../vendor/three.module.min.js';
import { RoomEnvironment } from '../vendor/RoomEnvironment.js';

// The still pictures' framing: a 32° camera 9 away, the orb (radius 1.9) 0.25 above the middle of the picture.
const FOV = 32, DIST = 9, SIZE = 1.9, LIFT = 0.25;
const HALF = DIST * Math.tan((FOV / 2) * Math.PI / 180); // half the picture's height, in world units
/** The orb's radius and the picture's middle, as shares of a still orb picture's side. */
export const STILL = { r: SIZE / (2 * HALF), below: LIFT / (2 * HALF) };

export function createOrb(canvas, onLost) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(getComputedStyle(document.body).backgroundColor);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  const cam = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  cam.position.set(0, 0, DIST);

  const orb = new THREE.Group();
  scene.add(orb);
  orb.add(new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), new THREE.MeshPhysicalMaterial({
    color: '#ffffff', transmission: 1, thickness: 0.45, roughness: 0.02, ior: 1.3, clearcoat: 1,
    clearcoatRoughness: 0.04, specularIntensity: 1, envMapIntensity: 1.1,
  })));
  const coreMat = new THREE.ShaderMaterial({
    uniforms: { top: { value: new THREE.Color() }, bot: { value: new THREE.Color() }, glow: { value: 1 } },
    vertexShader: 'varying vec3 vN;varying vec3 vP;varying float vY;void main(){vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);vP=mv.xyz;vY=position.y;gl_Position=projectionMatrix*mv;}',
    fragmentShader: 'uniform vec3 top;uniform vec3 bot;uniform float glow;varying vec3 vN;varying vec3 vP;varying float vY;void main(){float h=clamp(vY*.75+.55,0.,1.);vec3 c=mix(bot,top,smoothstep(0.,1.,h));float f=pow(max(dot(normalize(-vP),vN),0.),1.4);c=mix(c*.82,min(c+vec3(.16)*glow,vec3(1.)),f);gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}',
  });
  orb.add(new THREE.Mesh(new THREE.SphereGeometry(0.8, 96, 64), coreMat));
  // Stars: the same seeded scatter as the still pictures.
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const stars = [];
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.03 + rand() * 0.03, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    const r = 0.55 + rand() * 0.3, a = rand() * 6.28, y = (rand() - 0.5) * 1.1, rr = 0.83 + (r - 0.55) * 0.35;
    m.position.set(Math.cos(a) * rr * 0.95, y * 0.8, Math.sin(a) * rr * 0.95);
    orb.add(m);
    stars.push(m);
  }
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d'), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  [[0, 'rgba(60,52,40,.28)'], [0.6, 'rgba(60,52,40,.06)'], [1, 'rgba(60,52,40,0)']].forEach(([o, col]) => gr.addColorStop(o, col));
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
  const shadowTex = new THREE.CanvasTexture(c);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.7), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  scene.add(shadow);
  orb.scale.setScalar(SIZE);
  shadow.position.set(0, LIFT - 1.28 * SIZE, -0.6);
  shadow.scale.setScalar(SIZE);
  shadow.rotation.x = -1.25;

  const ca = new THREE.Color(), cb = new THREE.Color(), v = new THREE.Vector3();
  let W = 1, H = 1, t0 = null;
  const lost = (e) => { e.preventDefault(); onLost(); };
  canvas.addEventListener('webglcontextlost', lost);

  /** Where the orb (without its float) is on the screen after the last draw, from the camera itself. */
  function measure() {
    const at = (y) => {
      v.set(0, y, 0).project(cam);
      return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H };
    };
    const mid = at(LIFT), top = at(LIFT + SIZE);
    return { cx: mid.x, cy: mid.y, r: Math.hypot(top.x - mid.x, top.y - mid.y) };
  }

  return {
    measure,
    resize(w, h, dpr) {
      W = w; H = h;
      renderer.setPixelRatio(dpr);
      renderer.setSize(W, H, false);
    },
    /** o: centre and radius in pixels (bob: its float, in pixels, up); sky A → B by e; now: ms. */
    draw(o, skyA, skyB, e, now) {
      if (t0 === null) t0 = now;
      // A still picture of side q would show this orb at this size: point the camera as that picture's was.
      const q = o.r / STILL.r;
      cam.fov = (2 * Math.atan(Math.tan((FOV / 2) * Math.PI / 180) * H / q) * 180) / Math.PI;
      cam.aspect = W / H;
      cam.setViewOffset(W, H, W / 2 - o.cx, H / 2 - (o.cy + STILL.below * q), W, H);
      orb.position.y = LIFT + ((o.bob || 0) * SIZE) / o.r;
      orb.rotation.y = 0.6 + ((now - t0) / 1000) * 0.12;
      coreMat.uniforms.top.value.copy(ca.set(skyA[0]).lerp(cb.set(skyB[0]), e));
      coreMat.uniforms.bot.value.copy(ca.set(skyA[1]).lerp(cb.set(skyB[1]), e));
      coreMat.uniforms.glow.value = skyA[2] + (skyB[2] - skyA[2]) * e;
      const night = skyA[3] + (skyB[3] - skyA[3]) * e;
      stars.forEach((m) => m.scale.setScalar(0.2 + night * 0.45));
      renderer.render(scene, cam);
    },
    dispose() {
      canvas.removeEventListener('webglcontextlost', lost);
      scene.traverse((x) => { x.geometry?.dispose(); x.material?.dispose(); });
      shadowTex.dispose();
      scene.environment?.dispose();
      renderer.dispose();
    },
  };
}
