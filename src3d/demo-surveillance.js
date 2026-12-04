// Vectora — démo 3D interactive de la surveillance par drone autonome (maquette stylisée, illustrative)
import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const C = { navy: 0x0b1f2a, orange: 0xff9a3d, red: 0xff4d4d, green: 0x3ddc84, white: 0xf2f5f7 };
const V = (x, y, z) => new T.Vector3(x, y, z);
const dedupe = pts => pts.filter((p, i) => i === 0 || p.distanceTo(pts[i - 1]) > 0.05);
const path = pts => { const d = dedupe(pts); if (d.length < 2) d.push(d[0].clone().add(new T.Vector3(0, 0.001, 0))); return new T.CatmullRomCurve3(d, false, 'catmullrom', 0.3); };
const ease = k => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

// ---------------------------------------------------------------- styles
const CSS = `
.dsv{position:relative;font-family:Montserrat,system-ui,sans-serif;color:#fff;background:#071620;border-radius:14px;overflow:hidden;user-select:none}
.dsv *{box-sizing:border-box}
.dsv-top{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;padding:14px 16px;background:#0B1F2A;border-bottom:1px solid rgba(255,255,255,.08)}
.dsv-tabs{display:flex;flex-wrap:wrap;gap:6px}
.dsv button{font:inherit;cursor:pointer}
.dsv-tab{background:transparent;color:#C3CED8;border:1px solid rgba(255,255,255,.18);border-radius:999px;padding:8px 14px;font-size:13px;font-weight:600}
.dsv-tab[aria-pressed=true]{background:#FF9A3D;border-color:#FF9A3D;color:#0B1F2A}
.dsv-actions{display:flex;gap:8px;align-items:center}
.dsv-auto,.dsv-full{background:transparent;color:#fff;border:1px solid rgba(255,255,255,.3);border-radius:8px;padding:8px 12px;font-size:13px;font-weight:600;text-decoration:none;display:inline-flex;gap:6px;align-items:center}
.dsv-auto[aria-pressed=true]{background:rgba(255,154,61,.15);border-color:#FF9A3D;color:#FF9A3D}
.dsv-stage{position:relative;height:620px;cursor:grab;touch-action:pan-y}
.dsv-stage:active{cursor:grabbing}
.dsv-stage>canvas{position:absolute;inset:0;display:block;width:100%;height:100%}
.dsv-step{position:absolute;left:16px;bottom:16px;width:min(380px,calc(100% - 32px));background:rgba(11,31,42,.9);border:1px solid rgba(255,255,255,.1);border-radius:12px;padding:18px 18px 14px;backdrop-filter:blur(6px)}
.dsv-count{font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#FF9A3D;margin:0 0 6px}
.dsv-title{font-size:20px;font-weight:700;margin:0 0 6px;line-height:1.25}
.dsv-text{font-size:14px;line-height:1.55;color:#C3CED8;margin:0;min-height:44px}
.dsv-nav{display:flex;align-items:center;gap:8px;margin-top:14px}
.dsv-dots{display:flex;gap:5px;flex:1;min-width:0;overflow:hidden}
.dsv-dots i{width:18px;height:4px;border-radius:2px;background:rgba(255,255,255,.18)}
.dsv-dots i.on{background:#FF9A3D}
.dsv-prev,.dsv-next{border:0;border-radius:8px;padding:9px 14px;font-size:13px;font-weight:700;white-space:nowrap}
.dsv-prev{background:rgba(255,255,255,.08);color:#fff}
.dsv-next{background:#FF9A3D;color:#0B1F2A}
.dsv-prev:disabled{opacity:.35;cursor:default}
.dsv-pip{position:absolute;top:16px;right:16px;border:1px solid rgba(255,255,255,.35);border-radius:10px;pointer-events:none;opacity:0;transition:opacity .4s}
.dsv-pip.on{opacity:1}
.dsv-pip-head{position:absolute;left:0;right:0;top:0;display:flex;justify-content:space-between;gap:8px;padding:6px 9px;font-size:11px;font-weight:700;letter-spacing:.04em;background:linear-gradient(rgba(0,0,0,.65),rgba(0,0,0,0));border-radius:10px 10px 0 0}
.dsv-live{color:#FF6B6B}
.dsv-live::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:#FF4D4D;margin-right:5px;animation:dsvb 1s infinite}
@keyframes dsvb{50%{opacity:.2}}
.dsv-pip.poste{border:2px solid #FF9A3D}
.dsv-pip-foot{position:absolute;left:0;right:0;bottom:-34px;display:none;justify-content:space-between;align-items:center;font-size:11px;color:#C3CED8}
.dsv-pip.poste .dsv-pip-foot{display:flex}
.dsv-pip-foot b{background:#FF4D4D;color:#fff;border-radius:6px;padding:5px 9px;font-size:11px}
.dsv-phone{position:absolute;right:16px;bottom:16px;width:190px;background:#0d1117;border:6px solid #1f2933;border-radius:26px;padding:22px 10px 14px;box-shadow:0 18px 40px rgba(0,0,0,.45);opacity:0;transform:translateY(16px);transition:opacity .4s,transform .4s;pointer-events:none}
.dsv-phone.on{opacity:1;transform:none}
.dsv-phone::before{content:"";position:absolute;top:8px;left:50%;width:48px;height:5px;margin-left:-24px;border-radius:3px;background:#1f2933}
.dsv-notif{background:#fff;color:#0B1F2A;border-radius:12px;padding:9px 10px 10px}
.dsv-notif small{display:flex;align-items:center;gap:6px;font-size:10px;font-weight:700;color:#5C6B78;margin-bottom:4px}
.dsv-notif small i{width:14px;height:14px;border-radius:4px;background:#0B1F2A;display:inline-block;position:relative}
.dsv-notif small i::after{content:"";position:absolute;inset:4px;border-radius:1px;background:#FF9A3D}
.dsv-notif strong{display:block;font-size:12.5px;line-height:1.3;margin-bottom:3px}
.dsv-notif span{display:block;font-size:11px;line-height:1.35;color:#3D4C59}
.dsv-notif canvas{display:block;width:100%;height:auto;margin-top:8px;border-radius:6px;background:#111}
.dsv-badge{position:absolute;left:50%;top:16px;transform:translateX(-50%);background:rgba(11,31,42,.85);border:1px solid rgba(255,255,255,.12);border-radius:999px;padding:6px 14px;font-size:12px;font-weight:600;color:#C3CED8;pointer-events:none;white-space:nowrap}
.dsv-note{position:absolute;right:16px;bottom:4px;font-size:10px;color:rgba(255,255,255,.35);pointer-events:none}
@media (max-width:760px){
 .dsv-stage{height:440px}
 .dsv-step{position:static;width:auto;border-radius:0;border:0;border-top:1px solid rgba(255,255,255,.08)}
 .dsv-phone{width:132px;padding:16px 7px 9px;border-width:4px;border-radius:18px;right:10px;bottom:10px}
 .dsv-notif strong{font-size:11px}.dsv-notif span{display:none}
 .dsv-badge{display:none}
 .dsv-pip{top:10px;right:10px}
 .dsv-top{padding:10px 10px;gap:8px}
 .dsv-tabs{flex-wrap:nowrap;overflow-x:auto;width:100%;scrollbar-width:none}
 .dsv-tab{padding:7px 11px;font-size:12px;white-space:nowrap}
 .dsv-auto,.dsv-full{padding:6px 10px;font-size:12px}
 .dsv-pip-head{font-size:9px;padding:4px 6px}
 .dsv-pip-foot{display:none!important}
 .dsv-step{padding:16px 14px 14px}
}
.dsv-full-page .dsv{border-radius:0;height:100vh;display:flex;flex-direction:column}
.dsv-full-page .dsv-stage{flex:1;height:auto}
`;

// ---------------------------------------------------------------- scénarios (textes validés le 04/12/2026)
const SCENARIOS = [
  { id: 'intrusion', nom: 'Intrusion de nuit', nuit: true, steps: [
    { t: 'Le site dort', p: 'Nuit, week-end : personne sur place. La station Vectora veille.', badge: '03:41 · site fermé', cam: [[40, 30, 46], [0, 2, 0]] },
    { t: 'Alarme au portail', p: 'Votre alarme existante se déclenche et prévient la station.', badge: '03:42 · alarme portail', cam: [[10, 11, 36], [-1, 1, 14]] },
    { t: 'Décollage automatique', p: 'Le drone décolle seul, sans pilote sur place.', badge: '03:42 · décollage', cam: [[20, 15, 4], [8.2, 9, -9.5]] },
    { t: 'Vue thermique', p: 'De nuit, la caméra thermique repère la présence humaine.', pip: 'thermal', poste: true, cam: [[12, 24, 32], [-8, 3, 4]] },
    { t: 'Levée de doute', p: "L'intrusion est confirmée en quelques minutes, images à l'appui.", pip: 'thermal', cam: [[-2, 16, 20], [-17, 2, -1]] },
    { t: 'Dissuasion à distance', p: "Projecteur et haut-parleur : le drone éclaire l'intrus et lui demande de quitter le site.", badge: 'Message diffusé : « Site sous surveillance, quittez les lieux »', pip: 'thermal', cam: [[-2, 12, 20], [-16, 6, 0]] },
    { t: 'Alerte envoyée', p: "L'alerte part vers vous, votre télésurveillance et Vectora, avec les images.", pip: 'thermal', poste: true, phone: ['Intrusion confirmée', 'Zone stockage · images du drone jointes'], cam: [[-2, 16, 20], [-17, 2, -1]] },
    { t: 'Suivi en direct', p: 'Un télépilote Vectora peut reprendre la main à distance et suivre la scène.', pip: 'thermal', poste: true, cam: [[14, 18, 34], [-4, 2, 10]] },
    { t: 'Retour et recharge', p: 'Retour automatique, batterie changée en 25 s : la station est de nouveau prête.', phone: ["Rapport d'intervention disponible", '03:58 · intrusion zone stockage'], cam: [[20, 15, 4], [8.2, 8.5, -9.5]] },
  ] },
  { id: 'feu', nom: 'Départ de feu', nuit: true, steps: [
    { t: 'Ronde de nuit', p: 'Le drone suit son circuit, comme chaque nuit.', badge: '01:15 · ronde en cours', cam: [[50, 26, 30], [26, 2, 0]] },
    { t: 'Point chaud détecté', p: "La caméra thermique repère une chaleur anormale, invisible à l'œil nu.", pip: 'thermal', cam: [[44, 18, 18], [27, 1, 3]] },
    { t: 'Vérification', p: 'Le drone va voir de plus près : fumée, flamme, ou fausse alerte ?', pip: 'normal', poste: true, cam: [[40, 12, 14], [27, 2, 3]] },
    { t: 'Départ de feu confirmé', p: 'Le départ de feu est confirmé en quelques minutes.', pip: 'thermal', cam: [[40, 12, 14], [27, 2, 3]] },
    { t: 'Alerte immédiate', p: 'Vous, votre télésurveillance et Vectora recevez l’alerte et la position exacte.', pip: 'thermal', poste: true, phone: ['Départ de feu', 'Zone solaire, rangée 6 · position jointe'], cam: [[42, 16, 22], [26, 2, 4]] },
    { t: 'Guidage des secours', p: "Le drone montre l'accès le plus rapide et l'évolution du feu.", pip: 'normal', poste: true, cam: [[30, 40, 44], [12, 0, 8]] },
    { t: 'Relais sans interruption', p: 'Batterie changée en 25 s : le drone repart surveiller la zone.', cam: [[24, 16, 8], [12, 6, -6]] },
  ] },
  { id: 'ronde', nom: 'Ronde programmée', nuit: true, steps: [
    { t: 'Votre ronde, votre circuit', p: "Le circuit et ses horaires sont définis avec vous lors de l'étude de site.", badge: 'Circuit de nuit · 5 points de contrôle', cam: [[30, 48, 48], [-6, 0, 2]] },
    { t: "Départ à l'heure prévue", p: "La ronde part toute seule, à l'heure programmée.", badge: '22:00 · départ de ronde', cam: [[20, 15, 4], [8.2, 9, -9.5]] },
    { t: 'Points de contrôle', p: 'À chaque point, le drone filme et enregistre une image horodatée.', pip: 'thermal', cam: [[26, 44, 46], [-8, 0, 2]] },
    { t: 'Rien à signaler', p: "L'IA analyse les images et ne remonte que les vraies anomalies.", pip: 'thermal', cam: [[-6, 14, 24], [-20, 1, 10]] },
    { t: 'Retour à la station', p: 'La station recharge le drone pour la ronde suivante.', cam: [[20, 15, 4], [8.2, 8.5, -9.5]] },
    { t: 'Le rapport du matin', p: 'Chaque matin, le rapport de la nuit vous est envoyé.', badge: '07:00 · rapport envoyé', phone: ['Rapport de la nuit', '3 rondes · 5 points contrôlés · 0 anomalie'], cam: [[40, 30, 46], [0, 2, 0]] },
  ] },
  { id: 'technique', nom: 'Alarme technique', nuit: false, steps: [
    { t: 'Capteur déclenché', p: 'Porte de local, clôture, niveau d’eau : vos capteurs peuvent déclencher le drone.', badge: 'Dimanche 15:20 · capteur local technique', cam: [[30, 10, 6], [16.4, 1.5, -8]] },
    { t: 'Le drone part vérifier', p: "Il est sur place avant qu'une personne ait pris sa voiture.", cam: [[30, 16, 8], [13, 5, -8]] },
    { t: 'Ce que voit le drone', p: 'Porte fermée, aucune présence : le vent a fait bouger le portail voisin.', pip: 'normal', poste: true, cam: [[28, 9, 0], [16.4, 2, -12]] },
    { t: 'Fausse alerte levée', p: "Doute levé à distance : pas de déplacement d'astreinte.", pip: 'normal', phone: ['Alarme local technique', 'Fausse alerte · images jointes'], cam: [[30, 12, 6], [16.4, 1.5, -9]] },
    { t: 'Retour à la station', p: 'La station est prête pour la prochaine alarme.', cam: [[20, 15, 4], [8.2, 8.5, -9.5]] },
  ] },
];

// ---------------------------------------------------------------- outils
function canvasTex(draw, w = 128, h = 128) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
const glowTex = (rgb) => canvasTex((g, w) => { const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); r.addColorStop(0, `rgba(${rgb},1)`); r.addColorStop(0.35, `rgba(${rgb},.45)`); r.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = r; g.fillRect(0, 0, w, w); });
const numTex = (n, color) => canvasTex((g, w) => { g.fillStyle = color; g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 4, 0, 7); g.fill(); g.fillStyle = '#0B1F2A'; g.font = '700 70px Montserrat, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), w / 2, w / 2 + 4); });

// ---------------------------------------------------------------- monde
function buildWorld(scene) {
  const W = { meshes: [] };
  const add = (geo, color, pos, heat = 0, extra = {}) => {
    const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.1, ...extra }));
    m.position.copy(pos); m.userData.heat = heat; scene.add(m); return m;
  };
  // sol
  const ground = add(new T.PlaneGeometry(220, 220), 0x22382d, V(0, -0.01, 0)); ground.rotation.x = -Math.PI / 2; ground.userData.heat = 0.05;
  const yard = add(new T.PlaneGeometry(68, 33.6), 0x3a4954, V(0, 0, 0)); yard.rotation.x = -Math.PI / 2; yard.userData.heat = 0.12;
  const road = add(new T.PlaneGeometry(8, 60), 0x232c33, V(-1, 0.005, 46)); road.rotation.x = -Math.PI / 2; road.userData.heat = 0.1;
  // clôture
  const postG = new T.CylinderGeometry(0.06, 0.06, 2.2, 6), railMat = 0x6b7a86;
  const fence = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.round(len / 3));
    for (let i = 0; i <= n; i++) add(postG, railMat, V(x1 + (x2 - x1) * i / n, 1.1, z1 + (z2 - z1) * i / n), 0.05);
    for (const y of [0.6, 1.9]) { const r = add(new T.BoxGeometry(len, 0.05, 0.05), railMat, V((x1 + x2) / 2, y, (z1 + z2) / 2), 0.05); r.rotation.y = -Math.atan2(z2 - z1, x2 - x1); }
    const mesh = add(new T.PlaneGeometry(len, 1.6), 0x8796a3, V((x1 + x2) / 2, 1.15, (z1 + z2) / 2), 0.05, { transparent: true, opacity: 0.12, side: T.DoubleSide }); mesh.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
  };
  fence(-34, -16.8, 34, -16.8); fence(-34, -16.8, -34, 16.8); fence(34, -16.8, 34, 16.8); fence(-34, 16.8, -5, 16.8); fence(3, 16.8, 34, 16.8);
  // portail + détecteur
  for (const x of [-5, 3]) add(new T.BoxGeometry(0.3, 2.6, 0.3), 0x8a98a5, V(x, 1.3, 16.8), 0.05);
  add(new T.BoxGeometry(7.6, 2, 0.08), 0x56636e, V(-1, 1.1, 16.8), 0.05);
  W.gateSensor = add(new T.SphereGeometry(0.18, 12, 10), 0x441111, V(3, 2.75, 16.8), 0.2, { emissive: C.red, emissiveIntensity: 0 });
  // portillon nord (bouge au vent, scénario 4)
  W.wicket = new T.Group(); W.wicket.position.set(15, 0, -16.8); scene.add(W.wicket);
  const wk = new T.Mesh(new T.BoxGeometry(2.4, 1.8, 0.06), new T.MeshStandardMaterial({ color: 0x56636e })); wk.position.set(1.2, 1, 0); wk.userData.heat = 0.05; W.wicket.add(wk);
  // bâtiment
  add(new T.BoxGeometry(23, 7, 14), 0x6a7b88, V(-0.5, 3.5, -5.2), 0.15);
  add(new T.BoxGeometry(23.4, 0.3, 14.4), 0x55636e, V(-0.5, 7.1, -5.2), 0.15);
  const winMat = { emissive: 0xffd59a, emissiveIntensity: 0.0 };
  W.windows = [];
  for (let i = 0; i < 6; i++) { const w = add(new T.PlaneGeometry(2.2, 1.1), 0x1c2833, V(-9.5 + i * 3.7, 4.6, 1.81), 0.1, { ...winMat }); W.windows.push(w); }
  add(new T.PlaneGeometry(4, 3.6), 0x2a333b, V(-6, 1.8, 1.82), 0.1);
  // station (Dock) sur le toit
  const dock = new T.Group(); dock.position.set(8.2, 7.25, -9.5); scene.add(dock); W.dockPos = V(8.2, 8.35, -9.5);
  const db = new T.Mesh(new T.BoxGeometry(2.4, 1.0, 2.4), new T.MeshStandardMaterial({ color: 0xe8edf1, roughness: 0.5 })); db.position.y = 0.5; db.userData.heat = 0.2; dock.add(db);
  W.dockLight = new T.Mesh(new T.BoxGeometry(0.5, 0.08, 0.05), new T.MeshStandardMaterial({ color: 0x331a00, emissive: C.orange, emissiveIntensity: 0 })); W.dockLight.position.set(0, 0.75, 1.22); dock.add(W.dockLight);
  W.lids = [];
  for (const s of [-1, 1]) {
    const piv = new T.Group(); piv.position.set(s * 1.2, 1.0, 0); dock.add(piv);
    const lid = new T.Mesh(new T.BoxGeometry(1.2, 0.35, 2.4), new T.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.45 })); lid.position.set(-s * 0.6, 0.17, 0); lid.userData.heat = 0.15; piv.add(lid);
    piv.userData.s = s; W.lids.push(piv);
  }
  W.dockOpen = 0;
  // local technique
  add(new T.BoxGeometry(7.6, 3, 4.6), 0x5c6a75, V(16.4, 1.5, -7.9), 0.12);
  add(new T.PlaneGeometry(1.4, 2.2), 0x2a333b, V(16.4, 1.1, -5.59), 0.1);
  W.techSensor = add(new T.SphereGeometry(0.16, 12, 10), 0x441111, V(17.5, 2.5, -5.55), 0.2, { emissive: C.red, emissiveIntensity: 0 });
  // stockage
  const cols = [0x6e5644, 0x445c6e, 0x5a6b4a, 0x6e5644, 0x445c6e, 0x7a4b3f];
  cols.forEach((c, i) => add(new T.BoxGeometry(5.5, 2.4, 2.3), c, V(-28 + (i % 2) * 6.4, 1.2, -13 + Math.floor(i / 2) * 3.4), 0.08));
  // parking
  W.cars = [];
  [-27, -23, -19, -15].forEach((x, i) => {
    const g = new T.Group(); g.position.set(x, 0, 11); scene.add(g);
    const b = new T.Mesh(new T.BoxGeometry(1.8, 0.8, 4), new T.MeshStandardMaterial({ color: [0x7a8a96, 0x3d556b, 0x8a3b3b, 0xc8ccd0][i] })); b.position.y = 0.6; b.userData.heat = 0.1; g.add(b);
    const cab = new T.Mesh(new T.BoxGeometry(1.6, 0.6, 2), new T.MeshStandardMaterial({ color: 0x1f2a33 })); cab.position.set(0, 1.25, -0.2); cab.userData.heat = 0.1; g.add(cab);
    W.cars.push(b);
  });
  // solaire
  W.panels = [];
  for (let i = 0; i < 10; i++) {
    const z = -13.4 + i * 2.75;
    const p = add(new T.BoxGeometry(9.4, 0.06, 1.5), 0x2c5584, V(27.7, 1.1, z), 0.08, { metalness: 0.3, roughness: 0.35 }); p.rotation.x = -0.42; W.panels.push(p);
    for (const x of [23.6, 31.8]) add(new T.BoxGeometry(0.08, 1.1, 0.08), 0x6b7a86, V(x, 0.55, z), 0.05);
  }
  // lampadaires
  W.lamps = [];
  for (const [x, z] of [[-12, 14], [10, 14], [-31, -2]]) {
    add(new T.CylinderGeometry(0.08, 0.1, 5, 8), 0x6b7a86, V(x, 2.5, z), 0.05);
    const head = add(new T.BoxGeometry(0.6, 0.15, 0.3), 0x222222, V(x, 5, z), 0.3, { emissive: 0xffc58a, emissiveIntensity: 1 });
    const l = new T.PointLight(0xffc58a, 0, 22, 1.6); l.position.set(x, 4.8, z); scene.add(l); W.lamps.push([l, head]);
  }
  // intrus (silhouette neutre)
  W.intruder = new T.Mesh(new T.CapsuleGeometry(0.32, 1.1, 4, 10), new T.MeshStandardMaterial({ color: 0x8c96a0, roughness: 0.9 }));
  W.intruder.userData.heat = 1; W.intruder.visible = false; scene.add(W.intruder);
  // feu
  W.fireCore = add(new T.SphereGeometry(0.35, 12, 10), 0xff6a00, V(28.4, 0.9, 1.4), 1, { emissive: 0xff5a00, emissiveIntensity: 2 }); W.fireCore.visible = false;
  W.fireGlow = new T.Sprite(new T.SpriteMaterial({ map: glowTex('255,120,30'), blending: T.AdditiveBlending, depthWrite: false, transparent: true }));
  W.fireGlow.position.set(28.4, 1.2, 1.4); W.fireGlow.scale.set(5, 5, 1); W.fireGlow.visible = false; scene.add(W.fireGlow);
  W.fireLight = new T.PointLight(0xff7a20, 0, 18, 1.5); W.fireLight.position.set(28.4, 2, 1.4); scene.add(W.fireLight);
  const smokeTex = glowTex('150,155,160');
  W.smoke = [];
  for (let i = 0; i < 26; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0 })); s.userData.t = i / 26; s.visible = false; scene.add(s); W.smoke.push(s); }
  W.smokeOn = 0;
  // anneaux d'alerte
  W.rings = {};
  for (const [k, col] of [['red', C.red], ['green', C.green]]) {
    const r = new T.Mesh(new T.RingGeometry(2.2, 2.7, 48), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, side: T.DoubleSide, depthWrite: false }));
    r.rotation.x = -Math.PI / 2; r.visible = false; r.userData.skipThermal = true; scene.add(r); W.rings[k] = r;
  }
  // circuit de ronde + points de contrôle
  W.patrolPts = [V(0, 14, -5), V(-24, 14, -9), V(-33, 14, 2), V(-21, 14, 10), V(-1, 14, 17.5)];
  const loop = [W.dockPos.clone().setY(14), ...W.patrolPts, W.dockPos.clone().setY(14)];
  W.patrolCurve = new T.CatmullRomCurve3(loop, false, 'centripetal', 0.2);
  const lg = new T.BufferGeometry().setFromPoints(W.patrolCurve.getPoints(160));
  W.patrolLine = new T.Line(lg, new T.LineDashedMaterial({ color: C.orange, dashSize: 1.2, gapSize: 0.8 }));
  W.patrolLine.computeLineDistances(); W.patrolLine.visible = false; W.patrolLine.userData.skipThermal = true; scene.add(W.patrolLine);
  W.checks = W.patrolPts.map((p, i) => { const s = new T.Sprite(new T.SpriteMaterial({ map: numTex(i + 1, '#FF9A3D'), depthTest: false })); s.position.copy(p).add(V(0, 1.6, 0)); s.scale.set(1.8, 1.8, 1); s.visible = false; s.userData.skipThermal = true; s.renderOrder = 5; scene.add(s); return s; });
  W.checkDone = W.patrolPts.map((p, i) => numTex(i + 1, '#3DDC84'));
  W.checkTodo = W.patrolPts.map((p, i) => numTex(i + 1, '#FF9A3D'));
  // chemin d'accès des secours (scénario feu)
  const ap = new T.CatmullRomCurve3([V(-1, 0.15, 40), V(-1, 0.15, 20), V(18, 0.15, 15.2), V(21.5, 0.15, 6), V(25.5, 0.15, 2)]);
  W.access = new T.Mesh(new T.TubeGeometry(ap, 80, 0.35, 6, false), new T.MeshBasicMaterial({ color: C.green, transparent: true, opacity: 0.85 }));
  W.access.visible = false; W.access.userData.skipThermal = true; scene.add(W.access);
  // drone
  const drone = new T.Group(); scene.add(drone); W.drone = drone;
  const dm = new T.MeshStandardMaterial({ color: 0xdfe5ea, roughness: 0.5 }), dk = new T.MeshStandardMaterial({ color: 0x2a333b, roughness: 0.6 });
  const body = new T.Mesh(new T.BoxGeometry(0.7, 0.3, 1.0), dm); drone.add(body); body.userData.heat = 0.6;
  W.props = [];
  for (const [x, z] of [[0.8, 0.7], [-0.8, 0.7], [0.8, -0.7], [-0.8, -0.7]]) {
    const arm = new T.Mesh(new T.BoxGeometry(Math.hypot(x, z), 0.06, 0.08), dk); arm.position.set(x / 2, 0.05, z / 2); arm.rotation.y = -Math.atan2(z, x); drone.add(arm); arm.userData.heat = 0.4;
    const mot = new T.Mesh(new T.CylinderGeometry(0.09, 0.09, 0.12, 10), dk); mot.position.set(x, 0.1, z); drone.add(mot); mot.userData.heat = 0.7;
    const pr = new T.Mesh(new T.BoxGeometry(0.9, 0.015, 0.07), dk); pr.position.set(x, 0.18, z); drone.add(pr); W.props.push(pr); pr.userData.heat = 0.3;
  }
  const gim = new T.Mesh(new T.SphereGeometry(0.13, 12, 10), dk); gim.position.set(0, -0.22, 0.42); drone.add(gim);
  W.navR = new T.Mesh(new T.SphereGeometry(0.06, 8, 6), new T.MeshBasicMaterial({ color: C.red })); W.navR.position.set(-0.8, 0.12, 0.7); drone.add(W.navR);
  W.navG = new T.Mesh(new T.SphereGeometry(0.06, 8, 6), new T.MeshBasicMaterial({ color: C.green })); W.navG.position.set(0.8, 0.12, 0.7); drone.add(W.navG);
  W.droneHalo = new T.Sprite(new T.SpriteMaterial({ map: glowTex('255,154,61'), blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 }));
  W.droneHalo.scale.set(4, 4, 1); W.droneHalo.userData.skipThermal = true; drone.add(W.droneHalo);
  // projecteur (cône lumineux) et haut-parleur (ondes) — scénario intrusion
  W.spot = new T.SpotLight(0xfff1d6, 0, 45, 0.22, 0.5, 1.2); scene.add(W.spot); scene.add(W.spot.target);
  const coneGeo = new T.ConeGeometry(1, 1, 32, 1, true); coneGeo.translate(0, -0.5, 0);
  W.cone = new T.Mesh(coneGeo, new T.MeshBasicMaterial({ color: 0xfff1d6, transparent: true, opacity: 0.13, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
  W.cone.visible = false; W.cone.userData.skipThermal = true; scene.add(W.cone);
  const waveTex = canvasTex((g, w) => { g.strokeStyle = 'rgba(255,154,61,1)'; g.lineWidth = 7; g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 6, 0, 7); g.stroke(); });
  W.waves = [0, 1, 2].map(i => { const sp = new T.Sprite(new T.SpriteMaterial({ map: waveTex, transparent: true, depthWrite: false, opacity: 0 })); sp.userData.phase = i / 3; sp.userData.skipThermal = true; sp.visible = false; scene.add(sp); return sp; });
  drone.position.copy(W.dockPos);
  W.flying = false;
  scene.traverse(o => { if (o.isMesh && !o.userData.skipThermal) W.meshes.push(o); });
  return W;
}

// ---------------------------------------------------------------- moteur
export function mount(root, opts = {}) {
  if (!document.getElementById('dsv-css')) { const st = document.createElement('style'); st.id = 'dsv-css'; st.textContent = CSS; document.head.appendChild(st); }
  root.classList.add('dsv');
  root.innerHTML = `
  <div class="dsv-top"><div class="dsv-tabs" role="tablist" aria-label="Scénarios"></div>
  <div class="dsv-actions"><button class="dsv-auto" type="button" aria-pressed="false">▶ Lecture automatique</button>${opts.full ? '<a class="dsv-full" href="/surveillance">✕ Quitter</a>' : '<a class="dsv-full" href="/surveillance-demo">⛶ Plein écran</a>'}</div></div>
  <div class="dsv-stage" aria-label="Démonstration 3D d'une intervention de surveillance par drone">
    <div class="dsv-badge"></div>
    <div class="dsv-pip"><div class="dsv-pip-head"><span class="dsv-pip-name">Caméra du drone</span><span class="dsv-live">EN DIRECT</span></div><div class="dsv-pip-foot"><span>Poste de télésurveillance</span><b>Appeler le site</b></div></div>
    <div class="dsv-phone" aria-hidden="true"><div class="dsv-notif"><small><i></i>Vectora · maintenant</small><strong></strong><span></span><canvas width="300" height="186"></canvas></div></div>
    <div class="dsv-step"><p class="dsv-count"></p><p class="dsv-title"></p><p class="dsv-text"></p>
      <div class="dsv-nav"><div class="dsv-dots"></div><button class="dsv-prev" type="button">←</button><button class="dsv-next" type="button">Suivant →</button></div></div>
    <p class="dsv-note">Démonstration illustrative</p>
  </div>`;
  const $ = s => root.querySelector(s);
  const stage = $('.dsv-stage'), tabs = $('.dsv-tabs'), pipEl = $('.dsv-pip'), phoneEl = $('.dsv-phone'), phoneCv = phoneEl.querySelector('canvas'), pctx = phoneCv.getContext('2d');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mobileStep = () => window.innerWidth <= 760;
  if (mobileStep()) root.appendChild($('.dsv-step'));

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(40, 1, 0.5, 400);
  const pipCam = new T.PerspectiveCamera(22, 1.6, 0.3, 300);
  const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.ACESFilmicToneMapping;
  stage.prepend(renderer.domElement);
  const hemi = new T.HemisphereLight(0xbcd2e8, 0x1a2a22, 0.4); scene.add(hemi);
  const sun = new T.DirectionalLight(0xbcd0ff, 0.6); sun.position.set(-30, 50, 20); scene.add(sun);
  scene.fog = new T.Fog(0x071620, 90, 220);
  const W = buildWorld(scene);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.enablePan = false; controls.enableZoom = false; controls.maxPolarAngle = 1.45; controls.minPolarAngle = 0.25;

  // tweens
  let tweens = [];
  const tween = (dur, fn, instant) => { if (instant || reduce || dur <= 0) { fn(1); return; } tweens.push({ t0: performance.now(), dur: dur * 1000, fn }); };
  let night = 1;
  function setNight(on, instant) {
    const from = night, to = on ? 1 : 0;
    tween(1.6, k => {
      night = from + (to - from) * ease(k);
      scene.background = new T.Color(0x9cc3db).lerp(new T.Color(0x071620), night);
      scene.fog.color.copy(scene.background);
      hemi.intensity = 1.7 - 0.85 * night; sun.intensity = 2.9 - 1.85 * night;
      sun.color.set(0xfff1dc).lerp(new T.Color(0xbcd0ff), night);
      W.lamps.forEach(([l, h]) => { l.intensity = 30 * night; h.material.emissiveIntensity = night; });
      W.windows.forEach((w, i) => { w.material.emissiveIntensity = (i % 3 === 1 ? 0.9 : 0.15) * night; });
      W.droneHalo.material.opacity = 0.55 * night;
    }, instant);
  }
  function dock(open, instant) {
    const from = W.dockOpen, to = open ? 1 : 0;
    tween(1.2, k => { W.dockOpen = from + (to - from) * ease(k); W.lids.forEach(p => { p.rotation.z = p.userData.s * -1.9 * W.dockOpen; }); }, instant);
  }
  function fly(points, dur, instant, lookAhead = true) {
    const start = W.drone.position.clone();
    const curve = path([start, ...points.map(p => V(...p))]);
    W.flying = true;
    tween(dur, k => {
      const e = ease(k); W.drone.position.copy(curve.getPointAt(e));
      if (lookAhead && e < 0.98) { const tg = curve.getTangentAt(Math.min(1, e + 0.01)); if (Math.hypot(tg.x, tg.z) > 0.15) W.drone.rotation.y = Math.atan2(tg.x, tg.z); }
    }, instant);
  }
  function walk(points, dur, instant) {
    const start = W.intruder.position.clone(); W.intruder.visible = true;
    const curve = path([start.setY(0.87), ...points.map(p => V(p[0], 0.87, p[1]))]);
    tween(dur, k => W.intruder.position.copy(curve.getPointAt(k)), instant);
  }
  function ring(color, pos) { for (const k in W.rings) W.rings[k].visible = false; if (color) { W.rings[color].visible = true; W.rings[color].position.set(pos[0], 0.08, pos[1]); } }
  function battery(instant) { tween(2.2, k => { W.dockLight.material.emissiveIntensity = k < 1 ? 2 * Math.abs(Math.sin(k * 9)) : 0; }, instant); }
  let pipTarget = V(0, 0, 0), alarm = null, wind = 0, checksDone = 0, deter = 0;

  function reset(sc) {
    tweens = [];
    W.drone.position.copy(W.dockPos); W.drone.rotation.set(0, 0, 0); W.flying = false; dock(false, true);
    W.intruder.visible = false; W.intruder.position.set(-1, 0.87, 26); ring(null);
    W.fireCore.visible = W.fireGlow.visible = false; W.fireLight.intensity = 0; W.smokeOn = 0; W.smoke.forEach(s => (s.visible = false));
    W.patrolLine.visible = false; W.checks.forEach((c, i) => { c.visible = false; c.material.map = W.checkTodo[i]; }); checksDone = 0;
    W.access.visible = false; alarm = null; wind = 0; deter = 0; W.wicket.rotation.y = 0;
    W.gateSensor.material.emissiveIntensity = 0; W.techSensor.material.emissiveIntensity = 0; W.dockLight.material.emissiveIntensity = 0;
    W.cars.forEach(c => (c.userData.heat = 0.1));
    setNight(sc.nuit, true);
  }

  // actions par étape : (i = index de l'étape, instant = rattrapage sans animation)
  const RUN = {
    intrusion: [
      () => {},
      (ins) => { alarm = W.gateSensor; walk([[-1, 18], [-1, 16.6], [-3, 13]], 4, ins); },
      (ins) => { dock(true, ins); fly([[8.2, 11, -9.5], [8.2, 15, -9.5]], 3, ins, false); },
      (ins) => { fly([[2, 15, -2], [-8, 14, 6]], 4, ins); walk([[-8, 9], [-14, 3], [-18, -1]], 5, ins); pipTarget = W.intruder.position; },
      (ins) => { fly([[-14, 12, 3], [-17, 11, 2.5]], 3, ins); ring('red', [-18, -1]); },
      () => { deter = 1; },
      () => {},
      (ins) => { ring(null); walk([[-12, 6], [-4, 12], [-1, 16.6], [-1, 24]], 6, ins); fly([[-10, 12, 8], [-3, 12, 14]], 6, ins); },
      (ins) => { deter = 0; alarm = null; W.gateSensor.material.emissiveIntensity = 0; W.intruder.visible = false; fly([[4, 14, -4], [8.2, 12, -9.5], [8.2, 8.35, -9.5]], 4.5, ins); afterLand(ins); },
    ],
    feu: [
      (ins) => { W.drone.position.set(27.7, 14, -14); W.flying = true; dock(true, true); fly([[27.7, 14, -6], [27.7, 14, -1]], 5, ins); },
      (ins) => { W.fireCore.visible = true; W.fireLight.intensity = 0; pipTarget = W.fireCore.position; fly([[27.7, 13, 0]], 2, ins); },
      (ins) => { fly([[27, 9, 3], [26.5, 7, 4.5]], 3, ins); },
      (ins) => { W.fireGlow.visible = true; W.fireLight.intensity = 25; W.smokeOn = 1; ring('red', [28.4, 1.4]); },
      () => {},
      (ins) => { W.access.visible = true; fly([[24, 16, 6], [20, 20, 12]], 4, ins); pipTarget = V(18, 0, 12); },
      (ins) => { W.access.visible = false; pipTarget = W.fireCore.position; fly([[14, 16, -4], [8.2, 12, -9.5], [8.2, 8.35, -9.5]], 4, ins); afterLand(ins, () => { dock(true, ins); fly([[8.2, 15, -9.5], [20, 16, -2], [26.5, 14, 4]], 5, ins); }); },
    ],
    ronde: [
      () => { W.patrolLine.visible = true; W.checks.forEach(c => (c.visible = true)); },
      (ins) => { dock(true, ins); fly([[8.2, 11, -9.5], [8.2, 14, -9.5]], 3, ins, false); },
      (ins) => {
        const pts = W.patrolCurve.getPoints(60).slice(1, 52).map(p => [p.x, p.y, p.z]);
        fly(pts, 9, ins); pipTarget = 'follow';
        const marks = [0.12, 0.34, 0.5, 0.68, 0.86];
        tween(9, k => { const e = ease(k); marks.forEach((m, i) => { if (e >= m && W.checks[i].material.map !== W.checkDone[i]) { W.checks[i].material.map = W.checkDone[i]; W.checks[i].material.needsUpdate = true; } }); }, ins);
      },
      (ins) => { W.cars[2].userData.heat = 0.75; fly([[-19, 12, 9]], 2.5, ins); pipTarget = W.cars[2].parent.position; ring('green', [-19, 11]); },
      (ins) => { ring(null); fly([[-6, 14, 2], [8.2, 12, -9.5], [8.2, 8.35, -9.5]], 4.5, ins); afterLand(ins); },
      (ins) => { setNight(false, ins); W.patrolLine.visible = false; W.checks.forEach(c => (c.visible = false)); },
    ],
    technique: [
      () => { alarm = W.techSensor; },
      (ins) => { dock(true, ins); fly([[8.2, 12, -9.5], [13, 9, -6], [16.4, 7, -1.5]], 4.5, ins, true); pipTarget = V(16.4, 1.2, -6); },
      (ins) => { wind = 1; fly([[16.4, 6, -11]], 2.5, ins); pipTarget = V(15.6, 1, -14.5); },
      (ins) => { alarm = null; W.techSensor.material.emissiveIntensity = 0; ring('green', [16.4, -7.9]); },
      (ins) => { ring(null); wind = 0; fly([[12, 10, -9], [8.2, 11, -9.5], [8.2, 8.35, -9.5]], 3.5, ins); afterLand(ins); },
    ],
  };
  function afterLand(ins, then) {
    const go = () => { W.flying = false; dock(false, ins); battery(ins); if (then) then(); };
    if (ins || reduce) go(); else tweens.push({ t0: performance.now(), dur: 4600, fn: k => { if (k >= 1) go(); } });
  }

  // état de l'interface
  let si = 0, step = 0, auto = !!opts.auto, autoT = 0;
  SCENARIOS.forEach((s, i) => { const b = document.createElement('button'); b.className = 'dsv-tab'; b.type = 'button'; b.textContent = s.nom; b.setAttribute('role', 'tab'); b.onclick = () => { setAuto(false); go(i, 0); }; tabs.appendChild(b); });
  const camFrom = { p: V(), t: V() };
  function moveCam(c, instant) {
    camFrom.p.copy(camera.position); camFrom.t.copy(controls.target);
    const p = V(...c[0]), t = V(...c[1]);
    const mob = stage.clientWidth < 560; if (mob) p.sub(t).multiplyScalar(1.35).add(t);
    tween(1.8, k => { const e = ease(k); camera.position.lerpVectors(camFrom.p, p, e); controls.target.lerpVectors(camFrom.t, t, e); }, instant);
  }
  function show() {
    const sc = SCENARIOS[si], st = sc.steps[step];
    tabs.querySelectorAll('.dsv-tab').forEach((b, i) => b.setAttribute('aria-pressed', i === si ? 'true' : 'false'));
    $('.dsv-count').textContent = `${sc.nom} · étape ${step + 1} / ${sc.steps.length}`;
    $('.dsv-title').textContent = st.t; $('.dsv-text').textContent = st.p;
    $('.dsv-dots').innerHTML = sc.steps.map((_, i) => `<i class="${i <= step ? 'on' : ''}"></i>`).join('');
    $('.dsv-prev').disabled = step === 0 && si === 0;
    $('.dsv-next').textContent = step < sc.steps.length - 1 ? 'Suivant →' : (si < SCENARIOS.length - 1 ? 'Scénario suivant →' : 'Recommencer ↺');
    const badge = $('.dsv-badge'); badge.textContent = st.badge || ''; badge.style.display = st.badge ? '' : 'none';
    pipEl.classList.toggle('on', !!st.pip); pipEl.classList.toggle('poste', !!st.poste);
    $('.dsv-pip-name').textContent = st.pip === 'thermal' ? 'Caméra du drone · thermique' : 'Caméra du drone';
    phoneEl.classList.toggle('on', !!st.phone);
    if (st.phone) { phoneEl.querySelector('strong').textContent = st.phone[0]; phoneEl.querySelector('span').textContent = st.phone[1]; }
  }
  function go(i, s) {
    si = (i + SCENARIOS.length) % SCENARIOS.length; step = s;
    const sc = SCENARIOS[si]; reset(sc);
    for (let k = 0; k < step; k++) RUN[sc.id][k](true);
    tweens = [];
    RUN[sc.id][step](false);
    moveCam(sc.steps[step].cam, false);
    autoT = 0; show();
  }
  function next() { const sc = SCENARIOS[si]; if (step < sc.steps.length - 1) { step++; RUN[sc.id][step](false); moveCam(sc.steps[step].cam, false); autoT = 0; show(); } else go(si + 1, 0); }
  function prev() { if (step > 0) go(si, step - 1); else if (si > 0) go(si - 1, SCENARIOS[si - 1].steps.length - 1); }
  $('.dsv-next').onclick = () => { setAuto(false); next(); };
  $('.dsv-prev').onclick = () => { setAuto(false); prev(); };
  const autoBtn = $('.dsv-auto');
  function setAuto(on) { auto = on; autoBtn.setAttribute('aria-pressed', on ? 'true' : 'false'); autoBtn.textContent = on ? '❚❚ Pause' : '▶ Lecture automatique'; autoT = 0; }
  autoBtn.onclick = () => setAuto(!auto);
  root.tabIndex = 0;
  root.addEventListener('keydown', e => { if (e.key === 'ArrowRight') { setAuto(false); next(); } if (e.key === 'ArrowLeft') { setAuto(false); prev(); } });

  // rendu
  const thermalMats = new Map();
  const thermal = h => { const k = Math.round(h * 20); if (!thermalMats.has(k)) { const c = new T.Color(0x1c232c); if (h > 0.5) c.set(0xff5a1f).lerp(new T.Color(0xfff6d0), (h - 0.5) * 2); else c.lerp(new T.Color(0x8a96a3), h * 2); thermalMats.set(k, new T.MeshBasicMaterial({ color: c })); } return thermalMats.get(k); };
  let Wd = 0, Hd = 0, pip = { x: 0, y: 0, w: 0, h: 0 };
  function resize() {
    Wd = stage.clientWidth; Hd = stage.clientHeight; renderer.setSize(Wd, Hd, false);
    camera.aspect = Wd / Hd; camera.updateProjectionMatrix();
    const pw = Math.round(Math.min(330, Wd * (Wd < 560 ? 0.42 : 0.3))), ph = Math.round(pw * 0.6);
    pip = { x: Wd - pw - (Wd < 560 ? 10 : 16), y: Hd - ph - (Wd < 560 ? 10 : 16), w: pw, h: ph };
    pipEl.style.width = pw + 'px'; pipEl.style.height = ph + 'px';
    pipCam.aspect = pw / ph; pipCam.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(stage); resize();
  let visible = true; new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(stage);
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!visible) return;
    tweens = tweens.filter(tw => { const k = Math.max(0, Math.min(1, (now - tw.t0) / tw.dur)); tw.fn(k); return k < 1; });
    const flying = W.flying || W.drone.position.distanceTo(W.dockPos) > 0.2;
    W.props.forEach((p, i) => (p.rotation.y += (flying ? 40 : 0) * dt * (i % 2 ? 1 : -1)));
    if (flying) W.drone.position.y += Math.sin(now / 400) * 0.003;
    const blink = Math.sin(now / 160) > 0 ? 1 : 0;
    W.navR.visible = W.navG.visible = blink || !flying;
    if (alarm) alarm.material.emissiveIntensity = 3 * (Math.sin(now / 120) > 0 ? 1 : 0.15);
    for (const k in W.rings) { const r = W.rings[k]; if (r.visible) { const s = 1 + 0.15 * Math.sin(now / 250); r.scale.set(s, s, s); r.material.opacity = 0.6 + 0.3 * Math.sin(now / 250); } }
    if (wind) W.wicket.rotation.y = -0.5 - 0.35 * Math.sin(now / 500);
    const showDeter = deter && W.intruder.visible;
    W.cone.visible = !!showDeter; W.spot.intensity = showDeter ? 900 : 0;
    W.waves.forEach(w => { w.visible = !!showDeter; });
    if (showDeter) {
      const from = W.drone.position.clone().add(V(0, -0.3, 0)), to = W.intruder.position.clone().setY(0.1), dir = from.clone().sub(to), L = dir.length();
      W.cone.position.copy(from); W.cone.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize()); W.cone.scale.set(L * 0.2, L, L * 0.2);
      W.spot.position.copy(from); W.spot.target.position.copy(to);
      W.waves.forEach(w => { const t = ((now / 1600) + w.userData.phase) % 1; w.position.copy(W.drone.position); const sc = 1 + t * 7; w.scale.set(sc, sc, 1); w.material.opacity = 0.8 * (1 - t); });
    }
    if (W.intruder.visible) W.intruder.position.y = 0.87 + Math.abs(Math.sin(now / 160)) * 0.05;
    if (W.fireGlow.visible) { const f = 4.6 + Math.sin(now / 90) * 0.5 + Math.sin(now / 37) * 0.3; W.fireGlow.scale.set(f, f, 1); W.fireLight.intensity = 22 + Math.sin(now / 70) * 6; }
    W.smoke.forEach(s => { if (!W.smokeOn) { s.visible = false; return; } s.visible = true; s.userData.t = (s.userData.t + dt * 0.12) % 1; const t = s.userData.t; s.position.set(28.4 + t * 2.2 + Math.sin(t * 9 + s.id) * 0.4, 1.2 + t * 11, 1.4 - t * 1.2); const sc = 1.2 + t * 4.5; s.scale.set(sc, sc, 1); s.material.opacity = 0.45 * (1 - t) * Math.min(1, t * 6); });
    controls.update();
    renderer.setScissorTest(false); renderer.setViewport(0, 0, Wd, Hd);
    renderer.render(scene, camera);
    const st = SCENARIOS[si].steps[step];
    if (st.pip) {
      pipCam.position.copy(W.drone.position).add(V(0, -0.4, 0)); const fv = pipTarget === 'follow' ? 48 : 24; if (pipCam.fov !== fv) { pipCam.fov = fv; pipCam.updateProjectionMatrix(); } if (pipTarget === 'follow') { const yaw = W.drone.rotation.y; pipCam.lookAt(W.drone.position.x + Math.sin(yaw) * 10, 0, W.drone.position.z + Math.cos(yaw) * 10); } else pipCam.lookAt(pipTarget);
      renderer.setScissorTest(true); renderer.setScissor(pip.x, pip.y, pip.w, pip.h); renderer.setViewport(pip.x, pip.y, pip.w, pip.h);
      if (st.pip === 'thermal') {
        const bg = scene.background, fog = scene.fog, saved = W.meshes.map(m => m.material);
        scene.background = new T.Color(0x0b0e12); scene.fog = null;
        W.meshes.forEach(m => (m.material = thermal(m.userData.heat || 0)));
        const hidden = []; scene.traverse(o => { if ((o.isSprite || o.isLine || o.userData.skipThermal) && o.visible) { hidden.push(o); o.visible = false; } });
        renderer.render(scene, pipCam);
        hidden.forEach(o => (o.visible = true)); W.meshes.forEach((m, i) => (m.material = saved[i])); scene.background = bg; scene.fog = fog;
      } else renderer.render(scene, pipCam);
      renderer.setScissorTest(false);
      if (st.phone) { const d = renderer.getPixelRatio(); try { pctx.drawImage(renderer.domElement, pip.x * d, (Hd - pip.y - pip.h) * d, pip.w * d, pip.h * d, 0, 0, phoneCv.width, phoneCv.height); } catch (e) { /* ignore */ } }
    }
    if (auto) { autoT += dt; if (autoT > 6.5) next(); }
  }
  go(0, 0); setAuto(auto);
  requestAnimationFrame(frame);
  root.classList.add('is-ready');
}

function init() {
  document.querySelectorAll('[data-demo-surveillance]').forEach(el => {
    try { const t = document.createElement('canvas'); if (!(t.getContext('webgl2') || t.getContext('webgl'))) throw 0; } catch { el.classList.add('no-webgl'); return; }
    const auto = el.dataset.auto === '1' || new URLSearchParams(location.search).get('auto') === '1';
    const full = el.dataset.full === '1';
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); mount(el, { auto, full }); } }, { rootMargin: '300px' });
    io.observe(el);
  });
}
init();
