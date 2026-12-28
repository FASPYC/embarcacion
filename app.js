// APP DE DEPORTISTAS · EMBARCACIÓN FONDEADA · Conexión con la hoja (la usan todas las pantallas)
var APP_URL = 'https://script.google.com/macros/s/AKfycbxoTmspNYucHw9AgSCNiRPUnxX2flX4OxNk5fPXsJe1jBzJ_qNyzDfJzhaGOCoTdUUc_w/exec';

function appLee(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
function appPon(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
function appSes() { return appLee('embSes', null); }

// ---------- Chat guardado en el móvil ----------
function appChat(m) {               // m = { y: 1 si lo escribe él, t: texto, b: botones }
  var c = appLee('embChat', []);
  m.h = m.h || Date.now();
  c.push(m);
  appPon('embChat', c.slice(-120));
}
function appRecibir(l) {            // mensajes que llegan de la hoja
  var u = appLee('embUlt', 0), n = 0;
  (l || []).forEach(function (x) { if (x.i > u) { appChat({ t: x.t, b: x.b, h: x.i }); u = x.i; n++; } });
  if (n) { appPon('embUlt', u); if (window.appPintar) window.appPintar(); }
}
function appSalir(texto) {
  ['embSes', 'embUlt', 'embDatos'].forEach(function (k) { localStorage.removeItem(k); });
  appChat({ t: texto });
}

// ---------- Petición ----------
function appPedir(q, bien, mal, seg) {
  var s = appSes(), corta = window.AbortController ? new AbortController() : null, hecho = false;
  q.app = 'EMB';
  if (s && !q.d) { q.d = s.d; q.k = s.k; q.desde = appLee('embUlt', 0); }
  var reloj = setTimeout(function () { if (corta) corta.abort(); falla(); }, (seg || 45) * 1000);
  function falla() { if (hecho) return; hecho = true; clearTimeout(reloj); mal({ message: 'Failed to fetch', red: true }); }
  fetch(APP_URL, { method: 'POST', body: JSON.stringify(q), signal: corta ? corta.signal : undefined })
    .then(function (r) { return r.json(); })
    .then(function (j) {
      if (hecho) return;
      hecho = true; clearTimeout(reloj);
      if (j.ok) { if (j.r && j.r.m) appRecibir(j.r.m); bien(j.r); return; }
      if (j.fuera) {
        appSalir('⚠️ ' + j.e);
        if (!window.appPintar) { location.replace('index.html'); return; }
        window.appPintar();
      }
      mal({ message: j.e, otra: j.otra, fuera: j.fuera });
    }, falla)
    .catch(function (e) { setTimeout(function () { throw e; }); });
}

// ---------- Envíos hechos sin cobertura ----------
function appCola() { return appLee('fonCola', []); }
// Lo que la hoja no admite no se pierde sin más: queda escrito en el chat
function appRechazo(o, motivo) {
  var g = ['G1', 'G1+', 'G2', 'G2+', 'G3', 'G3+', 'G4', 'G4+', 'G5', 'G5+'];
  appChat({ t: '⚠️ METRAJE NO GUARDADO\nManga ' + o.manga + ' · Metraje ' + o.metraje + ' · Dorsal ' + o.dorsal + '\n' +
    (o.cap.map(function (v, i) { return v ? g[i] + ': ' + v : ''; }).filter(Boolean).join(' · ') || 'sin capturas') + '\n\n' + motivo });
  if (window.appPintar) window.appPintar();
}
// Los metrajes que esperan cobertura cuentan como enviados en la tabla
function appSumarCola(r) {
  appCola().forEach(function (o) {
    if (o.manga !== r.manga) return;
    var l = r.enviados[o.dorsal] = r.enviados[o.dorsal] || [];
    if (l.indexOf(o.metraje) < 0) l.push(o.metraje);
  });
  return r;
}

// ---------- Mismas llamadas que en Telegram: google.script.run.<función> ----------
function appCorre(bien, mal) {
  var x = {
    withSuccessHandler: function (f) { return appCorre(f, mal); },
    withFailureHandler: function (f) { return appCorre(bien, f); }
  };
  ['fonDatos', 'fonDatosEd', 'fonGuardar', 'fonGuardarEd', 'fonPuestosVer', 'fonPuestosSortear', 'fonPlicaDatos', 'fonPlicaEnviar',
   'fonSorteoDatos', 'fonSorteoGuardar', 'cerrado'].forEach(function (f) {
    x[f] = function (cred, o) {
      var s = appSes(), g = appLee('embDatos', null);
      var vale = f === 'fonDatos' && g && s && g.d === s.d && Date.now() - g.t < 12 * 3600 * 1000;
      appPedir({ a: 'f', f: f, o: o }, function (r) {
        r = r.r;
        if (f === 'fonDatos') { appPon('embDatos', { d: s.d, t: Date.now(), r: r }); r = appSumarCola(r); }
        if (f === 'fonGuardar') {
          // Se apunta también en los datos guardados, por si la próxima vez se abre sin cobertura
          var y = appLee('embDatos', null);
          if (y && y.r.manga === o.manga && r.enviados) { y.r.enviados[o.dorsal] = r.enviados; appPon('embDatos', y); }
        }
        if (bien) bien(r);
      }, function (e) {
        if (e.fuera) return;
        if (e.red && vale) { window.appSinRed = true; if (bien) bien(appSumarCola(g.r)); return; }
        if (f === 'fonDatos' && !e.red && !e.otra) localStorage.removeItem('embDatos');
        if (e.otra && o && o.cola) e = { message: 'Failed to fetch' };
        if (mal) mal(e);
      }, f === 'fonPlicaEnviar' ? 90 : vale ? 12 : 45);
    };
  });
  return x;
}
var google = { script: {
  run: appCorre(),
  url: { getLocation: function (f) { var p = {}; new URLSearchParams(location.search).forEach(function (v, k) { p[k] = v; }); f({ parameter: p }); } }
} };

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
