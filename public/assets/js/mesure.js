/* Vectora — mesure d'audience Google Analytics 4, chargée UNIQUEMENT après accord du visiteur (règles CNIL).
   - Tant que GA_ID n'est pas un identifiant « G-… » valide, ce fichier ne fait rien (ni bandeau, ni cookie).
   - Refuser est aussi simple qu'accepter ; le choix est gardé 6 mois ; « Gestion des cookies » (pied de page) le rouvre.
   - Cookies Google limités à 13 mois. Événements suivis : envoi de formulaire, clic téléphone, e-mail, prise de rendez-vous. */
(function () {
  'use strict';
  var GA_ID = 'G-ZXZBV948M8';                       // identifiant de mesure GA4, ex. 'G-ABC123XYZ9'
  var CLE = 'vx-consentement';
  var DUREE = 182 * 864e5;              // 6 mois
  if (!/^G-[A-Z0-9]{4,}$/.test(GA_ID)) return;

  function lire() {
    try { var v = JSON.parse(localStorage.getItem(CLE)); if (v && Date.now() - v.t < DUREE) return v.c; } catch (e) {}
    return null;
  }
  function ecrire(c) { try { localStorage.setItem(CLE, JSON.stringify({ c: c, t: Date.now() })); } catch (e) {} }

  function charger() {
    if (window.vxGA) return;
    window.vxGA = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', GA_ID, { cookie_expires: 34128000 });   // 13 mois
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
    document.head.appendChild(s);
  }
  function evt(nom, params) { if (window.vxGA && window.gtag) window.gtag('event', nom, params || {}); }

  var css = '.vx-cookies{position:fixed;left:16px;bottom:16px;z-index:70;max-width:380px;box-sizing:border-box;background:#0B1F2A;color:#D5DEE6;'
    + 'border:1px solid #2A4558;border-radius:10px;padding:12px 14px;box-shadow:0 10px 28px rgba(0,0,0,.3);font-family:Montserrat,\'Montserrat Fallback\',system-ui,sans-serif}'
    + '.vx-cookies p{margin:0 0 10px;font-size:13px;line-height:1.5;color:#D5DEE6}'
    + '.vx-cookies p a{color:#FFFFFF!important;background:none!important;padding:0!important;min-height:0!important;display:inline!important;border:0!important;font-weight:600;text-decoration:underline}'
    + '.vx-cookies-boutons{display:flex;gap:8px}'
    + '.vx-cookies button{flex:1 1 0;min-height:36px;border-radius:6px;font:inherit;font-size:13px;font-weight:600;cursor:pointer;border:1px solid #5B7385;background:transparent;color:#FFFFFF}'
    + '.vx-cookies button:hover{background:rgba(255,255,255,.08)}'
    + '.vx-cookies button:focus-visible{outline:2px solid #FFFFFF;outline-offset:2px}'
    + '@media (max-width:760px){.vx-cookies{left:12px;right:12px;max-width:none;bottom:88px}}';

  function bandeau() {
    if (document.querySelector('.vx-cookies')) return;
    if (!document.getElementById('vx-cookies-css')) {
      var st = document.createElement('style'); st.id = 'vx-cookies-css'; st.textContent = css; document.head.appendChild(st);
    }
    var d = document.createElement('div');
    d.className = 'vx-cookies';
    d.setAttribute('role', 'region');
    d.setAttribute('aria-label', 'Cookies de mesure d’audience');
    d.innerHTML = '<p>Mesure d’audience (Google Analytics) seulement avec votre accord. <a href="/confidentialite#cookies">En savoir plus</a></p>'
      + '<div class="vx-cookies-boutons"><button type="button" data-choix="non">Refuser</button>'
      + '<button type="button" data-choix="oui">Accepter</button></div>';
    d.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-choix]');
      if (!b) return;
      var oui = b.getAttribute('data-choix') === 'oui';
      ecrire(oui ? 'oui' : 'non');
      d.remove();
      if (oui) charger();
      else if (window.vxGA) location.reload();   // retrait de l'accord : plus rien n'est envoyé après rechargement
    });
    document.body.appendChild(d);
  }

  var choix = lire();
  if (choix === 'oui') charger();
  else if (choix === null) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bandeau); else bandeau();
  }

  // « Gestion des cookies » en pied de page : rouvre le choix
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[data-vx-cookies]');
    if (a) { e.preventDefault(); bandeau(); return; }
    a = e.target.closest('a[href]');
    if (!a) return;
    var h = a.getAttribute('href');
    if (h.indexOf('tel:') === 0) evt('clic_telephone');
    else if (h.indexOf('mailto:') === 0) evt('clic_email');
    else if (h.indexOf('calendar.app.google') !== -1) evt('clic_rendez_vous');
  });
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (f && f.matches && f.matches('form[action="/api/contact"]')) evt('generate_lead', { form_name: f.getAttribute('name') || '' });
  }, true);
})();
