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
.dsv-dn{display:inline-flex;border:1px solid rgba(255,255,255,.3);border-radius:8px;overflow:hidden}
.dsv-dn button{background:transparent;color:#C3CED8;border:0;padding:8px 11px;font-size:13px;font-weight:600}
.dsv-dn button[aria-pressed=true]{background:#FF9A3D;color:#0B1F2A}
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
.dsv-phone.alerte{width:236px;border-color:#FF4D4D;box-shadow:0 0 0 4px rgba(255,77,77,.25),0 18px 40px rgba(0,0,0,.5);animation:dsv-vib 2.4s ease-in-out infinite}
.dsv-phone.alerte .dsv-notif{border:2px solid #FF4D4D}
.dsv-phone.alerte .dsv-notif small::after{content:"ALERTE";margin-left:auto;background:#FF4D4D;color:#fff;border-radius:4px;padding:2px 6px;font-size:9px;letter-spacing:.08em}
.dsv-phone.alerte strong{font-size:15px;color:#C62828}
.dsv-phone.alerte::after{content:"";position:absolute;inset:-14px;border:2px solid rgba(255,77,77,.6);border-radius:34px;animation:dsv-ping 1.2s ease-out infinite;pointer-events:none}
@keyframes dsv-vib{0%,30%,100%{transform:none}2%,6%,10%,14%{transform:translateX(-3px) rotate(-1.5deg)}4%,8%,12%,16%{transform:translateX(3px) rotate(1.5deg)}}
@keyframes dsv-ping{0%{opacity:.9;transform:scale(.96)}100%{opacity:0;transform:scale(1.12)}}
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
 .dsv-phone.alerte{width:150px}
 .dsv-phone{width:132px;padding:16px 7px 9px;border-width:4px;border-radius:18px;right:10px;bottom:10px}
 .dsv-notif strong{font-size:11px}.dsv-notif span{display:none}
 .dsv-badge{display:none}
 .dsv-pip{top:10px;right:10px}
 .dsv-top{padding:10px 10px;gap:8px}
 .dsv-tabs{flex-wrap:nowrap;overflow-x:auto;width:100%;scrollbar-width:none}
 .dsv-tab{padding:7px 11px;font-size:12px;white-space:nowrap}
 .dsv-auto,.dsv-full{padding:6px 10px;font-size:12px}
 .dsv-dn button{padding:6px 9px;font-size:12px}
 .dsv-pip-head{font-size:9px;padding:4px 6px}
 .dsv-pip-foot{display:none!important}
 .dsv-step{padding:16px 14px 14px}
}
.dsv-full-page .dsv{border-radius:0;height:100vh;display:flex;flex-direction:column}
.dsv-full-page .dsv-stage{flex:1;height:auto}
`;

// ---------------------------------------------------------------- scénarios (textes validés le 04/12/2026)
const SCENARIOS = [
  { id: 'intrusion', nom: 'Intrusion', nuit: true, steps: [
    { t: 'Le site dort', p: 'Nuit, week-end : personne sur place. La station Vectora veille.', badge: '03:41 · site fermé', cam: [[40, 30, 46], [0, 2, 0]] },
    { t: 'Alarme au portail', p: 'Votre alarme existante se déclenche et prévient la station.', badge: '03:42 · alarme portail', cam: [[10, 11, 36], [-1, 1, 14]] },
    { t: 'Décollage automatique', p: 'Le drone décolle seul, sans pilote sur place.', badge: '03:42 · décollage', cam: [[20, 15, 4], [8.2, 9, -9.5]] },
    { t: 'Vue thermique', p: 'De nuit, la caméra thermique repère la présence humaine.', pip: 'thermal', poste: true, cam: [[12, 24, 32], [-8, 3, 4]] },
    { t: 'Levée de doute', p: "L'intrusion est confirmée en quelques minutes, images à l'appui.", pip: 'thermal', cam: [[-2, 16, 20], [-17, 2, -1]] },
    { t: 'Dissuasion à distance', p: "Projecteur et haut-parleur : le drone éclaire l'intrus et lui demande de quitter le site.", badge: 'Message diffusé : « Site sous surveillance, quittez les lieux »', pip: 'thermal', cam: [[-2, 12, 20], [-16, 6, 0]] },
    { t: 'Alerte envoyée', alerte: true, p: "L'alerte part vers vous, votre télésurveillance et Vectora, avec les images.", pip: 'thermal', poste: true, phone: ['Intrusion confirmée', 'Zone stockage · images du drone jointes'], cam: [[-2, 16, 20], [-17, 2, -1]] },
    { t: 'Suivi en direct', p: 'Un télépilote Vectora peut reprendre la main à distance et suivre la scène.', pip: 'thermal', poste: true, cam: [[14, 18, 34], [-4, 2, 10]] },
    { t: 'Retour et recharge', p: 'Retour automatique, batterie changée en 25 s : la station est de nouveau prête.', phone: ["Rapport d'intervention disponible", '03:58 · intrusion zone stockage'], cam: [[20, 15, 4], [8.2, 8.5, -9.5]] },
  ] },
  { id: 'feu', nom: 'Départ de feu', nuit: true, steps: [
    { t: 'Ronde de nuit', p: 'Le drone suit son circuit, comme chaque nuit.', badge: '01:15 · ronde en cours', cam: [[50, 26, 30], [26, 2, 0]] },
    { t: 'Point chaud détecté', p: "La caméra thermique repère une chaleur anormale, invisible à l'œil nu.", pip: 'thermal', cam: [[44, 18, 18], [27, 1, 3]] },
    { t: 'Vérification', p: 'Le drone va voir de plus près : fumée, flamme, ou fausse alerte ?', pip: 'normal', poste: true, cam: [[40, 12, 14], [27, 2, 3]] },
    { t: 'Départ de feu confirmé', p: 'Le départ de feu est confirmé en quelques minutes.', pip: 'thermal', cam: [[40, 12, 14], [27, 2, 3]] },
    { t: 'Alerte immédiate', alerte: true, p: 'Vous, votre télésurveillance et Vectora recevez l’alerte et la position exacte.', pip: 'thermal', poste: true, phone: ['Départ de feu', 'Zone solaire, rangée 6 · position jointe'], cam: [[42, 16, 22], [26, 2, 4]] },
    { t: 'Relais sans interruption', p: 'Batterie changée en 25 s : le drone repart surveiller la zone.', cam: [[24, 16, 8], [12, 6, -6]] },
  ] },
  { id: 'ronde', nom: 'Ronde programmée', nuit: true, steps: [
    { t: 'Votre ronde, votre circuit', p: "Le circuit et ses horaires sont définis avec vous lors de l'étude de site.", badge: 'Circuit de nuit · 7 points de contrôle', cam: [[34, 56, 58], [0, 0, 0]] },
    { t: "Départ à l'heure prévue", p: "La ronde part toute seule, à l'heure programmée.", badge: '22:00 · départ de ronde', cam: [[20, 15, 4], [8.2, 9, -9.5]] },
    { t: 'Points de contrôle', p: 'À chaque point, le drone filme et enregistre une image horodatée.', pip: 'thermal', cam: [[30, 54, 56], [0, 0, 0]] },
    { t: 'Rien à signaler', p: "L'IA analyse les images et ne remonte que les vraies anomalies.", pip: 'thermal', cam: [[-6, 14, 24], [-20, 1, 10]] },
    { t: 'Retour à la station', p: 'La station recharge le drone pour la ronde suivante.', cam: [[20, 15, 4], [8.2, 8.5, -9.5]] },
    { t: 'Le rapport du matin', p: 'Chaque matin, le rapport de la nuit vous est envoyé.', badge: '07:00 · rapport envoyé', phone: ['Rapport de la nuit', '3 rondes · 7 points contrôlés · 0 anomalie'], cam: [[40, 30, 46], [0, 2, 0]] },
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
// textures procédurales (aucun fichier à télécharger)
function noiseTex(base, spread, size = 256, rep = 1, draw) {
  const t = canvasTex((g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const img = g.getImageData(0, 0, w, h);
    for (let i = 0; i < img.data.length; i += 4) { const n = (Math.random() - 0.5) * spread; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n; }
    g.putImageData(img, 0, 0);
    if (draw) draw(g, w, h);
  }, size, size);
  t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 4; return t;
}
const ribs = (base, line, n, vertical = true) => noiseTex(base, 10, 256, 1, (g, w, h) => {
  for (let i = 0; i < n; i++) {
    const p = (i + 0.5) * (vertical ? w : h) / n;
    g.fillStyle = line; vertical ? g.fillRect(p, 0, 3, h) : g.fillRect(0, p, w, 3);
    g.fillStyle = 'rgba(255,255,255,.08)'; vertical ? g.fillRect(p + 3, 0, 2, h) : g.fillRect(0, p + 3, w, 2);
  }
});

function buildWorld(scene) {
  const W = { meshes: [] };
  const std = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.05, ...o });
  const put = (parent, geo, mat, pos, heat = 0, cast = true) => {
    const m = new T.Mesh(geo, mat); m.position.copy(pos); m.userData.heat = heat; m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m;
  };
  const add = (geo, color, pos, heat = 0, extra = {}) => put(scene, geo, std(color, extra), pos, heat);

  // ---- sols
  const grass = noiseTex('#3d5a35', 34, 256, 40);
  const ground = put(scene, new T.PlaneGeometry(240, 240), std(0xffffff, { map: grass }), V(0, -0.02, 0), 0.05, false); ground.rotation.x = -Math.PI / 2;
  const asphalt = noiseTex('#4a4f54', 26, 256, 10);
  const yard = put(scene, new T.PlaneGeometry(68, 33.6), std(0xffffff, { map: asphalt, roughness: 0.95 }), V(0, 0, 0), 0.12, false); yard.rotation.x = -Math.PI / 2;
  const road = put(scene, new T.PlaneGeometry(8, 70), std(0xffffff, { map: noiseTex('#3f4448', 24, 256, 8) }), V(-1, 0.005, 51.8), 0.1, false); road.rotation.x = -Math.PI / 2;
  for (let z = 22; z < 86; z += 6) { const d = add(new T.PlaneGeometry(0.18, 2.6), 0xe8e3d0, V(-1, 0.012, z), 0.05); d.rotation.x = -Math.PI / 2; d.castShadow = false; }
  // marquages du parking
  for (let x = -31; x <= -11; x += 4) { const l = add(new T.PlaneGeometry(0.12, 5.2), 0xe6e1cf, V(x, 0.012, 11), 0.05); l.rotation.x = -Math.PI / 2; l.castShadow = false; }

  // ---- clôture grillagée
  const meshTex = canvasTex((g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(200,210,218,.9)'; g.lineWidth = 2; for (let i = -h; i < w; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); g.beginPath(); g.moveTo(i + h, 0); g.lineTo(i, h); g.stroke(); } }, 128, 128);
  meshTex.wrapS = meshTex.wrapT = T.RepeatWrapping;
  const postG = new T.CylinderGeometry(0.05, 0.05, 2.3, 6), postM = std(0x6f7c86, { metalness: 0.6, roughness: 0.4 });
  const fence = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.round(len / 2.5)), ang = -Math.atan2(z2 - z1, x2 - x1);
    for (let i = 0; i <= n; i++) put(scene, postG, postM, V(x1 + (x2 - x1) * i / n, 1.15, z1 + (z2 - z1) * i / n), 0.05);
    const tex = meshTex.clone(); tex.needsUpdate = true; tex.repeat.set(len / 1.2, 1.6);
    const net = put(scene, new T.PlaneGeometry(len, 2), new T.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.2, side: T.DoubleSide, metalness: 0.5, roughness: 0.5 }), V((x1 + x2) / 2, 1.1, (z1 + z2) / 2), 0.05, false);
    net.rotation.y = ang;
    const top = put(scene, new T.BoxGeometry(len, 0.05, 0.05), postM, V((x1 + x2) / 2, 2.15, (z1 + z2) / 2), 0.05, false); top.rotation.y = ang;
  };
  fence(-34, -16.8, 13.6, -16.8); fence(17.6, -16.8, 34, -16.8); fence(-34, -16.8, -34, 16.8); fence(34, -16.8, 34, 16.8); fence(-34, 16.8, -5, 16.8); fence(3, 16.8, 34, 16.8);
  // portail coulissant + détecteur
  for (const x of [-5, 3]) add(new T.BoxGeometry(0.3, 2.6, 0.3), 0x8a98a5, V(x, 1.3, 16.8), 0.05, { metalness: 0.5 });
  const gate = new T.Group(); gate.position.set(-1, 0, 16.8); scene.add(gate);
  put(gate, new T.BoxGeometry(7.8, 0.12, 0.1), postM, V(0, 2.1, 0), 0.05); put(gate, new T.BoxGeometry(7.8, 0.12, 0.1), postM, V(0, 0.25, 0), 0.05);
  for (let i = 0; i < 27; i++) put(gate, new T.BoxGeometry(0.05, 1.85, 0.05), postM, V(-3.9 + i * 0.3, 1.18, 0), 0.05, false);
  W.gateSensor = add(new T.SphereGeometry(0.16, 12, 10), 0x441111, V(3, 2.75, 16.8), 0.2, { emissive: C.red, emissiveIntensity: 0 });
  // portillon nord (bouge au vent, scénario 4)
  W.wicket = new T.Group(); W.wicket.position.set(13.6, 0, -16.8); scene.add(W.wicket);
  put(W.wicket, new T.BoxGeometry(4, 0.08, 0.06), postM, V(2, 2.0, 0), 0.05); put(W.wicket, new T.BoxGeometry(4, 0.08, 0.06), postM, V(2, 0.2, 0), 0.05);
  for (let i = 0; i < 14; i++) put(W.wicket, new T.BoxGeometry(0.04, 1.8, 0.04), postM, V(0.15 + i * 0.28, 1.1, 0), 0.05, false);

  // ---- bâtiment industriel (bardage, portes sectionnelles, bureaux)
  const clad = ribs('#7d8b96', 'rgba(40,50,58,.55)', 22);
  clad.repeat.set(4, 1);
  const cladM = std(0xffffff, { map: clad, roughness: 0.6, metalness: 0.35 });
  put(scene, new T.BoxGeometry(23, 7, 14), cladM, V(-0.5, 3.5, -5.2), 0.15);
  put(scene, new T.BoxGeometry(23.4, 0.4, 14.4), std(0x4a555e, { metalness: 0.3 }), V(-0.5, 7.15, -5.2), 0.15);
  put(scene, new T.BoxGeometry(23, 0.9, 0.05), std(0x2c5f8a, { metalness: 0.3 }), V(-0.5, 6.3, 1.83), 0.1, false); // bandeau
  const doorTex = ribs('#c9ced2', 'rgba(60,70,80,.5)', 9, false);
  W.windows = [];
  for (const x of [-9.5, -5.5, -1.5]) { put(scene, new T.BoxGeometry(3.4, 4.2, 0.08), std(0xffffff, { map: doorTex, metalness: 0.3 }), V(x, 2.1, 1.85), 0.1); add(new T.BoxGeometry(3.6, 0.4, 1.4), 0x3b444b, V(x, 0.2, 2.5), 0.05); }
  for (let i = 0; i < 5; i++) { const w = put(scene, new T.PlaneGeometry(1.6, 1.1), std(0x1c2833, { emissive: 0xffd59a, emissiveIntensity: 0, roughness: 0.2, metalness: 0.5 }), V(2.5 + i * 1.8, 4.6, 1.86), 0.1, false); W.windows.push(w); }
  add(new T.BoxGeometry(1.2, 2.2, 0.08), 0x2e3a44, V(9.6, 1.1, 1.86), 0.1);
  // équipements de toiture
  for (const [x, z] of [[-8, -9], [-3, -9], [-8, -2]]) { add(new T.BoxGeometry(2.2, 1.1, 1.6), 0xa9b2b9, V(x, 7.9, z), 0.35, { metalness: 0.5, roughness: 0.4 }); add(new T.CylinderGeometry(0.5, 0.5, 0.1, 18), 0x30383e, V(x, 8.5, z), 0.4); }

  // ---- station DJI Dock (proportions réelles x 2,2)
  const S = 2.2, dock = new T.Group(); dock.position.set(8.2, 7.35, -9.5); scene.add(dock);
  const shellM = std(0xe9edf0, { roughness: 0.45, metalness: 0.1 }), darkM = std(0x2b3136, { roughness: 0.6 });
  const BL = 0.64 * S, BW = 0.745 * S, BH = 0.47 * S, CH = 0.3 * S;
  put(dock, new T.BoxGeometry(BL, 0.08 * S, BW), darkM, V(0, 0.04 * S, 0), 0.2);
  put(dock, new T.BoxGeometry(BL, BH - 0.08 * S, BW), shellM, V(0, 0.08 * S + (BH - 0.08 * S) / 2, 0), 0.25);
  for (let i = 0; i < 6; i++) put(dock, new T.BoxGeometry(0.02, 0.06, BW * 0.5), darkM, V(-BL / 2 - 0.01, 0.35 + i * 0.09, 0), 0.2, false); // grilles d'aération
  put(dock, new T.BoxGeometry(BL * 0.9, 0.04, BW * 0.9), std(0x1d2226, { roughness: 0.5 }), V(0, BH + 0.02, 0), 0.25, false); // aire d'atterrissage
  const padMark = put(dock, new T.RingGeometry(0.32, 0.38, 40), new T.MeshBasicMaterial({ color: 0xdfe4e8 }), V(0, BH + 0.045, 0), 0.2, false); padMark.rotation.x = -Math.PI / 2;
  put(dock, new T.CylinderGeometry(0.03, 0.03, 1.5, 8), darkM, V(-BL / 2 + 0.1, BH + 0.75, BW / 2 - 0.1), 0.1); // mât météo
  put(dock, new T.BoxGeometry(0.16, 0.12, 0.16), shellM, V(-BL / 2 + 0.1, BH + 1.5, BW / 2 - 0.1), 0.1);
  for (const z of [-0.35, 0.35]) put(dock, new T.CylinderGeometry(0.025, 0.025, 0.7, 6), darkM, V(BL / 2 - 0.08, BH + 0.35, z), 0.1, false); // antennes
  W.dockLight = put(dock, new T.BoxGeometry(BL * 0.7, 0.04, 0.02), std(0x331a00, { emissive: C.orange, emissiveIntensity: 0 }), V(0, BH - 0.12, BW / 2 + 0.01), 0.3, false);
  W.dockPos = V(8.2, 7.35 + BH + 0.2, -9.5);
  W.lids = [];
  for (const s of [-1, 1]) {
    const piv = new T.Group(); piv.position.set(s * BL / 2, BH, 0); dock.add(piv);
    put(piv, new T.BoxGeometry(BL / 2, CH, BW), shellM, V(-s * BL / 4, CH / 2, 0), 0.15);
    put(piv, new T.BoxGeometry(BL / 2 + 0.01, 0.03, BW + 0.01), darkM, V(-s * BL / 4, CH * 0.55, 0), 0.15, false);
    piv.userData.s = s; W.lids.push(piv);
  }
  W.dockOpen = 0; W.lidAngle = 2.95;

  // ---- local technique
  const louv = ribs('#8a959e', 'rgba(30,38,44,.6)', 14, false);
  put(scene, new T.BoxGeometry(7.6, 3, 4.6), std(0xffffff, { map: ribs('#9aa4ac', 'rgba(50,60,68,.45)', 16) , metalness: 0.3, roughness: 0.6 }), V(16.4, 1.5, -7.9), 0.12);
  put(scene, new T.BoxGeometry(7.9, 0.2, 4.9), std(0x4a555e), V(16.4, 3.1, -7.9), 0.12);
  add(new T.BoxGeometry(1.3, 2.2, 0.06), 0x37424b, V(16.4, 1.1, -5.58), 0.1, { metalness: 0.4 });
  put(scene, new T.BoxGeometry(1.4, 0.9, 0.06), std(0xffffff, { map: louv }), V(13.9, 2.1, -5.58), 0.15, false);
  W.techSensor = add(new T.SphereGeometry(0.14, 12, 10), 0x441111, V(17.4, 2.45, -5.52), 0.2, { emissive: C.red, emissiveIntensity: 0 });

  // ---- conteneurs maritimes
  const contCols = ['#8a4a35', '#2f5d7a', '#5d6e3f', '#9a7b33', '#3d4f63', '#7a3a3a'];
  contCols.forEach((c, i) => {
    const m = std(0xffffff, { map: ribs(c, 'rgba(0,0,0,.35)', 26), roughness: 0.7, metalness: 0.3 });
    put(scene, new T.BoxGeometry(6.1, 2.6, 2.44), m, V(-27.6 + (i % 2) * 6.6, 1.3 + (i === 4 ? 2.6 : 0), -13 + Math.floor(i / 2) * 3.2 - (i === 4 ? 3.2 : 0)), 0.08);
  });

  // ---- voitures
  W.cars = [];
  const carCols = [0x8b98a3, 0x2f4f6b, 0x8a3434, 0xd6d9dc];
  [-29, -25, -21, -17].forEach((x, i) => {
    const g = new T.Group(); g.position.set(x, 0, 11); g.rotation.y = 0.02 * (i - 1.5); scene.add(g);
    const paint = std(carCols[i], { roughness: 0.35, metalness: 0.6 });
    const b = put(g, new T.BoxGeometry(1.8, 0.62, 4.3), paint, V(0, 0.55, 0), 0.1);
    put(g, new T.BoxGeometry(1.62, 0.55, 2.2), std(0x1b242b, { roughness: 0.15, metalness: 0.6 }), V(0, 1.12, -0.25), 0.1);
    put(g, new T.BoxGeometry(1.66, 0.06, 2.0), paint, V(0, 1.42, -0.25), 0.1, false);
    for (const [wx, wz] of [[-0.86, 1.35], [0.86, 1.35], [-0.86, -1.35], [0.86, -1.35]]) { const w = put(g, new T.CylinderGeometry(0.34, 0.34, 0.24, 14), std(0x15181b), V(wx, 0.34, wz), 0.1); w.rotation.z = Math.PI / 2; }
    for (const lx of [-0.6, 0.6]) { put(g, new T.BoxGeometry(0.4, 0.12, 0.04), std(0x441010, { emissive: 0x550000, emissiveIntensity: 0.3 }), V(lx, 0.7, 2.16), 0.1, false); put(g, new T.BoxGeometry(0.42, 0.12, 0.04), std(0xd8dde2), V(lx, 0.7, -2.16), 0.1, false); }
    W.cars.push(b);
  });

  // ---- centrale solaire
  const cellTex = canvasTex((g, w, h) => { g.fillStyle = '#16325a'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(190,210,235,.35)'; g.lineWidth = 2; for (let x = 0; x <= w; x += w / 12) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += h / 3) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } }, 256, 64);
  const panelM = std(0xffffff, { map: cellTex, roughness: 0.2, metalness: 0.4 });
  W.panels = [];
  for (let i = 0; i < 10; i++) {
    const z = -13.4 + i * 2.75;
    const p = put(scene, new T.BoxGeometry(9.4, 0.05, 1.6), panelM, V(27.7, 1.15, z), 0.08); p.rotation.x = -0.42; W.panels.push(p);
    put(scene, new T.BoxGeometry(9.5, 0.08, 0.06), postM, V(27.7, 0.82, z + 0.72), 0.05, false);
    for (const x of [23.4, 27.7, 32]) { put(scene, new T.BoxGeometry(0.07, 0.95, 0.07), postM, V(x, 0.48, z + 0.55), 0.05, false); put(scene, new T.BoxGeometry(0.07, 1.6, 0.07), postM, V(x, 0.8, z - 0.55), 0.05, false); }
  }
  add(new T.BoxGeometry(1.6, 2.1, 1.2), 0xd3d8dc, V(22, 1.05, 14), 0.3, { metalness: 0.3 }); // onduleur

  // ---- lampadaires (lumière dirigée au sol)
  W.lamps = [];
  for (const [x, z] of [[-12, 14.5], [8, 14.5], [-31.5, -1], [14, -2]]) {
    add(new T.CylinderGeometry(0.07, 0.11, 6, 8), 0x5f6b74, V(x, 3, z), 0.05, { metalness: 0.6 });
    add(new T.BoxGeometry(1.2, 0.08, 0.1), 0x5f6b74, V(x + 0.5, 5.95, z), 0.05);
    const head = add(new T.BoxGeometry(0.6, 0.12, 0.32), 0x222222, V(x + 1, 5.9, z), 0.3, { emissive: 0xffc58a, emissiveIntensity: 1 });
    const l = new T.SpotLight(0xffc58a, 0, 26, 0.95, 0.6, 1.4); l.position.set(x + 1, 5.8, z); l.target.position.set(x + 1, 0, z); scene.add(l); scene.add(l.target);
    W.lamps.push([l, head]);
  }

  // ---- arbres et haies autour du site
  const trunkM = std(0x4a3a2c), leafM = [std(0x2f4a2a, { roughness: 0.9 }), std(0x3a5a30, { roughness: 0.9 }), std(0x27402a, { roughness: 0.9 })];
  const treeAt = (x, z, s) => { put(scene, new T.CylinderGeometry(0.15 * s, 0.22 * s, 2.2 * s, 6), trunkM, V(x, 1.1 * s, z), 0.15); const c = put(scene, new T.IcosahedronGeometry(1.6 * s, 0), leafM[Math.abs(Math.round(x * z)) % 3], V(x, 3.1 * s, z), 0.2); c.scale.y = 1.25; c.rotation.y = x; };
  [[-40, -22, 1.2], [-44, -8, 1], [-41, 8, 1.3], [-46, 20, 1.1], [-20, -24, 1], [-6, -23, 1.3], [8, -25, 1.1], [24, -23, 1.2], [40, -18, 1.3], [44, -2, 1], [41, 12, 1.2], [46, 24, 1], [14, 24, 1.1], [26, 25, 1.3], [-18, 24, 1.2], [-30, 26, 1]].forEach(([x, z, s]) => treeAt(x, z, s));
  for (let x = -32; x < 34; x += 1.6) { const h = put(scene, new T.IcosahedronGeometry(0.8, 0), leafM[Math.abs(Math.round(x * 7)) % 3], V(x, 0.55, -18), 0.15, false); h.scale.set(1, 0.7, 0.8); }

  // ---- intrus : silhouette humaine sans visage, animée en marchant
  const cloth = std(0x3a4148, { roughness: 0.95 }), cloth2 = std(0x24292e, { roughness: 0.95 });
  const human = new T.Group(); human.visible = false; scene.add(human);
  const limb = (r, l, m, pos) => { const piv = new T.Group(); piv.position.copy(pos); human.add(piv); put(piv, new T.CapsuleGeometry(r, l, 4, 8), m, V(0, -l / 2 - r, 0), 1); return piv; };
  W.legs = [limb(0.11, 0.72, cloth2, V(-0.13, 0.98, 0)), limb(0.11, 0.72, cloth2, V(0.13, 0.98, 0))];
  put(human, new T.CapsuleGeometry(0.22, 0.42, 4, 10), cloth, V(0, 1.32, 0), 1);
  W.arms = [limb(0.075, 0.55, cloth, V(-0.3, 1.58, 0)), limb(0.075, 0.55, cloth, V(0.3, 1.58, 0))];
  put(human, new T.SphereGeometry(0.15, 14, 12), std(0x2a2f34), V(0, 1.86, 0), 1);
  put(human, new T.SphereGeometry(0.175, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), cloth, V(0, 1.88, -0.02), 1); // capuche
  W.intruder = human;

  // ---- feu
  W.fireCore = put(scene, new T.SphereGeometry(0.45, 12, 10), new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), V(28.4, 0.9, 1.4), 1, false); W.fireCore.visible = false;
  // flammes : langues de feu coniques + sprites en goutte, animées
  const flameTex = canvasTex((g, w, h) => { const r = g.createRadialGradient(w / 2, h * 0.72, 2, w / 2, h * 0.6, w * 0.5); r.addColorStop(0, 'rgba(255,250,210,1)'); r.addColorStop(0.25, 'rgba(255,200,80,.95)'); r.addColorStop(0.55, 'rgba(255,110,20,.75)'); r.addColorStop(1, 'rgba(200,40,0,0)'); g.fillStyle = r; g.beginPath(); g.moveTo(w / 2, 0); g.bezierCurveTo(w * 0.92, h * 0.45, w * 0.95, h * 0.95, w / 2, h); g.bezierCurveTo(w * 0.05, h * 0.95, w * 0.08, h * 0.45, w / 2, 0); g.fill(); }, 64, 128);
  W.hotspot = new T.Sprite(new T.SpriteMaterial({ map: glowTex('255,110,20'), blending: T.AdditiveBlending, depthWrite: false, transparent: true }));
  W.hotspot.material.depthTest = false; W.hotspot.renderOrder = 4; W.hotspot.position.set(28.4, 1.2, 1.4); W.hotspot.visible = false; W.hotspot.userData.skipThermal = true; scene.add(W.hotspot);
  W.flames = new T.Group(); W.flames.position.set(28.4, 0.75, 1.4); W.flames.visible = false; W.flames.userData.skipThermal = true; scene.add(W.flames);
  for (let i = 0; i < 9; i++) {
    const f = new T.Sprite(new T.SpriteMaterial({ map: flameTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true }));
    const a = i * 2.4, r = i === 0 ? 0 : 0.25 + (i % 3) * 0.18;
    f.userData = { x: Math.cos(a) * r, z: Math.sin(a) * r, h: 1.6 - r * 1.2, ph: i * 1.7, skipThermal: true };
    W.flames.add(f);
  }
  const embTex = glowTex('255,170,60');
  W.embers = [];
  for (let i = 0; i < 14; i++) { const e = new T.Sprite(new T.SpriteMaterial({ map: embTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true })); e.userData = { t: i / 14, x: (Math.random() - 0.5) * 0.8, skipThermal: true }; e.scale.set(0.18, 0.18, 1); W.flames.add(e); W.embers.push(e); }
  W.fireGlow = new T.Sprite(new T.SpriteMaterial({ map: glowTex('255,120,30'), blending: T.AdditiveBlending, depthWrite: false, transparent: true }));
  W.fireGlow.position.set(28.4, 1.4, 1.4); W.fireGlow.scale.set(5, 5, 1); W.fireGlow.visible = false; scene.add(W.fireGlow);
  W.fireLight = new T.PointLight(0xff7a20, 0, 18, 1.5); W.fireLight.position.set(28.4, 2, 1.4); scene.add(W.fireLight);
  const smokeTex = glowTex('150,155,160');
  W.smoke = [];
  for (let i = 0; i < 26; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0 })); s.userData.t = i / 26; s.visible = false; scene.add(s); W.smoke.push(s); }
  W.smokeOn = 0;
  // ---- anneaux d'alerte
  W.rings = {};
  for (const [k, col] of [['red', C.red], ['green', C.green], ['orange', C.orange]]) {
    const r = new T.Mesh(new T.RingGeometry(2.2, 2.7, 48), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, side: T.DoubleSide, depthWrite: false }));
    r.rotation.x = -Math.PI / 2; r.visible = false; r.userData.skipThermal = true; scene.add(r); W.rings[k] = r;
  }
  // ---- circuit de ronde + points de contrôle
  W.patrolPts = [V(0, 14, -5), V(-24, 14, -9), V(-33, 14, 2), V(-21, 14, 10), V(-1, 14, 17.5), V(27.5, 14, 11), V(27.5, 14, -12)];
  const loop = [W.dockPos.clone().setY(14), ...W.patrolPts, W.dockPos.clone().setY(14)];
  W.patrolCurve = new T.CatmullRomCurve3(loop, false, 'centripetal', 0.2);
  const lg = new T.BufferGeometry().setFromPoints(W.patrolCurve.getPoints(160));
  W.patrolLine = new T.Line(lg, new T.LineDashedMaterial({ color: C.orange, dashSize: 1.2, gapSize: 0.8 }));
  W.patrolLine.computeLineDistances(); W.patrolLine.visible = false; W.patrolLine.userData.skipThermal = true; scene.add(W.patrolLine);
  { const gp = W.patrolCurve.getSpacedPoints(120).map(p => V(p.x, 0.07, p.z)), half = 3.6, pos = [];
    for (let i = 0; i < gp.length - 1; i++) {
      const d = gp[i + 1].clone().sub(gp[i]).normalize(), n = V(-d.z, 0, d.x).multiplyScalar(half);
      const a1 = gp[i].clone().add(n), a2 = gp[i].clone().sub(n), b1 = gp[i + 1].clone().add(n), b2 = gp[i + 1].clone().sub(n);
      pos.push(a1.x, a1.y, a1.z, a2.x, a2.y, a2.z, b1.x, b1.y, b1.z, a2.x, a2.y, a2.z, b2.x, b2.y, b2.z, b1.x, b1.y, b1.z);
    }
    const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); W.sweptCount = pos.length / 3; sg.setDrawRange(0, 0);
    W.swept = new T.Mesh(sg, new T.MeshBasicMaterial({ color: 0xd5dde3, transparent: true, opacity: 0.22, depthWrite: false, side: T.DoubleSide }));
    W.swept.visible = false; W.swept.userData.skipThermal = true; W.swept.renderOrder = 2; scene.add(W.swept);
    W.foot = new T.Mesh(new T.CircleGeometry(4.2, 40), new T.MeshBasicMaterial({ color: 0xe8eef2, transparent: true, opacity: 0.28, depthWrite: false }));
    W.foot.rotation.x = -Math.PI / 2; W.foot.visible = false; W.foot.userData.skipThermal = true; W.foot.renderOrder = 3; scene.add(W.foot); }
  W.checks = W.patrolPts.map((p, i) => { const s = new T.Sprite(new T.SpriteMaterial({ map: numTex(i + 1, '#FF9A3D'), depthTest: false })); s.position.copy(p).add(V(0, 1.6, 0)); s.scale.set(1.8, 1.8, 1); s.visible = false; s.userData.skipThermal = true; s.renderOrder = 5; scene.add(s); return s; });
  W.checkDone = W.patrolPts.map((p, i) => numTex(i + 1, '#3DDC84'));
  W.checkTodo = W.patrolPts.map((p, i) => numTex(i + 1, '#FF9A3D'));
  // ---- chemin d'accès des secours (scénario feu)
  const ap = new T.CatmullRomCurve3([V(-1, 0.15, 40), V(-1, 0.15, 20), V(18, 0.15, 15.2), V(21.5, 0.15, 6), V(25.5, 0.15, 2)]);
  W.access = new T.Mesh(new T.TubeGeometry(ap, 80, 0.35, 6, false), new T.MeshBasicMaterial({ color: C.green, transparent: true, opacity: 0.85 }));
  W.access.visible = false; W.access.userData.skipThermal = true; scene.add(W.access);

  // ---- drone (gabarit Matrice série D : bras fixes, nacelle triple caméra à l'avant)
  const drone = new T.Group(); scene.add(drone); W.drone = drone;
  const dgrey = std(0x3a3f45, { roughness: 0.45, metalness: 0.2 }), dlight = std(0x5a6068, { roughness: 0.4, metalness: 0.2 }), black = std(0x121518, { roughness: 0.5 });
  put(drone, new T.BoxGeometry(0.46, 0.2, 0.7), dgrey, V(0, 0, 0), 0.6);
  put(drone, new T.BoxGeometry(0.4, 0.08, 0.5), dlight, V(0, 0.13, -0.04), 0.6);
  put(drone, new T.BoxGeometry(0.34, 0.12, 0.22), black, V(0, -0.02, -0.4), 0.7); // batterie
  W.props = [];
  const arms = [[0.46, 0.4], [-0.46, 0.4], [0.42, -0.38], [-0.42, -0.38]];
  for (const [x, z] of arms) {
    const a = put(drone, new T.BoxGeometry(Math.hypot(x, z), 0.06, 0.07), dgrey, V(x / 2, 0.02, z / 2), 0.4); a.rotation.y = -Math.atan2(z, x);
    put(drone, new T.CylinderGeometry(0.06, 0.07, 0.12, 12), black, V(x, 0.07, z), 0.8);
    const pr = new T.Group(); pr.position.set(x, 0.15, z); drone.add(pr);
    for (const sgn of [1, -1]) { const bl = put(pr, new T.BoxGeometry(0.33, 0.012, 0.05), black, V(sgn * 0.165, 0, 0), 0.3, false); bl.rotation.x = sgn * 0.15; }
    W.props.push(pr);
  }
  const gimbal = new T.Group(); gimbal.position.set(0, -0.12, 0.42); drone.add(gimbal);
  put(gimbal, new T.BoxGeometry(0.22, 0.16, 0.14), black, V(0, -0.04, 0), 0.6);
  for (const [lx, r] of [[-0.06, 0.035], [0.02, 0.028], [0.075, 0.022]]) { const l = put(gimbal, new T.CylinderGeometry(r, r, 0.03, 16), std(0x0a0d10, { roughness: 0.1, metalness: 0.8 }), V(lx, -0.04, 0.075), 0.6, false); l.rotation.x = Math.PI / 2; }
  W.navR = new T.Mesh(new T.SphereGeometry(0.035, 8, 6), new T.MeshBasicMaterial({ color: C.red })); W.navR.position.set(-0.46, 0.06, 0.45); drone.add(W.navR);
  W.navG = new T.Mesh(new T.SphereGeometry(0.035, 8, 6), new T.MeshBasicMaterial({ color: C.green })); W.navG.position.set(0.46, 0.06, 0.45); drone.add(W.navG);
  const beacon = new T.Mesh(new T.SphereGeometry(0.04, 8, 6), new T.MeshBasicMaterial({ color: 0xffffff })); beacon.position.set(0, 0.19, 0); drone.add(beacon); W.beacon = beacon;
  W.droneHalo = new T.Sprite(new T.SpriteMaterial({ map: glowTex('255,154,61'), blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 }));
  W.droneHalo.scale.set(3.2, 3.2, 1); W.droneHalo.userData.skipThermal = true; drone.add(W.droneHalo);

  // ---- projecteur (cône lumineux) et haut-parleur (ondes) — scénario intrusion
  W.spot = new T.SpotLight(0xfff1d6, 0, 45, 0.22, 0.5, 1.2); scene.add(W.spot); scene.add(W.spot.target);
  const coneGeo = new T.ConeGeometry(1, 1, 32, 1, true); coneGeo.translate(0, -0.5, 0);
  W.cone = new T.Mesh(coneGeo, new T.MeshBasicMaterial({ color: 0xfff1d6, transparent: true, opacity: 0.13, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
  W.cone.visible = false; W.cone.userData.skipThermal = true; scene.add(W.cone);
  const waveTex = canvasTex((g, w) => { g.strokeStyle = 'rgba(255,154,61,1)'; g.lineWidth = 7; g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 6, 0, 7); g.stroke(); });
  W.waves = [0, 1, 2].map(i => { const sp = new T.Sprite(new T.SpriteMaterial({ map: waveTex, transparent: true, depthWrite: false, opacity: 0 })); sp.userData.phase = i / 3; sp.userData.skipThermal = true; sp.visible = false; scene.add(sp); return sp; });

  // ---- ciel de nuit : étoiles + lune
  const starG = new T.BufferGeometry(), sp = [];
  for (let i = 0; i < 900; i++) { const th = Math.random() * Math.PI * 2, ph = Math.random() * 1.2; const r = 190; sp.push(r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) * 0.6 + 20, r * Math.sin(ph) * Math.sin(th)); }
  starG.setAttribute('position', new T.Float32BufferAttribute(sp, 3));
  W.stars = new T.Points(starG, new T.PointsMaterial({ color: 0xdfe8f2, size: 0.9, sizeAttenuation: true, transparent: true, opacity: 0.8, fog: false }));
  W.stars.userData.skipThermal = true; scene.add(W.stars);
  W.moon = new T.Sprite(new T.SpriteMaterial({ map: glowTex('225,232,245'), transparent: true, depthWrite: false, fog: false }));
  W.moon.position.set(-90, 80, -120); W.moon.scale.set(22, 22, 1); W.moon.userData.skipThermal = true; scene.add(W.moon);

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
  <div class="dsv-actions"><div class="dsv-dn" role="group" aria-label="Ambiance"><button type="button" data-dn="jour">☀ Jour</button><button type="button" data-dn="nuit">☾ Nuit</button></div><button class="dsv-auto" type="button" aria-pressed="false">▶ Lecture automatique</button>${opts.full ? '<a class="dsv-full" href="/surveillance">✕ Quitter</a>' : '<a class="dsv-full" href="/surveillance-demo">⛶ Plein écran</a>'}</div></div>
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
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.ACESFilmicToneMapping;
  stage.prepend(renderer.domElement);
  const hemi = new T.HemisphereLight(0xbcd2e8, 0x1a2a22, 0.4); scene.add(hemi);
  const sun = new T.DirectionalLight(0xbcd0ff, 0.6); sun.position.set(-40, 60, 30); scene.add(sun);
  sun.castShadow = true; const small = window.innerWidth < 760; sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); if (small) renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5)); Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 40, bottom: -40, near: 10, far: 200 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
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
      W.lamps.forEach(([l, h]) => { l.intensity = 70 * night; h.material.emissiveIntensity = night; });
      W.stars.material.opacity = 0.8 * night; W.moon.material.opacity = night;
      W.windows.forEach((w, i) => { w.material.emissiveIntensity = (i % 3 === 1 ? 0.9 : 0.15) * night; });
      W.droneHalo.material.opacity = 0.55 * night;
    }, instant);
  }
  function dock(open, instant) {
    const from = W.dockOpen, to = open ? 1 : 0;
    tween(1.2, k => { W.dockOpen = from + (to - from) * ease(k); W.lids.forEach(p => { p.rotation.z = p.userData.s * -W.lidAngle * W.dockOpen; }); }, instant);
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
    const curve = path([start.setY(0), ...points.map(p => V(p[0], 0, p[1]))]);
    tween(dur, k => W.intruder.position.copy(curve.getPointAt(k)), instant);
  }
  function ring(color, pos) { for (const k in W.rings) W.rings[k].visible = false; if (color) { W.rings[color].visible = true; W.rings[color].position.set(pos[0], 0.08, pos[1]); } }
  function battery(instant) { tween(2.2, k => { W.dockLight.material.emissiveIntensity = k < 1 ? 2 * Math.abs(Math.sin(k * 9)) : 0; }, instant); }
  let forced = null; const syncDN = n => root.querySelectorAll('.dsv-dn button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.dn === 'nuit') === !!n ? 'true' : 'false'));
  root.querySelectorAll('.dsv-dn button').forEach(b => (b.onclick = () => { forced = b.dataset.dn === 'nuit'; setNight(forced, false); syncDN(forced); show(); }));
  let pipTarget = V(0, 0, 0), alarm = null, wind = 0, checksDone = 0, deter = 0;

  function reset(sc) {
    tweens = [];
    W.drone.position.copy(W.dockPos); W.drone.rotation.set(0, 0, 0); W.flying = false; dock(false, true);
    W.intruder.visible = false; W.intruder.position.set(-1, 0, 26); ring(null);
    W.fireCore.visible = W.fireGlow.visible = false; W.fireLight.intensity = 0; W.smokeOn = 0; W.smoke.forEach(s => (s.visible = false));
    W.patrolLine.visible = false; W.checks.forEach((c, i) => { c.visible = false; c.material.map = W.checkTodo[i]; }); checksDone = 0;
    W.swept.visible = false; W.swept.geometry.setDrawRange(0, 0); W.foot.visible = false;
    W.access.visible = false; alarm = null; wind = 0; deter = 0; W.wicket.rotation.y = 0;
    W.gateSensor.material.emissiveIntensity = 0; W.techSensor.material.emissiveIntensity = 0; W.dockLight.material.emissiveIntensity = 0;
    W.cars.forEach(c => (c.userData.heat = 0.1));
    setNight(forced === null ? sc.nuit : forced, true);
    syncDN(forced === null ? sc.nuit : forced);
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
      (ins) => { deter = 0; alarm = null; W.gateSensor.material.emissiveIntensity = 0; W.intruder.visible = false; fly([[4, 14, -4], [8.2, 12, -9.5], [8.2, 8.58, -9.5]], 4.5, ins); afterLand(ins); },
    ],
    feu: [
      (ins) => { W.drone.position.set(27.7, 14, -14); W.flying = true; dock(true, true); fly([[27.7, 14, -6], [27.7, 14, -1]], 5, ins); },
      (ins) => { W.fireCore.visible = true; W.fireLight.intensity = 0; ring('orange', [28.4, 1.4]); pipTarget = W.fireCore.position; fly([[27.7, 13, 0]], 2, ins); },
      (ins) => { fly([[27, 9, 3], [26.5, 7, 4.5]], 3, ins); },
      (ins) => { W.fireGlow.visible = true; W.fireLight.intensity = 25; W.smokeOn = 1; ring('red', [28.4, 1.4]); },
      () => {},
      (ins) => { W.access.visible = false; pipTarget = W.fireCore.position; fly([[14, 16, -4], [8.2, 12, -9.5], [8.2, 8.58, -9.5]], 4, ins); afterLand(ins, () => { dock(true, ins); fly([[8.2, 15, -9.5], [20, 16, -2], [26.5, 14, 4]], 5, ins); }); },
    ],
    ronde: [
      () => { W.patrolLine.visible = true; W.checks.forEach(c => (c.visible = true)); },
      (ins) => { dock(true, ins); fly([[8.2, 11, -9.5], [8.2, 14, -9.5]], 3, ins, false); },
      (ins) => {
        const all = W.patrolCurve.getSpacedPoints(120), pts = all.slice(1).map(p => [p.x, p.y, p.z]);
        fly(pts, 13, ins); pipTarget = 'follow'; W.swept.visible = true; W.foot.visible = !ins;
        const marks = W.patrolPts.map(cp => { let bi = 0; all.forEach((p, i) => { if (p.distanceTo(cp) < all[bi].distanceTo(cp)) bi = i; }); return Math.min(0.97, bi / (all.length - 1)); });
        tween(13, k => { const e = ease(k); W.swept.geometry.setDrawRange(0, Math.floor(e * W.sweptCount / 6) * 6); marks.forEach((m, i) => { if (e >= m && W.checks[i].material.map !== W.checkDone[i]) { W.checks[i].material.map = W.checkDone[i]; W.checks[i].material.needsUpdate = true; } }); if (k >= 1) W.foot.visible = false; }, ins);
      },
      (ins) => { W.cars[2].userData.heat = 0.75; fly([[-19, 12, 9]], 2.5, ins); pipTarget = W.cars[2].parent.position; ring('green', [-19, 11]); },
      (ins) => { ring(null); fly([[-6, 14, 2], [8.2, 12, -9.5], [8.2, 8.58, -9.5]], 4.5, ins); afterLand(ins); },
      (ins) => { setNight(false, ins); syncDN(false); W.patrolLine.visible = false; W.swept.visible = false; W.checks.forEach(c => (c.visible = false)); },
    ],
    technique: [
      () => { alarm = W.techSensor; },
      (ins) => { dock(true, ins); fly([[8.2, 12, -9.5], [13, 9, -6], [16.4, 7, -1.5]], 4.5, ins, true); pipTarget = V(16.4, 1.2, -6); },
      (ins) => { wind = 1; fly([[16.4, 6, -11]], 2.5, ins); pipTarget = V(15.6, 1, -14.5); },
      (ins) => { alarm = null; W.techSensor.material.emissiveIntensity = 0; ring('green', [16.4, -7.9]); },
      (ins) => { ring(null); wind = 0; fly([[12, 10, -9], [8.2, 11, -9.5], [8.2, 8.58, -9.5]], 3.5, ins); afterLand(ins); },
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
    const badge = $('.dsv-badge'), mismatch = forced !== null && forced !== sc.nuit && /\d\d:\d\d/.test(st.badge || ''); badge.textContent = st.badge || ''; badge.style.display = st.badge && !mismatch ? '' : 'none';
    pipEl.classList.toggle('on', !!st.pip); pipEl.classList.toggle('poste', !!st.poste);
    $('.dsv-pip-name').textContent = st.pip === 'thermal' ? 'Caméra du drone · thermique' : 'Caméra du drone';
    phoneEl.classList.toggle('on', !!st.phone); phoneEl.classList.toggle('alerte', !!st.alerte);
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
    W.navR.visible = W.navG.visible = blink || !flying; W.beacon.visible = flying && Math.sin(now / 90) > 0.6;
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
    if (W.intruder.visible) {
      const pos = W.intruder.position, lp = W.lastHuman || pos.clone(), dx = pos.x - lp.x, dz = pos.z - lp.z, sp = Math.hypot(dx, dz) / Math.max(dt, 0.001);
      if (sp > 0.3) { W.walkPh = (W.walkPh || 0) + dt * Math.min(9, 3 + sp * 2); W.intruder.rotation.y = Math.atan2(dx, dz); }
      const a = sp > 0.3 ? Math.sin(W.walkPh) * 0.65 : 0;
      W.legs[0].rotation.x = a; W.legs[1].rotation.x = -a; W.arms[0].rotation.x = -a * 0.8; W.arms[1].rotation.x = a * 0.8;
      W.lastHuman = pos.clone();
    }
    if (W.foot.visible) W.foot.position.set(W.drone.position.x, 0.09, W.drone.position.z);
    W.flames.visible = W.fireGlow.visible;
    W.hotspot.visible = W.fireCore.visible && !W.fireGlow.visible;
    if (W.hotspot.visible) { const h = 2.6 + 0.6 * Math.sin(now / 180) + 0.25 * Math.sin(now / 47); W.hotspot.scale.set(h, h, 1); W.hotspot.material.opacity = 0.85 + 0.15 * Math.sin(now / 130); W.fireLight.intensity = 7 + 2 * Math.sin(now / 150); }
    if (W.fireGlow.visible) {
      const f = 4.6 + Math.sin(now / 90) * 0.5 + Math.sin(now / 37) * 0.3; W.fireGlow.scale.set(f, f, 1); W.fireLight.intensity = 22 + Math.sin(now / 70) * 6;
      W.flames.children.forEach(c => { const u = c.userData; if (u.h) { const fl = 0.8 + 0.25 * Math.sin(now / 70 + u.ph) + 0.12 * Math.sin(now / 23 + u.ph * 2); c.scale.set(1.25 * u.h * (0.9 + 0.1 * Math.sin(now / 50 + u.ph)), 2.7 * u.h * fl, 1); c.position.set(u.x * 1.4 + Math.sin(now / 160 + u.ph) * 0.07, 1.3 * u.h * fl, u.z * 1.4); } });
      W.embers.forEach(e => { const u = e.userData; u.t = (u.t + dt * 0.6) % 1; e.position.set(u.x + Math.sin(u.t * 12 + u.x * 9) * 0.25, 0.4 + u.t * 4, Math.cos(u.t * 9) * 0.2); e.material.opacity = 1 - u.t; });
    }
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
