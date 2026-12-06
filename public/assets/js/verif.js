/* Vectora — « Je ne suis pas un robot » maison (aucun service tiers, aucun cookie).
   Le serveur donne un défi signé (/api/defi) ; le navigateur cherche le nombre caché (SHA-256),
   ce qui prend environ une seconde. La réponse part avec le formulaire dans le champ « verif ». */
(function () {
  'use strict';
  var forms = Array.prototype.slice.call(document.querySelectorAll('form[action="/api/contact"], form#simu-form'));
  if (!forms.length) return;

  var css = '.vx-verif{grid-column:1/-1;display:flex;align-items:center;gap:12px;border:1px solid #C5CED6;border-radius:8px;padding:12px 14px;background:#F8FAFB;color:#0B1F2A;font-size:15px;font-weight:600;cursor:pointer;user-select:none;max-width:360px;box-sizing:border-box}' +
    '.vx-verif input{position:absolute;opacity:0;width:1px;height:1px}' +
    '.vx-verif .vx-case{flex:0 0 26px;height:26px;border:2px solid #7F92A3;border-radius:5px;background:#fff;display:flex;align-items:center;justify-content:center;box-sizing:border-box}' +
    '.vx-verif input:focus-visible+.vx-case{outline:3px solid rgba(255,122,0,.45);outline-offset:2px}' +
    '.vx-verif.encours .vx-case{border-color:#FF7A00;border-top-color:transparent;border-radius:50%;animation:vxtour .8s linear infinite}' +
    '.vx-verif.ok .vx-case{background:#1D7A45;border-color:#1D7A45}' +
    '.vx-verif.ok .vx-case:after{content:"";width:7px;height:13px;border:solid #fff;border-width:0 3px 3px 0;transform:rotate(45deg);margin-top:-3px}' +
    '.vx-verif .vx-etat{display:block;font-size:12px;font-weight:500;color:#556270;margin-top:2px}' +
    '.vx-verif.err{border-color:#B42318;background:#FDECEA}' +
    '@keyframes vxtour{to{transform:rotate(360deg)}}' +
    '@media (prefers-reduced-motion:reduce){.vx-verif.encours .vx-case{animation:none}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  function hex(buf) {
    var b = new Uint8Array(buf), s = '';
    for (var i = 0; i < b.length; i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16);
    return s;
  }
  // cherche n dans [0, max] tel que sha256(sel + n) = défi
  // dans un Web Worker (hors de la page, pour que la saisie reste fluide) ; sinon par petits paquets qui rendent la main
  function resoudre(d) {
    if (window.Worker) {
      return new Promise(function (ok, ko) {
        var w;
        try { w = new Worker('/assets/js/verif-calcul.js?v=1'); } catch (e) { ok(resoudreIci(d)); return; }
        w.onmessage = function (e) { w.terminate(); if (e.data && typeof e.data.n === 'number') ok(e.data.n); else ko(new Error('calcul')); };
        w.onerror = function () { w.terminate(); ok(resoudreIci(d)); };
        w.postMessage({ salt: d.salt, challenge: d.challenge, maxnumber: d.maxnumber });
      });
    }
    return resoudreIci(d);
  }
  function resoudreIci(d) {
    var enc = new TextEncoder(), lot = 50;
    function pause() { return new Promise(function (r) { setTimeout(r, 0); }); }
    function paquet(debut) {
      if (debut > d.maxnumber) return Promise.reject(new Error('introuvable'));
      var essais = [];
      for (var n = debut; n < debut + lot && n <= d.maxnumber; n++) {
        essais.push((function (n) {
          return crypto.subtle.digest('SHA-256', enc.encode(d.salt + n)).then(function (h) { return hex(h) === d.challenge ? n : -1; });
        })(n));
      }
      return Promise.all(essais).then(function (r) {
        for (var i = 0; i < r.length; i++) if (r[i] >= 0) return r[i];
        return pause().then(function () { return paquet(debut + lot); });
      });
    }
    return paquet(0);
  }
  function obtenir() {
    return fetch('/api/defi', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('defi');
      return r.json();
    }).then(function (d) {
      return resoudre(d).then(function (n) {
        var exp = +((d.salt.match(/\?e=(\d+)$/) || [])[1] || 0);
        return { valeur: btoa(JSON.stringify({ algorithm: d.algorithm, challenge: d.challenge, salt: d.salt, number: n, signature: d.signature })), expire: exp };
      });
    });
  }

  forms.forEach(function (f) {
    var simu = f.id === 'simu-form';
    var cache = document.createElement('input'); cache.type = 'hidden'; cache.name = 'verif'; f.appendChild(cache);
    var lab = document.createElement('label'); lab.className = 'vx-verif';
    lab.innerHTML = '<input type="checkbox"><span class="vx-case" aria-hidden="true"></span><span>Je ne suis pas un robot<span class="vx-etat" aria-live="polite">Cochez la case avant d’envoyer</span></span>';
    var caseVerif = lab.querySelector('input'), etat = lab.querySelector('.vx-etat');
    var bouton = f.querySelector('.simu-lock button[type=submit]') || f.querySelector('button[type=submit]');
    if (bouton && bouton.parentNode) bouton.parentNode.insertBefore(lab, bouton); else f.appendChild(lab);
    if (simu) lab.style.cssText = 'background:transparent;color:#fff;border-color:#3A5163;max-width:none';
    if (simu) etat.style.color = '#C3CED8';

    var travail = null, coche = false, envoiEnAttente = false, jeton = null;
    function lancer() {
      if (travail) return travail;
      travail = obtenir().then(function (j) { jeton = j; cache.value = j.valeur; return j; }, function (e) { travail = null; throw e; });
      return travail;
    }
    function valide() { return jeton && cache.value && jeton.expire * 1000 > Date.now() + 60000; }
    function majEtat() {
      lab.classList.remove('encours', 'ok', 'err');
      if (!coche) { caseVerif.checked = false; etat.textContent = 'Cochez la case avant d’envoyer'; return; }
      if (valide()) { lab.classList.add('ok'); caseVerif.checked = true; etat.textContent = 'Vérifié, vous pouvez envoyer'; }
      else { lab.classList.add('encours'); caseVerif.checked = true; etat.textContent = 'Vérification en cours…'; }
    }
    function nouveau() { jeton = null; cache.value = ''; travail = null; return lancer(); }
    function cocher() {
      coche = true; majEtat();
      lancer().then(function () {
        majEtat();
        if (envoiEnAttente) { envoiEnAttente = false; if (f.requestSubmit) f.requestSubmit(bouton || undefined); else f.submit(); }
      }, function () {
        coche = false; lab.classList.add('err'); caseVerif.checked = false;
        etat.textContent = 'La vérification n’a pas abouti : recochez la case.';
      });
    }
    caseVerif.addEventListener('change', function () { if (caseVerif.checked) cocher(); else { coche = false; majEtat(); } });
    // le calcul commence discrètement dès qu'on remplit le formulaire : la case se coche ensuite tout de suite
    f.addEventListener('focusin', function () { lancer().catch(function () {}); }, { once: true });

    f._vxApresEnvoi = function () { if (simu) { nouveau().then(majEtat, function () {}); majEtat(); } };
    f._vxPret = function () {
      if (!coche) { lab.classList.add('err'); etat.textContent = 'Cochez « Je ne suis pas un robot » pour envoyer.'; caseVerif.focus(); return false; }
      if (!valide()) {
        if (jeton) nouveau();   // défi expiré (page ouverte longtemps) : on en refait un
        envoiEnAttente = true; majEtat(); lancer().then(function () {
          majEtat();
          if (envoiEnAttente) { envoiEnAttente = false; if (f.requestSubmit) f.requestSubmit(bouton || undefined); else f.submit(); }
        }, function () {});
        return false;
      }
      return true;
    };
  });

  // avant tous les autres écouteurs (dont celui du simulateur)
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (!f || !f._vxPret) return;
    if (!f._vxPret()) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    setTimeout(f._vxApresEnvoi, 50);
  }, true);
})();
