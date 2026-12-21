/* ===== Lienzo · actualizaciones automáticas (OTA) =====
   Parte web   : descarga el paquete nuevo desde GitHub y lo aplica sin reinstalar
                 (plugin @capgo/capacitor-updater en modo manual: no usa ningún servidor de terceros).
   Parte nativa: avisa de un APK nuevo, lo descarga y abre el instalador de Android (hay que confirmar).
   Datos       : no se tocan. Notas, tarjetas y ajustes viven en el almacenamiento de la app (mismo origen
                 https://localhost), que sobrevive al cambio de paquete web y a instalar el APK encima.
   Sin internet: se usa lo ya instalado; la comprobación falla en silencio.
   Si el paquete nuevo no arranca: Capacitor vuelve solo al anterior (ver notifyAppReady al final).
   En el navegador (PWA / escritorio) este archivo no hace nada. */
(function () {
'use strict';
var W = window, D = document, Cap = W.Capacitor;
if (!Cap || !Cap.isNativePlatform || !Cap.isNativePlatform()) return;

var KEY = 'lienzo-ota';
var cp = function (n) { try { return (Cap.Plugins && Cap.Plugins[n]) || Cap.registerPlugin(n); } catch (e) { return null; } };
var U = cp('CapacitorUpdater'), NA = cp('ActualizadorNativo'), AP = cp('App'), HT = cp('CapacitorHttp');
if (!U) return;

var ST = (function () { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } })();
ST.fail = ST.fail || [];
/* el estado se guarda en dos sitios: si localStorage no lo conserva, queda la copia en IndexedDB */
function copia(valor) {
  return new Promise(function (res) {
    var fin = function (v) { res(v || null); };
    setTimeout(fin, 2000);
    try {
      var o = indexedDB.open(KEY, 1);
      o.onupgradeneeded = function () { o.result.createObjectStore('s'); };
      o.onerror = function () { fin(); };
      o.onsuccess = function () {
        try {
          var db = o.result, tx = db.transaction('s', valor ? 'readwrite' : 'readonly'), st = tx.objectStore('s');
          var rq = valor ? st.put(valor, 'st') : st.get('st');
          tx.oncomplete = function () { db.close(); fin(rq.result); };
          tx.onerror = tx.onabort = function () { db.close(); fin(); };
        } catch (e) { fin(); }
      };
    } catch (e) { fin(); }
  });
}
var save = function () {
  ST.t = Date.now();
  var txt = JSON.stringify(ST);
  try { localStorage.setItem(KEY, txt); } catch (e) {}
  copia(txt);
};
async function recuperar() {
  try {
    var v = JSON.parse((await copia()) || 'null');
    if (v && (v.t || 0) > (ST.t || 0)) ST = v;
    ST.fail = ST.fail || [];
  } catch (e) {}
}
function fecha() { return ST.lastCheck ? new Date(ST.lastCheck).toLocaleString() : (busy ? 'comprobando…' : 'nunca'); }
function pintarFecha() { var u = D.getElementById('lota-u'); if (u) u.textContent = fecha(); }
var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

var info = { web: '', nativeCode: 0, nativeName: '', repo: '', requires: 0 };
var remote = null, nativeNew = null, busy = false, estado = 'Sin comprobar', hiddenAt = 0;

/* ---------- datos locales ---------- */
async function leerLocal() {
  try {
    var r = await fetch('lienzo-build.json?t=' + Date.now(), { cache: 'no-store' });
    var b = await r.json();
    info.web = String(b.web || ''); info.repo = String(b.repo || '');
  } catch (e) {}
  try {
    var a = await AP.getInfo();
    info.nativeCode = parseInt(a.build, 10) || 0; info.nativeName = a.version || '';
  } catch (e) {}
}

async function getJSON(url) {
  var t = '?t=' + Date.now();
  if (HT && HT.request) {
    var r = await HT.request({ url: url + t, method: 'GET', headers: { 'Cache-Control': 'no-cache' },
      connectTimeout: 8000, readTimeout: 8000, responseType: 'text' });
    if (r.status !== 200) throw new Error('HTTP ' + r.status);
    return typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
  }
  var res = await fetch(url + t, { cache: 'no-store' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

function detalle(e) {
  return 'Detalle: ' + ((e && e.message) || String(e)) + (e && e.code ? ' [' + e.code + ']' : '');
}

/* ---------- comprobar y descargar ---------- */
async function comprobar(manual) {
  if (busy) return;
  busy = true; setEstado('Buscando actualizaciones…');
  try {
    if (!info.repo) throw new Error('sin repo');
    remote = await getJSON('https://github.com/' + info.repo + '/releases/download/ota/version.json');
    ST.lastCheck = Date.now(); save(); pintarFecha();
    var w = remote.web || {}, n = remote.native || {};

    nativeNew = (n.versionCode && n.versionCode > info.nativeCode && n.url) ? n : null;

    var hayWeb = w.version && w.version !== info.web && ST.fail.indexOf(w.version) < 0;
    if (hayWeb) {
      if (w.requiresNative && w.requiresNative > info.nativeCode) {
        setEstado('Hay mejoras web, pero primero instala la actualización nativa.');
      } else {
        try { await bajar(w); }
        catch (e) { setEstado('Se encontró la versión ' + w.version + ', pero falló la descarga. ' + detalle(e)); }
      }
    } else if (!nativeNew) {
      setEstado('Estás al día ✓ (web ' + (info.web || '?') + ')');
    }
    if (nativeNew) {
      setEstado('Hay una actualización nativa (' + (n.versionName || n.versionCode) + ').');
      if (!ST.nativeAvisado || ST.nativeAvisado !== n.versionCode) {
        ST.nativeAvisado = n.versionCode; save();
        aviso('Hay una actualización nativa de Lienzo', 'Instalar', function () { instalarNativo(); });
      }
    }
  } catch (e) {
    setEstado('No se pudo comprobar. Se usa la versión instalada. ' + detalle(e));
  } finally { busy = false; pintarBoton(); pintarFecha(); }
}

async function bajar(w) {
  var L = []; try { L = (await U.list()).bundles || []; } catch (e) {}
  var ya = L.filter(function (b) { return b.version === w.version && b.status !== 'error'; })[0];
  if (!ya) {
    setEstado('Descargando ' + w.version + '…');
    var t;
    var limite = new Promise(function (_, no) { t = setTimeout(function () { no(new Error('La descarga tardó más de 90 segundos')); }, 90000); });
    try { ya = await Promise.race([U.download({ url: w.url, version: w.version, checksum: w.sha256 }), limite]); }
    finally { clearTimeout(t); }
  }
  ST.pend = { id: ya.id, version: w.version }; save();
  setEstado('Actualización ' + w.version + ' lista. Se aplica al volver a abrir la app.');
  aviso('Actualización lista (' + w.version + ')', 'Aplicar ahora', function () { aplicar(); });
}

/* ---------- aplicar (recarga la app; los datos no se tocan) ---------- */
async function guardarTodo() {
  try { if (typeof saveNow === 'function') saveNow(true); } catch (e) {}
  try { if (typeof saveLib === 'function') saveLib(); } catch (e) {}
  try {
    var d = W.lienzoDrive;
    if (d && d.status && d.status().on) { d.sync(); await sleep(3500); }
  } catch (e) {}
}

async function aplicar() {
  var p = ST.pend; if (!p) return;
  if (p.version === info.web) { ST.pend = null; save(); return; }
  try {
    var L = (await U.list()).bundles || [];
    if (!L.some(function (b) { return b.id === p.id; })) { ST.pend = null; save(); return comprobar(true); }
    setEstado('Aplicando ' + p.version + '…');
    await guardarTodo();
    ST.pend = null; ST.applying = p.version; save();
    await U.set({ id: p.id });
  } catch (e) {
    ST.applying = null; save();
    setEstado('No se pudo aplicar la actualización. Sigues con la versión anterior.');
  }
}

/* ---------- parte nativa ---------- */
async function instalarNativo() {
  var n = nativeNew; if (!n || !NA) return;
  try {
    var s = await NA.estado();
    if (!s.puedeInstalar) {
      setEstado('Activa "Permitir desde esta fuente" para Lienzo y vuelve a tocar Instalar.');
      await NA.abrirPermiso(); return;
    }
    try { NA.addListener('progreso', function (e) { setEstado('Descargando actualización nativa… ' + e.pct + '%'); }); } catch (e) {}
    setEstado('Descargando actualización nativa…');
    await guardarTodo();
    await NA.descargarEInstalar({ url: n.url, sha256: n.sha256 || '' });
    setEstado('Confirma la instalación en la pantalla de Android.');
  } catch (e) {
    setEstado('No se pudo instalar: ' + (e && e.message ? e.message : 'error'));
  }
}

/* ---------- volver atrás ---------- */
async function volverAnterior(fabrica) {
  try {
    if (info.web && ST.fail.indexOf(info.web) < 0) ST.fail.push(info.web);
    ST.pend = null; save();
    await guardarTodo();
    await U.reset(fabrica ? {} : { toLastSuccessful: true });
  } catch (e) { setEstado('No se pudo volver atrás.'); }
}

/* ---------- limpieza: conserva el paquete actual y el anterior que funcionó ---------- */
async function limpiar() {
  try {
    var cur = (await U.current()).bundle, L = (await U.list()).bundles || [];
    var keep = [cur.id];
    if (ST.pend) keep.push(ST.pend.id);
    var prev = L.filter(function (b) { return b.id !== cur.id && b.status === 'success'; })
      .sort(function (a, b) { return String(b.downloaded).localeCompare(String(a.downloaded)); })[0];
    if (prev) keep.push(prev.id);
    for (var i = 0; i < L.length; i++) if (keep.indexOf(L[i].id) < 0) { try { await U.delete({ id: L[i].id }); } catch (e) {} }
  } catch (e) {}
}

/* ---------- interfaz ---------- */
var estilo = D.createElement('style');
estilo.textContent =
  '#lota-t{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:2147483000;display:flex;gap:10px;align-items:center;max-width:92vw;padding:10px 14px;border-radius:14px;background:var(--card,#1e1e1e);color:var(--ui-t,#f2f2f2);border:1px solid rgba(128,128,128,.35);box-shadow:0 6px 24px rgba(0,0,0,.35);font:500 14px system-ui,sans-serif}' +
  '#lota-t button,#lota-p button{font:600 14px system-ui,sans-serif;min-height:40px;padding:0 14px;border-radius:12px;border:1px solid rgba(128,128,128,.4);background:transparent;color:inherit}' +
  '#lota-t .pri,#lota-p .pri{background:#2852B5;border-color:#2852B5;color:#fff}' +
  '#lota-s{position:fixed;inset:0;z-index:2147483001;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center}' +
  '#lota-p{width:min(420px,92vw);max-height:88vh;overflow:auto;padding:18px;border-radius:18px;background:var(--card,#1e1e1e);color:var(--ui-t,#f2f2f2);border:1px solid rgba(128,128,128,.35);font:14px/1.45 system-ui,sans-serif}' +
  '#lota-p h3{margin:0 0 10px;font-size:17px}#lota-p .r{display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid rgba(128,128,128,.2)}' +
  '#lota-p .e{overflow-wrap:anywhere;margin:12px 0;padding:10px;border-radius:12px;background:rgba(128,128,128,.14)}#lota-p .b{display:flex;flex-direction:column;gap:8px}' +
  '#lota b{font-weight:600}';
D.head.appendChild(estilo);

function setEstado(t) { estado = t; var e = D.getElementById('lota-e'); if (e) e.textContent = t; }

function aviso(texto, boton, fn) {
  var old = D.getElementById('lota-t'); if (old) old.remove();
  var t = D.createElement('div'); t.id = 'lota-t';
  var s = D.createElement('span'); s.textContent = texto;
  var b = D.createElement('button'); b.className = 'pri'; b.textContent = boton; b.onclick = function () { t.remove(); fn(); };
  var x = D.createElement('button'); x.textContent = '✕'; x.setAttribute('aria-label', 'Cerrar'); x.onclick = function () { t.remove(); };
  t.append(s, b, x); D.body.appendChild(t);
  setTimeout(function () { if (t.isConnected) t.remove(); }, 20000);
}

function panel() {
  var sc = D.createElement('div'); sc.id = 'lota-s';
  var p = D.createElement('div'); p.id = 'lota-p';
  var cerrar = function () { sc.remove(); };
  sc.onclick = function (e) { if (e.target === sc) cerrar(); };
  function fila(a, b) { var r = D.createElement('div'); r.className = 'r'; var x = D.createElement('span'); x.textContent = a; var y = D.createElement('b'); y.textContent = b; r.append(x, y); return r; }
  function btn(t, fn, pri) { var b = D.createElement('button'); b.textContent = t; if (pri) b.className = 'pri'; b.onclick = fn; return b; }
  var h = D.createElement('h3'); h.textContent = 'Actualizaciones de Lienzo';
  var e = D.createElement('div'); e.className = 'e'; e.id = 'lota-e'; e.textContent = estado;
  var bs = D.createElement('div'); bs.className = 'b';
  bs.append(btn('Buscar actualizaciones', function () { comprobar(true); }));
  if (ST.pend) bs.append(btn('Aplicar ahora (' + ST.pend.version + ')', function () { cerrar(); aplicar(); }, true));
  if (nativeNew) bs.append(btn('Instalar actualización nativa', instalarNativo, true));
  bs.append(btn('Volver a la versión web anterior', function () { cerrar(); volverAnterior(false); }));
  bs.append(btn('Restaurar versión web de fábrica', function () { cerrar(); volverAnterior(true); }));
  bs.append(btn('Cerrar', cerrar));
  var ult = fila('Última comprobación', fecha()); ult.lastChild.id = 'lota-u';
  p.append(h, fila('Versión web', info.web || '—'), fila('Versión nativa', (info.nativeName || '—') + ' (' + info.nativeCode + ')'),
    ult, e, bs);
  sc.appendChild(p); D.body.appendChild(sc);
}

function pintarBoton() {
  var b = D.getElementById('lota'); if (!b) return;
  var punto = (ST.pend || nativeNew) ? ' ●' : '';
  var s = b.querySelector('span'); if (s) s.textContent = 'Actualizaciones' + punto;
}

function montarBoton() {
  var ft = D.querySelector('.dft'); if (!ft || D.getElementById('lota')) return !!D.getElementById('lota');
  var b = D.createElement('button'); b.id = 'lota'; b.title = 'Actualizaciones de Lienzo'; b.style.flex = '1 1 100%';
  b.innerHTML = '<svg class="ic" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v4h-4"/></svg><span>Actualizaciones</span>';
  b.onclick = panel; ft.appendChild(b); pintarBoton(); return true;
}

/* ---------- salud: avisa a Capacitor de que este paquete web arrancó bien ---------- */
function salud() {
  var t0 = Date.now();
  (function paso() {
    var ok = false;
    try { ok = (typeof ready !== 'undefined') ? (ready === true) : (D.readyState === 'complete' && Date.now() - t0 > 5000); } catch (e) {}
    if (ok) { try { U.notifyAppReady(); } catch (e) {} limpiar(); return; }
    if (Date.now() - t0 < 60000) setTimeout(paso, 400);
  })();
}

/* ---------- arranque ---------- */
(async function () {
  await recuperar();
  await leerLocal();

  // ¿Se aplicó una actualización la vez anterior? Si no coincide, Capacitor la revirtió porque falló.
  if (ST.applying) {
    if (info.web !== ST.applying) {
      ST.fail.push(ST.applying);
      setTimeout(function () { aviso('Una actualización falló; se restauró la versión anterior', 'Entendido', function () {}); }, 2500);
    }
    ST.applying = null; save();
  }

  salud();

  var tries = 0, t = setInterval(function () { if (montarBoton() || ++tries > 20) clearInterval(t); }, 500);

  // Si había una actualización ya descargada, se aplica al abrir la app; si no, se busca una nueva
  if (ST.pend && ST.pend.version !== info.web) setTimeout(aplicar, 1500);
  else { ST.pend = null; save(); setTimeout(function () { comprobar(false); }, 4000); }
  setInterval(function () { comprobar(false); }, 3 * 3600 * 1000);

  D.addEventListener('visibilitychange', function () {
    if (D.hidden) { hiddenAt = Date.now(); return; }
    var fuera = Date.now() - hiddenAt;
    if (ST.pend && fuera > 45000) { aplicar(); return; }   // volviste tras un rato: buen momento para aplicar
    if (!ST.lastCheck || Date.now() - ST.lastCheck > 30 * 60 * 1000) comprobar(false);
  });
})();

W.lienzoOTA = { comprobar: comprobar, aplicar: aplicar, estado: function () { return { info: info, pend: ST.pend || null, nativo: nativeNew, mensaje: estado }; } };
})();
