/* Vectora — calcul du « Je ne suis pas un robot », hors de la page (Web Worker) : la saisie reste fluide. */
'use strict';
function hex(buf) {
  var b = new Uint8Array(buf), s = '';
  for (var i = 0; i < b.length; i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16);
  return s;
}
self.onmessage = function (e) {
  var d = e.data, enc = new TextEncoder(), lot = 400;
  function paquet(debut) {
    if (debut > d.maxnumber) { self.postMessage({ erreur: 'introuvable' }); return; }
    var essais = [];
    for (var n = debut; n < debut + lot && n <= d.maxnumber; n++) {
      essais.push((function (n) {
        return crypto.subtle.digest('SHA-256', enc.encode(d.salt + n)).then(function (h) { return hex(h) === d.challenge ? n : -1; });
      })(n));
    }
    Promise.all(essais).then(function (r) {
      for (var i = 0; i < r.length; i++) if (r[i] >= 0) { self.postMessage({ n: r[i] }); return; }
      paquet(debut + lot);
    }, function () { self.postMessage({ erreur: 'calcul' }); });
  }
  paquet(0);
};
