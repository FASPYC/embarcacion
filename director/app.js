// APP DEL DIRECTOR · EMBARCACIÓN FONDEADA · Conexión con la hoja (la usan todas las pantallas)
var APP_URL = 'https://script.google.com/macros/s/AKfycbxoTmspNYucHw9AgSCNiRPUnxX2flX4OxNk5fPXsJe1jBzJ_qNyzDfJzhaGOCoTdUUc_w/exec';

function appLee(k, d) { try { var v = JSON.parse(localStorage.getItem('embdir' + k)); return v == null ? d : v; } catch (e) { return d; } }
function appPon(k, v) { try { localStorage.setItem('embdir' + k, JSON.stringify(v)); return true; } catch (e) { return false; } }
function appLlave() { return appLee('Llave', ''); }

// ---------- Mensajes guardados en el móvil: { i, y: 1 si lo escribe él, t: texto, b: botones, f: foto, e: cambiado, h: hora } ----------
function appChat(m) {
  var c = appLee('Chat', []);
  m.h = m.h || Date.now();
  c.push(m);
  appPon('Chat', c.slice(-120));
}
function appRecibir(l) {            // los que llegan de la hoja: nuevos o cambiados
  if (!l || !l.length) return;
  var c = appLee('Chat', []), u = appLee('Ult', 0), n = 0, cambio = false;
  l.forEach(function (x) {
    var ya = c.filter(function (m) { return m.i === x.i; })[0];
    if (ya) {
      if ((x.e || 0) > (ya.e || 0)) { ya.t = x.t; ya.b = x.b; ya.e = x.e; cambio = true; }
    } else if (x.i > appLee('Desde', 0)) {
      c.push({ i: x.i, t: x.t, b: x.b, f: x.f, e: x.e, h: Math.floor(x.i / 1000) }); n++; cambio = true;
    }
    u = Math.max(u, x.i, x.e || 0);
  });
  appPon('Ult', u);
  if (!cambio) return;
  appPon('Chat', c.slice(-120));
  if (window.appPintar) window.appPintar(); else { appPon('Sin', appLee('Sin', 0) + n); appBarra(); }
}
function appFuera(texto) {
  localStorage.removeItem('embdirLlave');
  appChat({ t: texto });
}

// Corregir capturas: por peso o por grupos, según la tabla que tenga elegida el director
function appCorregir() { return appLee('Peso', false) ? 'peso.html' : 'metrajes.html'; }

// ---------- Petición ----------
function appPedir(q, bien, mal, seg) {
  var corta = window.AbortController ? new AbortController() : null, hecho = false;
  q.app = 'DIR'; q.k = appLlave(); q.desde = appLee('Ult', 0);
  var reloj = setTimeout(function () { if (corta) corta.abort(); falla(); }, (seg || 45) * 1000);
  function falla() { if (hecho) return; hecho = true; clearTimeout(reloj); mal({ message: 'Failed to fetch', red: true }); }
  fetch(APP_URL, { method: 'POST', body: JSON.stringify(q), signal: corta ? corta.signal : undefined })
    .then(function (r) { return r.json(); })
    .then(function (j) {
      if (hecho) return;
      hecho = true; clearTimeout(reloj);
      if (j.ok) { if (j.r && j.r.m) appRecibir(j.r.m); if (j.r && 'peso' in j.r) appPon('Peso', j.r.peso); bien(j.r); return; }
      if (j.fuera) {
        appFuera('⚠️ ' + j.e);
        if (!window.appPintar) { location.replace('index.html'); return; }
        window.appPintar();
      }
      mal({ message: j.e, fuera: j.fuera });
    }, falla)
    .catch(function (e) { setTimeout(function () { throw e; }); });
}

// ---------- Mismas llamadas que en Telegram: google.script.run.<función> ----------
// Las que salen a la vez van juntas en una sola petición
var APP_COLA = [], APP_MENU = null;
var APP_LENTAS = { menuWebPulsar: 150, enviarSorteoPes: 90, sorteoProgramar: 60, ncEjecutar: 330 };
function appLote() {
  var l = APP_COLA;
  APP_COLA = [];
  appPedir({ a: 'lote', l: l.map(function (x) { return { f: x.f, o: x.o }; }) }, function (r) {
    l.forEach(function (x, k) { var y = r.l[k]; if (y.ok) { if (x.bien) x.bien(y.r); } else if (x.mal) x.mal({ message: y.e }); });
  }, function (e) {
    if (e.fuera) return;
    l.forEach(function (x) { if (x.mal) x.mal(e); });
  }, Math.max.apply(null, l.map(function (x) { return APP_LENTAS[x.f] || 45; })));
}
function appCorre(bien, mal) {
  var x = {
    withSuccessHandler: function (f) { return appCorre(f, mal); },
    withFailureHandler: function (f) { return appCorre(bien, f); }
  };
  ['menuWebDatos', 'menuWebPulsar', 'enviarSorteoPes', 'pescadoresTelegram', 'sorteoProgEstado', 'sorteoProgramar', 'sorteoProgCancelar',
   'dcDatos', 'dcCambiar', 'ncEstado', 'ncEjecutar', 'fonDirDatos', 'fonDirGuardar', 'corPesoDatos', 'corPesoGuardar',
   'ctoWebLista', 'ctoWebElegir'].forEach(function (f) {
    x[f] = function () {
      var o = [].slice.call(arguments, 1), bien2 = bien, mal2 = mal;
      if (f === 'menuWebDatos' || f === 'menuWebPulsar' || f === 'ctoWebElegir') {
        // Con cada pulsación va cómo se veía la casilla: si ya había cambiado, el servidor no la toca
        if (f === 'menuWebPulsar' && APP_MENU) APP_MENU.grupos.forEach(function (g) {
          (g.filas || []).forEach(function (q) { if (q.k === o[0] && !q.tipo) o[1] = !!q.on; });
        });
        bien2 = function (r) {
          APP_MENU = r;
          if (f === 'menuWebPulsar' && o[0] === 'HO') { location.href = 'index.html'; return; }   // sigue en los mensajes, igual que en Telegram
          if (bien) bien(r);
        };
      }
      // fonDirGuardar y ncEjecutar ya tienen su propio aviso de cobertura en la pantalla
      if (f !== 'fonDirGuardar' && f !== 'ncEjecutar') mal2 = function (e) {
        if (e.red) e = { red: true, message: f === 'menuWebPulsar' ? '📶 Se ha cortado la cobertura.\nPulse ACTUALIZAR (arriba) para ver cómo ha quedado.'
          : f === 'enviarSorteoPes' ? '📶 Se ha cortado la cobertura. Puede que el sorteo ya se haya enviado: espere un minuto antes de repetirlo.'
          : '📶 Sin cobertura. Pulse ACTUALIZAR (arriba) cuando tenga cobertura.' };
        if (mal) mal(e);
      };
      APP_COLA.push({ f: f, o: o, bien: bien2, mal: mal2 });
      if (APP_COLA.length === 1) setTimeout(appLote, 0);
    };
  });
  // Enlaces a las otras pantallas: aquí son páginas de la propia app
  var enlace = function (v) { return function () { if (bien) setTimeout(function () { bien(v); }, 0); }; };
  x.enlacesCorregir = enlace({ g: 'metrajes.html', p: 'metrajes.html' });
  x.enlaceDC = enlace('dc.html');
  x.enlaceNC = enlace('nc.html');
  // GHOST no sale en el menú de fondeada: no se pregunta
  x.ghostEstado = x.ghostCambiar = x.ghostModo = function () {};
  return x;
}
var google = { script: { run: appCorre() } };

// ---------- Barra de arriba de las pantallas ----------
function appBarra() {
  var b = document.getElementById('appBarra');
  if (!b) return;
  var n = appLee('Sin', 0);
  b.querySelector('#abM').textContent = '💬 MENSAJES' + (n ? ' (' + n + ')' : '');
  b.querySelector('#abM').style.background = n ? '#d93025' : '#2f6db5';
}
if (document.body && !document.body.hasAttribute('data-inicio')) {
  if (!appLlave()) location.replace('index.html');
  (function () {
    var b = document.createElement('div'), menu = document.body.getAttribute('data-p') === 'menu';
    b.id = 'appBarra';
    b.style.cssText = 'position:sticky;top:0;z-index:7;display:flex;gap:6px;background:#1f4e79;padding:calc(6px + env(safe-area-inset-top)) 6px 6px;' +
      (document.title === 'Metrajes' ? '' : 'margin:-12px -12px 12px');
    b.innerHTML = (menu ? '' : '<button id="abV">← MENÚ</button>') + '<button id="abM"></button><button id="abA">🔄 ACTUALIZAR</button>';
    [].forEach.call(b.children, function (x) { x.type = 'button'; x.style.cssText = 'flex:1;border:0;border-radius:8px;padding:13px 2px;font:bold 13px Arial;color:#fff;background:#2f6db5'; });
    document.body.insertBefore(b, document.body.firstChild);
    if (!menu) b.querySelector('#abV').onclick = function () { location.href = 'menu.html'; };
    b.querySelector('#abM').onclick = function () { location.href = 'index.html'; };
    b.querySelector('#abA').onclick = function () { location.reload(); };
    appBarra();
    // Al volver atrás con el botón del móvil, los datos se piden otra vez: la hoja manda
    window.addEventListener('pageshow', function (e) { if (e.persisted) location.reload(); });
  })();
}

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
