// Vectora — modèle 3D simplifié du drone de levage (vue illustrative, pas un plan constructeur)
import {
  Scene, PerspectiveCamera, WebGLRenderer, Group, Mesh, BoxGeometry, CylinderGeometry,
  SphereGeometry, TorusGeometry, CircleGeometry, PlaneGeometry, MeshStandardMaterial,
  MeshBasicMaterial, HemisphereLight, DirectionalLight, AmbientLight, CanvasTexture,
  Vector3, SRGBColorSpace, ACESFilmicToneMapping, DoubleSide, MathUtils
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

function build(container) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(5.2, 2.6, 5.2);

  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  container.appendChild(renderer.domElement);
  renderer.domElement.setAttribute('aria-hidden', 'true');

  // Lumières
  scene.add(new HemisphereLight(0xdfe9f2, 0x1c3a4f, 1.5));
  scene.add(new AmbientLight(0xffffff, 0.25));
  const key = new DirectionalLight(0xffffff, 2.4); key.position.set(4, 6, 3); scene.add(key);
  const rim = new DirectionalLight(0xff9a3d, 1.1); rim.position.set(-5, 2, -4); scene.add(rim);

  // Matériaux
  const carbon = new MeshStandardMaterial({ color: 0x34444f, roughness: 0.4, metalness: 0.4 });
  const alu = new MeshStandardMaterial({ color: 0xb8c2cb, roughness: 0.3, metalness: 0.85 });
  const shell = new MeshStandardMaterial({ color: 0x3a4a57, roughness: 0.5, metalness: 0.25 });
  const orange = new MeshStandardMaterial({ color: 0xff9a3d, roughness: 0.4, metalness: 0.2, emissive: 0x5a2600, emissiveIntensity: 0.25 });
  const blade = new MeshStandardMaterial({ color: 0x10171e, roughness: 0.5, metalness: 0.1 });
  const disc = new MeshBasicMaterial({ color: 0xc3ced8, transparent: true, opacity: 0.07, side: DoubleSide, depthWrite: false });

  const drone = new Group();
  scene.add(drone);

  // Châssis central
  const plateTop = new Mesh(new BoxGeometry(0.78, 0.035, 0.78), carbon); plateTop.position.y = 1.32; drone.add(plateTop);
  const plateBot = new Mesh(new BoxGeometry(0.78, 0.035, 0.78), carbon); plateBot.position.y = 1.12; drone.add(plateBot);
  for (const [x, z] of [[-0.34, -0.34], [0.34, -0.34], [-0.34, 0.34], [0.34, 0.34]]) {
    const post = new Mesh(new CylinderGeometry(0.02, 0.02, 0.2, 10), alu); post.position.set(x, 1.22, z); drone.add(post);
  }
  const battery = new Mesh(new BoxGeometry(0.5, 0.24, 0.34), shell); battery.position.y = 1.46; drone.add(battery);
  const stripe = new Mesh(new BoxGeometry(0.505, 0.03, 0.345), orange); stripe.position.y = 1.5; drone.add(stripe);
  const avionics = new Mesh(new BoxGeometry(0.4, 0.16, 0.4), shell); avionics.position.y = 1.02; drone.add(avionics);
  const gps = new Mesh(new CylinderGeometry(0.008, 0.008, 0.28, 6), alu); gps.position.set(0, 1.72, -0.1); drone.add(gps);
  const gpsCap = new Mesh(new CylinderGeometry(0.06, 0.06, 0.025, 20), shell); gpsCap.position.set(0, 1.86, -0.1); drone.add(gpsCap);

  // Bras + moteurs coaxiaux (4 bras, 8 hélices)
  const ARM = 1.55;           // centre -> axe moteur (envergure ≈ 3,9 m hélices comprises)
  const PROP_R = 0.62;
  const rotors = [];
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2;
    const dir = new Vector3(Math.cos(a), 0, Math.sin(a));
    const arm = new Mesh(new CylinderGeometry(0.035, 0.035, ARM, 14), carbon);
    arm.rotation.z = Math.PI / 2; arm.rotation.y = -a;
    arm.position.copy(dir.clone().multiplyScalar(ARM / 2 + 0.1)).setY(1.22);
    drone.add(arm);
    const clamp = new Mesh(new CylinderGeometry(0.055, 0.055, 0.09, 14), alu);
    clamp.rotation.copy(arm.rotation); clamp.position.copy(dir.clone().multiplyScalar(0.44)).setY(1.22); drone.add(clamp);

    const hub = dir.clone().multiplyScalar(ARM + 0.1).setY(1.22);
    const mount = new Mesh(new CylinderGeometry(0.035, 0.035, 0.34, 12), carbon); mount.position.copy(hub); drone.add(mount);
    for (const s of [1, -1]) {
      const motor = new Mesh(new CylinderGeometry(0.1, 0.1, 0.09, 24), alu);
      motor.position.copy(hub).setY(1.22 + s * 0.22); drone.add(motor);
      const cap = new Mesh(new CylinderGeometry(0.06, 0.07, 0.03, 20), orange);
      cap.position.copy(hub).setY(1.22 + s * 0.28); drone.add(cap);
      const rotor = new Group(); rotor.position.copy(hub).setY(1.22 + s * 0.3);
      for (const b of [0, Math.PI]) {
        const bl = new Mesh(new BoxGeometry(PROP_R, 0.012, 0.075), blade);
        bl.position.x = Math.cos(b) * PROP_R / 2; bl.position.z = Math.sin(b) * PROP_R / 2;
        bl.rotation.y = -b; bl.rotation.x = s * 0.12;
        rotor.add(bl);
      }
      const d = new Mesh(new CircleGeometry(PROP_R, 48), disc); d.rotation.x = -Math.PI / 2; rotor.add(d);
      rotor.userData.dir = (i % 2 === 0 ? 1 : -1) * s;
      drone.add(rotor); rotors.push(rotor);
    }
  }

  // Train d'atterrissage (4 jambes hautes)
  for (const [x, z] of [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]]) {
    const leg = new Mesh(new CylinderGeometry(0.022, 0.022, 1.1, 10), carbon); leg.position.set(x, 0.57, z); drone.add(leg);
    const foot = new Mesh(new SphereGeometry(0.04, 12, 10), shell); foot.position.set(x, 0.03, z); drone.add(foot);
    const knuckle = new Mesh(new BoxGeometry(0.07, 0.05, 0.07), alu); knuckle.position.set(x, 1.11, z); drone.add(knuckle);
  }

  // Élingue + crochet
  const sling = new Group(); sling.position.set(0, 0.94, 0); drone.add(sling);
  const cable = new Mesh(new CylinderGeometry(0.006, 0.006, 1.6, 6), new MeshStandardMaterial({ color: 0x8a96a1, roughness: 0.6 }));
  cable.position.y = -0.8; sling.add(cable);
  const hookBody = new Mesh(new BoxGeometry(0.09, 0.14, 0.06), orange); hookBody.position.y = -1.66; sling.add(hookBody);
  const hook = new Mesh(new TorusGeometry(0.06, 0.016, 10, 24, Math.PI * 1.5), alu); hook.position.y = -1.79; hook.rotation.z = Math.PI / 4; sling.add(hook);
  sling.position.y = 0.94; drone.position.y = 0.55; // le drone « vole »

  // Ombre au sol (dégradé radial)
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); const rg = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  rg.addColorStop(0, 'rgba(0,0,0,0.45)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(0, 0, 256, 256);
  const shadow = new Mesh(new PlaneGeometry(4.2, 4.2), new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = -0.6; scene.add(shadow);

  // Contrôles
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1.05, 0);
  controls.enableZoom = false; controls.enablePan = false; controls.enableDamping = true;
  controls.minPolarAngle = 0.35; controls.maxPolarAngle = 1.75;
  controls.autoRotate = !reduce; controls.autoRotateSpeed = 1.2;
  controls.addEventListener('start', () => { controls.autoRotate = false; container.classList.add('is-touched'); });

  // Étiquettes ancrées en 3D
  const labels = [...container.querySelectorAll('[data-anchor]')].map(el => {
    const [x, y, z] = el.dataset.anchor.split(',').map(Number);
    return { el, p: new Vector3(x, y, z) };
  });
  const tmp = new Vector3();

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h, false); renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
    camera.aspect = w / h; camera.position.sub(controls.target).setLength(w < 520 ? 12 : 9.6).add(controls.target); camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container); resize();

  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(container);

  let t0 = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    if (!visible) { t0 = now; return; }
    const dt = Math.min((now - t0) / 1000, 0.05); t0 = now;
    const t = now / 1000;
    for (const r of rotors) r.rotation.y += r.userData.dir * dt * (reduce ? 0 : 22);
    if (!reduce) {
      drone.position.y = 0.55 + Math.sin(t * 1.3) * 0.04;
      sling.rotation.z = Math.sin(t * 0.9) * 0.05; sling.rotation.x = Math.cos(t * 0.7) * 0.04;
    }
    controls.update();
    renderer.render(scene, camera);
    const w = container.clientWidth, h = container.clientHeight;
    for (const l of labels) {
      tmp.copy(l.p); drone.localToWorld(tmp); tmp.project(camera);
      l.el.style.transform = `translate(${(tmp.x * 0.5 + 0.5) * w}px, ${(-tmp.y * 0.5 + 0.5) * h}px)`;
    }
  }
  requestAnimationFrame(loop);
  container.classList.add('is-ready');
}

function init() {
  const el = document.getElementById('dakota-3d');
  if (!el) return;
  try {
    const test = document.createElement('canvas');
    if (!(test.getContext('webgl2') || test.getContext('webgl'))) throw new Error('webgl');
  } catch { el.classList.add('no-webgl'); return; }
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); build(el); } }, { rootMargin: '300px' });
  io.observe(el);
}
init();
