/* Vectora — assistant du site (chatbot), français et anglais.
   - S'affiche seulement si le CRM répond qu'il est disponible (/api/chat/etat) : sinon rien n'apparaît.
   - Répond à partir du contenu du site et de la FAQ validée (côté CRM). Aucun cookie : la conversation en cours est gardée
     dans l'onglet (sessionStorage) et disparaît à sa fermeture.
   - « Laisser mes coordonnées » crée la demande dans le CRM, comme les formulaires du site. */
(function () {
  'use strict';
  if (window.vxChat) return;
  window.vxChat = true;
  var CLE = 'vx-chat';
  var T = {
    fr: {
      ouvrir: 'Une question ? Discuter avec l’assistant', titre: 'Assistant Vectora', fermer: 'Fermer l’assistant', langue: 'English',
      langueAria: 'Switch to English',
      accueil: 'Bonjour ! Je réponds à vos questions sur nos services de drones : surveillance, levage, spectacles, nettoyage, épandage. Pour un devis, je transmets votre demande à l’équipe.',
      suggestions: ['Où intervenez-vous ?', 'Comment se passe une étude de levage ?', 'Comment fonctionne la surveillance par drone ?'],
      champ: 'Votre question', placeholder: 'Écrivez votre question…', envoyer: 'Envoyer',
      avis: 'Assistant automatique (IA) : il peut se tromper et ne remplace pas un devis. N’indiquez pas de données sensibles.',
      confidentialite: 'Confidentialité', coord: 'Laisser mes coordonnées', ecrit: 'L’assistant écrit…',
      erreur: 'Désolé, l’assistant ne répond pas. Écrivez-nous à contact@vectora-drones.fr ou appelez le +33 6 69 92 93 98.',
      fNom: 'Nom et prénom', fSociete: 'Société (facultatif)', fEmail: 'E-mail', fTel: 'Téléphone', fMessage: 'Votre demande (facultatif)',
      fAccord: 'J’accepte que Vectora me recontacte au sujet de ma demande.', fEnvoyer: 'Envoyer mes coordonnées', fAnnuler: 'Retour',
      fAide: 'Un e-mail ou un téléphone suffit. La conversation est jointe à votre demande.',
      merci: 'Merci ! Votre demande est transmise : l’équipe vous recontacte sous 24 h ouvrées.', vous: 'Vous', robot: 'Assistant'
    },
    en: {
      ouvrir: 'Any question? Chat with our assistant', titre: 'Vectora assistant', fermer: 'Close the assistant', langue: 'Français',
      langueAria: 'Passer en français',
      accueil: 'Hello! I answer your questions about our drone services: surveillance, lifting, light shows, cleaning, spraying. For a quote, I can pass your request on to our team.',
      suggestions: ['Where do you operate?', 'How does a lifting study work?', 'How does drone surveillance work?'],
      champ: 'Your question', placeholder: 'Type your question…', envoyer: 'Send',
      avis: 'Automated assistant (AI): it can make mistakes and is not a quote. Please do not share sensitive data.',
      confidentialite: 'Privacy', coord: 'Leave my details', ecrit: 'The assistant is typing…',
      erreur: 'Sorry, the assistant is not responding. Email contact@vectora-drones.fr or call +33 6 69 92 93 98.',
      fNom: 'Full name', fSociete: 'Company (optional)', fEmail: 'Email', fTel: 'Phone', fMessage: 'Your request (optional)',
      fAccord: 'I agree that Vectora may contact me about my request.', fEnvoyer: 'Send my details', fAnnuler: 'Back',
      fAide: 'An email or a phone number is enough. The conversation is attached to your request.',
      merci: 'Thank you! Your request has been sent: our team will get back to you within one business day.', vous: 'You', robot: 'Assistant'
    }
  };
  var etat = lire() || { langue: /^fr/i.test(navigator.language || 'fr') ? 'fr' : 'en', jeton: '', fil: [], envoye: false };
  function lire() { try { return JSON.parse(sessionStorage.getItem(CLE)); } catch (e) { return null; } }
  function garder() { try { sessionStorage.setItem(CLE, JSON.stringify(etat)); } catch (e) {} }
  function t(k) { return T[etat.langue][k]; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function mettreEnForme(s) {
    // texte échappé, retours à la ligne, liens vers les pages du site (/lift, /surveillance#…) et e-mail / téléphone
    return esc(s).replace(/(^|[\s(])(\/[a-z0-9][a-z0-9\-]*(?:#[a-z0-9\-]+)?)(?=[\s).,;:!?]|$)/g, '$1<a href="$2">$2</a>')
      .replace(/contact@vectora-drones\.fr/g, '<a href="mailto:contact@vectora-drones.fr">contact@vectora-drones.fr</a>')
      .replace(/\+33 6 69 92 93 98/g, '<a href="tel:+33669929398">+33 6 69 92 93 98</a>')
      .replace(/\n/g, '<br>');
  }
  function evt(nom) { try { if (window.gtag && window.vxGA) window.gtag('event', nom); } catch (e) {} }

  var css = '.vxc-btn{position:fixed;right:20px;bottom:20px;z-index:65;width:58px;height:58px;border-radius:50%;border:0;background:#FF7A00;color:#0B1F2A;'
    + 'display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 8px 22px rgba(11,31,42,.3)}'
    + '.vxc-btn:hover{background:#FF9A3D}.vxc-btn:focus-visible,.vxc button:focus-visible,.vxc a:focus-visible,.vxc textarea:focus-visible,.vxc input:focus-visible{outline:3px solid #0B1F2A;outline-offset:2px}'
    + '.vx-haut{bottom:92px!important}'
    + '.vxc{position:fixed;right:20px;bottom:92px;z-index:66;width:380px;max-width:calc(100vw - 40px);height:560px;max-height:calc(100vh - 120px);'
    + 'background:#FFFFFF;color:#0B1F2A;border-radius:14px;box-shadow:0 18px 50px rgba(11,31,42,.35);display:flex;flex-direction:column;overflow:hidden;'
    + 'font-family:Montserrat,\'Montserrat Fallback\',system-ui,sans-serif}'
    + '.vxc[hidden]{display:none}'
    + '.vxc-tete{background:#0B1F2A;color:#FFFFFF;display:flex;align-items:center;gap:8px;padding:10px 10px 10px 16px}'
    + '.vxc-tete h2{margin:0;font-size:16px;font-weight:700;flex:1}'
    + '.vxc-tete button{background:transparent;border:1px solid #2A4558;color:#FFFFFF;border-radius:6px;min-height:40px;min-width:40px;padding:0 10px;font:inherit;font-size:13px;font-weight:600;cursor:pointer}'
    + '.vxc-fil{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px;background:#F3F5F7}'
    + '.vxc-m{max-width:88%;padding:10px 12px;border-radius:12px;font-size:15px;line-height:1.5;overflow-wrap:anywhere}'
    + '.vxc-m a{color:#8A3B00;font-weight:600}'
    + '.vxc-b{align-self:flex-start;background:#FFFFFF;border:1px solid #DDE3E8}'
    + '.vxc-v{align-self:flex-end;background:#0B1F2A;color:#FFFFFF}'
    + '.vxc-v a{color:#FFFFFF}'
    + '.vxc-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}'
    + '.vxc-sugg{display:flex;flex-wrap:wrap;gap:8px}'
    + '.vxc-sugg button,.vxc-coord{background:#FFFFFF;border:1px solid #B34D00;color:#8A3B00;border-radius:18px;min-height:40px;padding:6px 14px;font:inherit;font-size:14px;font-weight:600;cursor:pointer;text-align:left}'
    + '.vxc-coord{align-self:flex-start;background:#FFE9D6;border-color:#FFE9D6}'
    + '.vxc-pied{border-top:1px solid #DDE3E8;padding:10px 12px;background:#FFFFFF}'
    + '.vxc-saisie{display:flex;gap:8px;align-items:flex-end}'
    + '.vxc-saisie textarea{flex:1;resize:none;border:1px solid #8A97A3;border-radius:8px;padding:10px;font:inherit;font-size:16px;line-height:1.35;min-height:44px;max-height:120px;box-sizing:border-box}'
    + '.vxc-saisie button{background:#FF7A00;color:#0B1F2A;border:0;border-radius:8px;min-height:44px;padding:0 14px;font:inherit;font-weight:700;cursor:pointer}'
    + '.vxc-saisie button[disabled]{opacity:.6;cursor:default}'
    + '.vxc-avis{margin:8px 0 0;font-size:12px;line-height:1.45;color:#3D4C59}.vxc-avis a{color:#3D4C59}'
    + '.vxc-form{display:flex;flex-direction:column;gap:10px;background:#FFFFFF;border:1px solid #DDE3E8;border-radius:12px;padding:12px}'
    + '.vxc-form label{display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:600}'
    + '.vxc-form input[type=text],.vxc-form input[type=email],.vxc-form input[type=tel],.vxc-form textarea{border:1px solid #8A97A3;border-radius:8px;padding:9px 10px;font:inherit;font-size:16px;font-weight:400;min-height:44px;box-sizing:border-box}'
    + '.vxc-form .vxc-accord{flex-direction:row;align-items:flex-start;gap:8px;font-weight:400}'
    + '.vxc-form .vxc-accord input{width:24px;height:24px;flex:none;margin:0}'
    + '.vxc-form .vxc-boutons{display:flex;gap:8px}.vxc-form .vxc-boutons button{flex:1;min-height:44px;border-radius:8px;font:inherit;font-weight:700;cursor:pointer;border:1px solid #0B1F2A;background:#FFFFFF;color:#0B1F2A}'
    + '.vxc-form .vxc-boutons button[type=submit]{background:#FF7A00;border-color:#FF7A00}'
    + '.vxc-form .vxc-err{color:#B42318;font-size:13px;margin:0}.vxc-piege{position:absolute;left:-9999px}'
    + '@media (max-width:760px){.vxc-btn{bottom:88px;right:16px;width:54px;height:54px}.vx-haut{bottom:152px!important}.vx-pause{bottom:212px!important}'
    + '.vxc{right:0;left:0;bottom:0;top:0;width:auto;max-width:none;height:auto;max-height:none;border-radius:0;z-index:80;padding-bottom:env(safe-area-inset-bottom)}}'
    + '@media (prefers-reduced-motion:no-preference){.vxc{transition:opacity .15s}}';

  var bouton, panneau, fil, zone, envoi, dernierFocus;

  function construire() {
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    bouton = document.createElement('button');
    bouton.type = 'button'; bouton.className = 'vxc-btn';
    bouton.setAttribute('aria-expanded', 'false'); bouton.setAttribute('aria-controls', 'vxc');
    bouton.innerHTML = '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1 1 21 12z"/><path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01"/></svg>';
    bouton.addEventListener('click', function () { panneau.hidden ? ouvrir() : fermer(); });
    panneau = document.createElement('section');
    panneau.id = 'vxc'; panneau.className = 'vxc'; panneau.hidden = true;
    panneau.setAttribute('role', 'dialog');
    panneau.addEventListener('keydown', function (e) { if (e.key === 'Escape') fermer(); });
    document.body.appendChild(bouton); document.body.appendChild(panneau);
    rendre();
    // sur téléphone, le bandeau cookies occupe le bas de l'écran : le bouton se place au-dessus tant qu'il est là
    var placer = function () {
      var c = document.querySelector('.vx-cookies');
      if (c && matchMedia('(max-width:760px)').matches) bouton.style.bottom = Math.round(innerHeight - c.getBoundingClientRect().top + 12) + 'px';
      else bouton.style.bottom = '';
    };
    if ('MutationObserver' in window) new MutationObserver(placer).observe(document.body, { childList: true });
    addEventListener('resize', placer);
    placer();
  }

  function rendre() {
    bouton.setAttribute('aria-label', t('ouvrir')); bouton.title = t('ouvrir');
    panneau.setAttribute('aria-label', t('titre')); panneau.setAttribute('lang', etat.langue);
    panneau.innerHTML = '<div class="vxc-tete"><h2>' + esc(t('titre')) + '</h2>'
      + '<button type="button" data-langue aria-label="' + esc(t('langueAria')) + '" lang="' + (etat.langue === 'fr' ? 'en' : 'fr') + '">' + esc(t('langue')) + '</button>'
      + '<button type="button" data-fermer aria-label="' + esc(t('fermer')) + '"><span aria-hidden="true">✕</span></button></div>'
      + '<div class="vxc-fil" role="log" aria-live="polite" aria-relevant="additions"></div>'
      + '<form class="vxc-pied"><div class="vxc-saisie"><label class="vxc-sr" for="vxc-q">' + esc(t('champ')) + '</label>'
      + '<textarea id="vxc-q" rows="1" maxlength="800" placeholder="' + esc(t('placeholder')) + '"></textarea>'
      + '<button type="submit">' + esc(t('envoyer')) + '</button></div>'
      + '<p class="vxc-avis">' + esc(t('avis')) + ' <a href="/confidentialite#chatbot">' + esc(t('confidentialite')) + '</a></p></form>';
    fil = panneau.querySelector('.vxc-fil');
    zone = panneau.querySelector('textarea');
    envoi = panneau.querySelector('.vxc-saisie button');
    panneau.querySelector('[data-fermer]').addEventListener('click', fermer);
    panneau.querySelector('[data-langue]').addEventListener('click', function () {
      etat.langue = etat.langue === 'fr' ? 'en' : 'fr'; garder(); rendre(); panneau.querySelector('[data-langue]').focus();
    });
    panneau.querySelector('form').addEventListener('submit', function (e) { e.preventDefault(); poser(zone.value); });
    zone.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); poser(zone.value); } });
    zone.addEventListener('input', function () { zone.style.height = 'auto'; zone.style.height = Math.min(zone.scrollHeight, 120) + 'px'; });
    bulle('b', t('accueil'));
    if (!etat.fil.length) {
      var s = document.createElement('div'); s.className = 'vxc-sugg';
      t('suggestions').forEach(function (q) {
        var b = document.createElement('button'); b.type = 'button'; b.textContent = q;
        b.addEventListener('click', function () { s.remove(); poser(q); });
        s.appendChild(b);
      });
      fil.appendChild(s);
    }
    etat.fil.forEach(function (m) { bulle(m.r, m.t); });
    if (etat.envoye) bulle('b', t('merci'));
    else if (etat.fil.length && etat.fil[etat.fil.length - 1].c) boutonCoord();
  }

  function bulle(r, texte) {
    var d = document.createElement('div');
    d.className = 'vxc-m ' + (r === 'v' ? 'vxc-v' : 'vxc-b');
    d.innerHTML = '<span class="vxc-sr">' + esc(r === 'v' ? t('vous') : t('robot')) + ' : </span>' + mettreEnForme(texte);
    fil.appendChild(d); fil.scrollTop = fil.scrollHeight;
    return d;
  }

  function boutonCoord() {
    if (etat.envoye || fil.querySelector('.vxc-coord, .vxc-form')) return;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'vxc-coord'; b.textContent = t('coord');
    b.addEventListener('click', function () { b.remove(); formulaire(); });
    fil.appendChild(b); fil.scrollTop = fil.scrollHeight;
  }

  function ouvrir() {
    dernierFocus = document.activeElement;
    panneau.hidden = false; bouton.setAttribute('aria-expanded', 'true');
    zone.focus(); fil.scrollTop = fil.scrollHeight;
    if (matchMedia('(max-width:760px)').matches) document.documentElement.style.overflow = 'hidden';
    evt('chatbot_ouvert');
  }
  function fermer() {
    panneau.hidden = true; bouton.setAttribute('aria-expanded', 'false');
    document.documentElement.style.overflow = '';
    (dernierFocus && dernierFocus !== document.body ? dernierFocus : bouton).focus();
  }

  function appel(url, corps) {
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps), credentials: 'omit' })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._code = r.status; return j; }); });
  }

  var occupe = false;
  function poser(q) {
    q = (q || '').trim();
    if (!q || occupe) return;
    occupe = true; envoi.disabled = true; zone.value = ''; zone.style.height = '';
    var s = fil.querySelector('.vxc-sugg'); if (s) s.remove();
    bulle('v', q); etat.fil.push({ r: 'v', t: q }); garder();
    var attente = bulle('b', t('ecrit')); attente.setAttribute('aria-busy', 'true');
    appel('/api/chat', { jeton: etat.jeton, message: q, langue: etat.langue, page: location.pathname + (location.hash && location.hash.length < 40 ? location.hash : '') })
      .then(function (r) {
        attente.remove();
        var texte = r.reponse || r.erreur || t('erreur');
        if (r.jeton) etat.jeton = r.jeton;
        bulle('b', texte); etat.fil.push({ r: 'b', t: texte, c: !!(r.contact || r._code !== 200) }); garder();
        if (r.contact || r._code !== 200) boutonCoord();
      })
      .catch(function () { attente.remove(); bulle('b', t('erreur')); })
      .then(function () { occupe = false; envoi.disabled = false; zone.focus(); });
  }

  function formulaire() {
    var f = document.createElement('form'); f.className = 'vxc-form'; f.noValidate = true;
    var id = function (k) { return 'vxc-' + k; };
    f.innerHTML = '<label for="' + id('n') + '">' + esc(t('fNom')) + '<input type="text" id="' + id('n') + '" name="nom" autocomplete="name" maxlength="120" required></label>'
      + '<label for="' + id('s') + '">' + esc(t('fSociete')) + '<input type="text" id="' + id('s') + '" name="societe" autocomplete="organization" maxlength="200"></label>'
      + '<label for="' + id('e') + '">' + esc(t('fEmail')) + '<input type="email" id="' + id('e') + '" name="email" autocomplete="email" maxlength="200"></label>'
      + '<label for="' + id('t') + '">' + esc(t('fTel')) + '<input type="tel" id="' + id('t') + '" name="telephone" autocomplete="tel" maxlength="40"></label>'
      + '<label for="' + id('m') + '">' + esc(t('fMessage')) + '<textarea id="' + id('m') + '" name="message" rows="2" maxlength="2000"></textarea></label>'
      + '<p style="margin:0;font-size:12px;color:#3D4C59">' + esc(t('fAide')) + '</p>'
      + '<label class="vxc-accord" for="' + id('a') + '"><input type="checkbox" id="' + id('a') + '" name="consentement"><span>' + esc(t('fAccord'))
      + ' <a href="/confidentialite#chatbot">' + esc(t('confidentialite')) + '</a></span></label>'
      + '<input class="vxc-piege" type="text" name="site" tabindex="-1" autocomplete="off" aria-hidden="true">'
      + '<p class="vxc-err" role="alert"></p>'
      + '<div class="vxc-boutons"><button type="button" data-annuler>' + esc(t('fAnnuler')) + '</button><button type="submit">' + esc(t('fEnvoyer')) + '</button></div>';
    f.querySelector('[data-annuler]').addEventListener('click', function () { f.remove(); boutonCoord(); zone.focus(); });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var b = f.querySelector('button[type=submit]'); b.disabled = true;
      var d = { jeton: etat.jeton, langue: etat.langue, consentement: f.consentement.checked };
      ['nom', 'societe', 'email', 'telephone', 'message', 'site'].forEach(function (k) { d[k] = f[k].value; });
      appel('/api/chat/contact', d).then(function (r) {
        if (r._code === 200 && r.ok) {
          f.remove(); etat.envoye = true; garder(); bulle('b', t('merci')); evt('chatbot_contact'); zone.focus();
        } else { f.querySelector('.vxc-err').textContent = r.erreur || t('erreur'); b.disabled = false; }
      }).catch(function () { f.querySelector('.vxc-err').textContent = t('erreur'); b.disabled = false; });
    });
    fil.appendChild(f); fil.scrollTop = fil.scrollHeight;
    f.nom.focus();
  }

  function demarrer() {
    fetch('/api/chat/etat', { credentials: 'omit' }).then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (j) { if (j && j.actif) construire(); }).catch(function () {});
  }
  // après l'affichage de la page, pour ne pas la ralentir
  if (document.readyState === 'complete') setTimeout(demarrer, 800);
  else window.addEventListener('load', function () { setTimeout(demarrer, 800); });
})();
