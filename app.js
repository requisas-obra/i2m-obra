/* =====================================================================
   I2M OBRA · Control de materiales
   Catálogo · Presupuesto/explosión · Requisas · Órdenes de compra
   Almacén e inventario · Balances con alarmas
   ===================================================================== */
'use strict';
const CFG = window.I2M_CONFIG || {};
const MODO_DEMO = !CFG.supabaseUrl;

// ---------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2));
const num = v => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; };
const r4 = n => Math.round(n * 10000) / 10000;
const EPS = 0.0001;
const hoyISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
function fFecha(v) { // dd/mm/aaaa
  if (!v) return '';
  const s = String(v); const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m && s.length <= 10) return `${m[3]}/${m[2]}/${m[1]}`;
  const d = new Date(s); if (isNaN(d)) return s;
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}
function fFechaHora(v) { const d = new Date(v); if (isNaN(d)) return ''; return fFecha(v) + ' ' + d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }); }
function fCant(n) { n = num(n); return n.toLocaleString('es-MX', { maximumFractionDigits: 2 }); }
function fMon(n) { const cur = (S.obra && S.obra.moneda) || 'MXN'; try { return num(n).toLocaleString('es-MX', { style: 'currency', currency: cur, minimumFractionDigits: 2 }); } catch (e) { return '$' + num(n).toFixed(2); } }
function fPct(a, b) { if (!b) return a > 0 ? '—' : '0%'; return Math.round(a / b * 100) + '%'; }
function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), ms); }
function generica(d) {
  d = String(d || '').replace(/\s+/g, ' ').trim();
  d = d.replace(/^(SUMINISTRO|SUM\.?)\s*(Y|E)\s*(COLOCACI[OÓ]N|INSTALACI[OÓ]N|COLOC\.?|INST\.?)\s*(DE\s+)?/i, '');
  d = d.split(/,?\s*(?:MARCA\s|INCLUYE|INCL\.|CATALOGO\s|CATÁLOGO\s|LINEA\s|LÍNEA\s|O\s+EQUIVALENTE)/i)[0];
  return d.replace(/^[\s,.;:]+|[\s,.;:]+$/g, '').slice(0, 140);
}
function modal(html, onMount) {
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div class="box">${html}</div>`;
  m.addEventListener('click', e => { if (e.target === m) m.remove(); });
  document.body.appendChild(m); onMount && onMount(m.firstChild, () => m.remove()); return m;
}
function confirmar(titulo, texto, { ok = 'Aceptar', peligro = false, pedir = null } = {}) {
  return new Promise(res => {
    modal(`<h3 style="margin:0 0 8px">${esc(titulo)}</h3><div class="sm" style="margin-bottom:12px">${texto}</div>
      ${pedir ? `<label class="f">${esc(pedir)}<textarea class="i" id="cfTxt" rows="2"></textarea></label>` : ''}
      <div class="row" style="margin-top:14px"><span class="sp"></span><button class="btn" id="cfNo">Cancelar</button><button class="btn ${peligro ? 'bad' : 'p'}" id="cfSi">${esc(ok)}</button></div>`,
      (box, close) => {
        $('#cfNo', box).onclick = () => { close(); res(null); };
        $('#cfSi', box).onclick = () => { const t = pedir ? $('#cfTxt', box).value.trim() : true; close(); res(t === '' ? '' : t); };
      });
  });
}


// Íconos (trazo simple)
const ICONS = {
  thup: '<path d="M7 10v11H3V10h4Z"/><path d="M7 10l4-7a2 2 0 0 1 3 2l-1 5h6a2 2 0 0 1 2 2.3l-1.3 7A2 2 0 0 1 17.7 21H7"/>',
  thdn: '<path d="M7 14V3H3v11h4Z"/><path d="M7 14l4 7a2 2 0 0 0 3-2l-1-5h6a2 2 0 0 0 2-2.3l-1.3-7A2 2 0 0 0 17.7 3H7"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4.5" cy="6" r="1.2"/><circle cx="4.5" cy="12" r="1.2"/><circle cx="4.5" cy="18" r="1.2"/>',
  print: '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
  xls: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m8 8 8 8M16 8l-8 8"/>',
  pie: '<path d="M12 3v9h9a9 9 0 1 1-9-9Z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15Z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
  clip: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="M8.5 10h7M8.5 14h7M8.5 18h4"/>',
  cart: '<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2.5 3.5h3l2.6 11.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L21.5 8H6.4"/>',
  box: '<path d="M21 8 12 3 3 8v8l9 5 9-5V8Z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  book: '<path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H20v15H5.5A1.5 1.5 0 0 0 4 19.5v-15Z"/><path d="M4 19.5A1.5 1.5 0 0 0 5.5 21H20"/><path d="M8 7h8M8 11h6"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17.5" cy="9" r="2.5"/><path d="M16.5 14.2A5 5 0 0 1 21.5 19"/>',
  out: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 16l-4-4 4-4M6 12h10"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  alert: '<path d="M12 3 2 20h20L12 3Z"/><path d="M12 10v4M12 17v.5"/>',
  money: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v5M18 9.5v5"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l2.5 2.5M15 8l2 2"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>',
  building: '<path d="M4 21V5l8-2v18M12 7l8 2v12"/><path d="M7.5 8h1M7.5 12h1M7.5 16h1M15.5 12h1M15.5 16h1M2 21h20"/>',
  down: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
  up: '<path d="M12 20V9M7 13.5l5-5 5 5M5 4h14"/>',
  send: '<path d="M21 3 10 14"/><path d="M21 3 14.5 21l-4.5-7-7-4.5Z"/>',
  edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4V8Z"/><circle cx="12" cy="13" r="3.5"/>',
  file: '<path d="M6 3h8l4 4v14H6V3Z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15L6 16Z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  truck: '<path d="M2 6h11v10H2zM13 9h4l4 4v3h-8"/><circle cx="6" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  chat: '<path d="M4 18.5 5.3 15A8 8 0 1 1 9 19l-5-.5Z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/>',
  report: '<path d="M6 3h12v18H6z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h2M12 11h2M8 15h2M12 15h2M16 11v4M8 18.5h2M12 18.5h4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  badge: '<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M7.5 18a4.5 4.5 0 0 1 9 0"/>',
  plusclock: '<circle cx="11" cy="13" r="8"/><path d="M11 9v4l2 1.5M18 3v5M15.5 5.5h5"/>',
};
const ic = (n, sz = 20) => `<svg class="ico" width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;

// ---------------------------------------------------------------------
// Roles y permisos
// ---------------------------------------------------------------------
const ROLES = {
  director:          { n: 'Director',             d: 'Ve y autoriza todo' },
  gerente:           { n: 'Gerente',              d: 'Autoriza OC dentro de presupuesto' },
  residente:         { n: 'Residente',            d: 'Hace requisas y ve la explosión' },
  supervisor:        { n: 'Supervisor',           d: 'Hace requisas y ve la explosión' },
  tecnico:           { n: 'Técnico',              d: 'Define especificación / marca' },
  compras:           { n: 'Compras',              d: 'Genera órdenes de compra' },
  almacen_encargado: { n: 'Encargado de almacén', d: 'Requisas, OC con precios, almacén' },
  almacen_recepcion: { n: 'Recepción de almacén', d: 'Requisas, entradas, salidas, inventario' },
  rh:                { n: 'Recursos Humanos',     d: 'Personal, asistencia, horas extras, nómina' },
  checador:          { n: 'Checador',             d: 'Solo el escáner de asistencia' },
};
// [clave, descripción, título corto para la tabla]
const PERMS = [
  ['crear_requisa', 'Hacer requisas', 'Hacer requisas'],
  ['ver_todas_requisas', 'Ver las requisas de todos', 'Ver requisas'],
  ['especificar', 'Poner marca / especificación', 'Marca'],
  ['autorizar_requisa', 'Autorizar requisas que se pasan', 'Autorizar req.'],
  ['ver_oc', 'Ver órdenes de compra', 'Ver OC'],
  ['crear_oc', 'Generar órdenes de compra', 'Hacer OC'],
  ['autorizar_oc', 'Autorizar OC dentro de presupuesto', 'Autorizar OC'],
  ['autorizar_oc_excedida', 'Autorizar OC que se pasan (alarma)', 'OC excedida'],
  ['almacen', 'Almacén: entradas, salidas, inventario', 'Almacén'],
  ['ver_explosion', 'Ver explosión de insumos', 'Explosión'],
  ['ver_precios', 'Ver precios e importes', 'Precios'],
  ['ver_balance', 'Ver balance vs presupuesto', 'Balance'],
  ['ver_reportes', 'Ver reportes', 'Reportes'],
  ['editar_catalogo', 'Editar catálogo de insumos', 'Catálogo'],
  ['cargar_presupuesto', 'Cargar presupuesto (Excel)', 'Cargar Excel'],
  ['admin_usuarios', 'Usuarios, permisos y obras', 'Usuarios'],
  ['ver_personal', 'Ver trabajadores y asistencia', 'Ver personal'],
  ['editar_personal', 'Asignar contrato, horario y supervisor', 'Asignar personal'],
  ['importar_integra', 'Importar trabajadores de Integra', 'Integra'],
  ['checar_asistencia', 'Checar asistencia (escáner)', 'Escáner'],
  ['corregir_asistencia', 'Corregir asistencia', 'Corregir asist.'],
  ['capturar_he', 'Capturar horas extras', 'Capturar HE'],
  ['autorizar_he', 'Autorizar horas extras', 'Autorizar HE'],
  ['ver_nomina', 'Ver nómina', 'Ver nómina'],
  ['cerrar_nomina', 'Cerrar quincena y reglas de nómina', 'Cerrar nómina'],
  ['ver_sueldos', 'Ver sueldos y documentos', 'Sueldos'],
  ['cerrar_semana', 'Cerrar y reabrir semanas de asistencia', 'Cerrar semana'],
  ['nomina_mex', 'Nómina de mexicanos', 'Nómina MEX'],
  ['ver_cuentas', 'Ver cuentas bancarias', 'Cuentas'],
  ['ver_documentos', 'Ver fotos de documentos de identidad', 'Documentos'],
  ['ver_estimaciones', 'Ver estimaciones y costos', 'Ver estim.'],
  ['hacer_estimaciones', 'Hacer estimaciones (catálogo, generadores, fotos)', 'Hacer estim.'],
  ['autorizar_estimaciones', 'Autorizar / cancelar estimaciones', 'Autorizar estim.'],
];
const RH_ALL = ['ver_personal', 'editar_personal', 'importar_integra', 'checar_asistencia', 'corregir_asistencia', 'capturar_he', 'autorizar_he', 'ver_nomina', 'cerrar_nomina', 'ver_sueldos', 'cerrar_semana', 'nomina_mex', 'ver_cuentas', 'ver_documentos'];
const BASE = {
  director: PERMS.map(p => p[0]),
  gerente: ['ver_explosion', 'ver_precios', 'crear_requisa', 'ver_todas_requisas', 'especificar', 'autorizar_requisa', 'ver_oc', 'crear_oc', 'autorizar_oc', 'almacen', 'ver_balance', 'ver_reportes', 'editar_catalogo', 'cargar_presupuesto', 'ver_personal', 'autorizar_he', 'ver_nomina', 'ver_estimaciones', 'hacer_estimaciones', 'autorizar_estimaciones'],
  residente: ['ver_explosion', 'crear_requisa', 'ver_personal', 'capturar_he', 'autorizar_he', 'ver_estimaciones', 'hacer_estimaciones'],
  supervisor: ['ver_explosion', 'crear_requisa', 'ver_personal', 'capturar_he'],
  rh: RH_ALL,
  checador: ['checar_asistencia'],
  tecnico: ['ver_explosion', 'crear_requisa', 'ver_todas_requisas', 'especificar', 'ver_balance', 'ver_reportes', 'editar_catalogo', 'ver_estimaciones'],
  compras: ['ver_explosion', 'ver_precios', 'ver_todas_requisas', 'especificar', 'ver_oc', 'crear_oc', 'almacen', 'ver_balance', 'ver_reportes', 'editar_catalogo'],
  almacen_encargado: ['ver_explosion', 'ver_precios', 'ver_todas_requisas', 'especificar', 'ver_oc', 'crear_oc', 'almacen', 'ver_balance', 'ver_reportes', 'editar_catalogo'],
  almacen_recepcion: ['ver_todas_requisas', 'ver_oc', 'almacen', 'ver_reportes'],
};
function permDe(p, perfil) { if (!perfil) return false; const o = perfil.permisos || {}; return (p in o) ? !!o[p] : (BASE[perfil.rol] || []).includes(p); }
const perm = p => permDe(p, S.me);
const MODS = {
  inicio:    { t: 'Inicio', ic: 'home' },
  proyectos: { t: 'Proyectos', ic: 'building' },
  requisas:  { t: 'Requisas', ic: 'clip' },
  oc:        { t: 'Órdenes de compra', tc: 'Compras', ic: 'cart' },
  almacen:   { t: 'Almacén', ic: 'box' },
  explosion: { t: 'Explosión de insumos', tc: 'Explosión', ic: 'layers' },
  balance:   { t: 'Balance vs presupuesto', tc: 'Balance', ic: 'chart' },
  estimaciones: { t: 'Estimaciones y costos', tc: 'Estimaciones', ic: 'calc' },
  reportes:  { t: 'Reportes', ic: 'report' },
  catalogo:  { t: 'Catálogo de insumos', tc: 'Catálogo', ic: 'book' },
  usuarios:  { t: 'Usuarios y permisos', tc: 'Usuarios', ic: 'users' },
  asistencia:{ t: 'Asistencia', ic: 'clock' },
  personal:  { t: 'Trabajadores', tc: 'Personal', ic: 'badge' },
  horas:     { t: 'Horas extras', tc: 'H. extra', ic: 'plusclock' },
  nomina:    { t: 'Nómina', ic: 'money' },
};
function misModulos() {
  const m = ['inicio'];
  if (perm('cargar_presupuesto') || perm('admin_usuarios')) m.push('proyectos');
  if (perm('checar_asistencia') || perm('ver_personal')) m.push('asistencia');
  if (perm('crear_requisa') || perm('ver_todas_requisas')) m.push('requisas');
  if (can.verOC()) m.push('oc');
  if (perm('almacen')) m.push('almacen');
  if (perm('ver_explosion') || perm('cargar_presupuesto')) m.push('explosion');
  if (perm('ver_balance')) m.push('balance');
  if (perm('ver_estimaciones') || perm('hacer_estimaciones') || perm('autorizar_estimaciones')) m.push('estimaciones');
  if (perm('ver_reportes')) m.push('reportes');
  if (perm('editar_catalogo') || perm('ver_explosion')) m.push('catalogo');
  if (perm('ver_personal') || perm('importar_integra')) m.push('personal');
  if (perm('capturar_he') || perm('autorizar_he')) m.push('horas');
  if (perm('ver_nomina') || perm('nomina_mex')) m.push('nomina');
  if (perm('admin_usuarios')) m.push('usuarios');
  return m;
}
const rol = () => S.me ? S.me.rol : '';
const es = (...r) => r.includes(rol());
const veTodasObras = () => es('director', 'gerente') || perm('admin_usuarios');
const can = {
  money:       () => perm('ver_precios'),
  crearReq:    () => perm('crear_requisa'),
  verTodasReq: () => perm('ver_todas_requisas'),
  especificar: () => perm('especificar'),
  autorizarReq:() => perm('autorizar_requisa'),
  crearOC:     () => perm('crear_oc'),
  autorizarOC: oc => oc.excede ? perm('autorizar_oc_excedida') : (perm('autorizar_oc') || perm('autorizar_oc_excedida')),
  algunaAutOC: () => perm('autorizar_oc') || perm('autorizar_oc_excedida'),
  verOC:       () => perm('ver_oc') || perm('crear_oc') || perm('autorizar_oc') || perm('autorizar_oc_excedida'),
  almacen:     () => perm('almacen'),
  importar:    () => perm('cargar_presupuesto'),
  catalogo:    () => perm('editar_catalogo'),
  admin:       () => perm('admin_usuarios'),
};

// ---------------------------------------------------------------------
// Capa de datos
// ---------------------------------------------------------------------
const TABLAS = ['obras', 'perfiles', 'insumos', 'presupuesto', 'requisiciones', 'req_items', 'ordenes_compra', 'oc_items', 'movimientos', 'mov_items', 'bitacora', 'proveedores', 'cotizaciones', 'minimos', 'adjuntos', 'trabajadores', 'trabajadores_priv', 'importaciones_integra', 'asistencias', 'horas_extras', 'nominas', 'trabajadores_banco', 'cierres_semana', 'nomina_ajustes', 'trabajador_docs', 'contrato_conceptos', 'estimaciones', 'est_items', 'contrato_config'];

class DemoStore {
  constructor() { this.key = 'i2m_demo_v9'; this.mem = null; }
  _load() {
    if (this.mem) return;
    try { this.mem = JSON.parse(localStorage.getItem(this.key) || 'null'); } catch (e) { this.mem = null; }
    if (!this.mem) { this.mem = {}; TABLAS.forEach(t => this.mem[t] = []); this._seed(); this._save(); }
  }
  _save() { try { localStorage.setItem(this.key, JSON.stringify(this.mem)); } catch (e) { toast('El almacenamiento de prueba está lleno: reinicia los datos de prueba.', 4000); } }
  _seed() {
    const sd = window.I2M_SEED; const now = new Date().toISOString();
    const obra = { id: uid(), ...sd.obra, activa: true, creada: now };
    this.mem.obras.push(obra);
    const nombres = { director: 'ING. DIRECTOR DEMO', gerente: 'GERENTE DEMO', residente: 'RESIDENTE DEMO', supervisor: 'SUPERVISOR DEMO', tecnico: 'TÉCNICO DEMO', compras: 'COMPRAS DEMO', almacen_encargado: 'ENCARGADO ALMACÉN DEMO', almacen_recepcion: 'RECEPCIÓN ALMACÉN DEMO' };
    const usuarios = { director: 'director', gerente: 'gerente', residente: 'residente', supervisor: 'supervisor', tecnico: 'tecnico', compras: 'compras', almacen_encargado: 'almacen', almacen_recepcion: 'recepcion', rh: 'rh', checador: 'checador' };
    nombres.rh = 'RECURSOS HUMANOS DEMO'; nombres.checador = 'CHECADOR DEMO';
    this.mem.nips = {};
    Object.keys(ROLES).forEach(r => { this.mem.perfiles.push({ id: 'demo-' + r, nombre: nombres[r], rol: r, usuario: usuarios[r], obras: [obra.id], permisos: {}, activo: true }); this.mem.nips['demo-' + r] = '123456'; });
    obra.director_id = 'demo-director'; obra.cliente = 'CLIENTE DE EJEMPLO'; obra.contrato = 'TUL-26-001'; obra.proyecto = 'DEPARTAMENTOS TULUM'; obra.monto_contrato = 3450000; obra.fecha_inicio = '2026-11-01'; obra.fecha_fin = '2027-06-30';
    const map = {};
    sd.insumos.forEach(i => { const row = { id: uid(), ...i, activo: true, creado: now }; map[i.clave] = row.id; this.mem.insumos.push(row); });
    sd.presupuesto.forEach(p => this.mem.presupuesto.push({ id: uid(), obra_id: obra.id, insumo_id: map[p.clave], capitulo: p.capitulo, partida: p.partida, cantidad: p.cantidad, costo_unitario: p.costo_unitario, creado: now }));
    this.mem._ejemplos = obra.id;
  }
  async session() { const id = sessionStorage.getItem('i2m_demo_user'); this._load(); return id ? this.mem.perfiles.find(p => p.id === id) || null : null; }
  async loginDemo(r) { this._load(); sessionStorage.setItem('i2m_demo_user', 'demo-' + r); return this.mem.perfiles.find(p => p.id === 'demo-' + r); }
  async login(usuario, nip) {
    this._load(); const u = String(usuario || '').trim().toLowerCase();
    const p = this.mem.perfiles.find(x => (x.usuario || '') === u);
    if (!p || (this.mem.nips || {})[p.id] !== String(nip)) throw new Error('Usuario o NIP incorrecto');
    if (p.activo === false) throw new Error('Tu usuario está desactivado. Habla con el director.');
    sessionStorage.setItem('i2m_demo_user', p.id); return p;
  }
  async crearUsuario(usuario, nip, nombre, rolP, obras) {
    this._load(); usuario = String(usuario).trim().toLowerCase();
    if (!/^[0-9]{6}$/.test(nip)) throw new Error('El NIP debe ser de 6 números');
    if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) throw new Error('Usuario inválido: letras, números, punto o guion (3 a 30)');
    if (this.mem.perfiles.some(p => p.usuario === usuario)) throw new Error('Ese usuario ya existe');
    const p = { id: uid(), nombre: String(nombre).trim().toUpperCase(), rol: rolP, usuario, obras: obras || [], permisos: {}, activo: true };
    this.mem.perfiles.push(p); (this.mem.nips || (this.mem.nips = {}))[p.id] = nip; this._save(); return p.id;
  }
  async cambiarNip(id, nip) { this._load(); if (!/^[0-9]{6}$/.test(nip)) throw new Error('El NIP debe ser de 6 números'); this.mem.nips[id] = nip; this._save(); }
  async logout() { sessionStorage.removeItem('i2m_demo_user'); }
  async loadAll(obraId) {
    this._load(); const m = this.mem; const o = x => x.obra_id === obraId;
    const req = m.requisiciones.filter(o), rid = new Set(req.map(x => x.id));
    const oc = m.ordenes_compra.filter(o), oid = new Set(oc.map(x => x.id));
    const mov = m.movimientos.filter(o), mid = new Set(mov.map(x => x.id));
    return {
      obras: m.obras.slice(), perfiles: m.perfiles.slice(), insumos: m.insumos.slice(),
      presupuesto: m.presupuesto.filter(o), requisiciones: req, req_items: m.req_items.filter(x => rid.has(x.req_id)),
      ordenes_compra: oc, oc_items: m.oc_items.filter(x => oid.has(x.oc_id)), movimientos: mov, mov_items: m.mov_items.filter(x => mid.has(x.mov_id)),
      bitacora: m.bitacora.filter(o).slice(-200),
      proveedores: (m.proveedores || []).slice(), cotizaciones: (m.cotizaciones || []).filter(o), minimos: (m.minimos || []).filter(o), adjuntos: (m.adjuntos || []).filter(o),
      trabajadores: (m.trabajadores || []).slice(), trab_priv: (m.trabajadores_priv || []).slice(), importaciones: (m.importaciones_integra || []).slice(), nominas: (m.nominas || []).filter(o), trab_banco: (m.trabajadores_banco || []).slice(), cierres: (m.cierres_semana || []).filter(o), ajustes: (m.nomina_ajustes || []).filter(o), trab_docs: (m.trabajador_docs || []).slice(),
      asistencias: (m.asistencias || []).filter(x => o(x) && x.fecha >= RH_DESDE()), horas_extras: (m.horas_extras || []).filter(x => o(x) && x.fecha >= RH_DESDE()),
      conceptos: (m.contrato_conceptos || []).filter(o), estimaciones: (m.estimaciones || []).filter(o), est_items: (m.est_items || []).filter(o), contrato_config: (m.contrato_config || []).filter(o),
      traspasos_in: m.movimientos.filter(x => x.obra_destino_id === obraId), traspasos_in_items: m.mov_items.filter(x => m.movimientos.some(y => y.id === x.mov_id && y.obra_destino_id === obraId)),
    };
  }
  _load2() { this._load(); TABLAS.forEach(t => { if (!this.mem[t]) this.mem[t] = []; }); }
  async subirArchivo(blob) { // modo prueba: se guarda dentro del navegador
    if (blob.size > 900 * 1024) throw new Error('En modo de prueba solo se guardan archivos de menos de 900 KB');
    return await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('No se pudo leer el archivo')); r.readAsDataURL(blob); });
  }
  async urlArchivo(ruta) { return ruta; }
  async rangoRH(obraId, desde) { this._load2(); const m = this.mem; return { asistencias: m.asistencias.filter(x => x.obra_id === obraId && x.fecha >= desde), horas_extras: m.horas_extras.filter(x => x.obra_id === obraId && x.fecha >= desde) }; }
  async updatePriv(tid, patch) { this._load2(); const r = this.mem.trabajadores_priv.find(x => x.trabajador_id === tid); if (r) Object.assign(r, patch); this._save(); }
  async updateBanco(tid, patch) { this._load2(); const r = this.mem.trabajadores_banco.find(x => x.trabajador_id === tid); if (r) Object.assign(r, patch); this._save(); }
  pendingSamples() { this._load(); const id = this.mem._ejemplos; if (id) { delete this.mem._ejemplos; this._save(); } return id; }
  async insert(t, rows) {
    this._load2(); const now = new Date().toISOString();
    const out = rows.map(r => ({ id: uid(), creado: now, ...r }));
    this.mem[t].push(...out); this._save(); return out.map(r => ({ ...r }));
  }
  async update(t, id, patch) {
    this._load2(); const r = this.mem[t].find(x => x.id === id); if (!r) throw new Error('No existe el registro');
    Object.assign(r, patch); this._save(); return { ...r };
  }
  async remove(t, field, val) { this._load2(); this.mem[t] = this.mem[t].filter(x => x[field] !== val); this._save(); }
  async reset() { localStorage.removeItem(this.key); this.mem = null; }
}

class SupaStore {
  constructor(url, key) { this.url = url.replace(/\/$/, ''); this.key = key; this.ses = null; try { this.ses = JSON.parse(localStorage.getItem('i2m_ses') || 'null'); } catch (e) { } }
  _saveSes(s) { this.ses = s; try { s ? localStorage.setItem('i2m_ses', JSON.stringify(s)) : localStorage.removeItem('i2m_ses'); } catch (e) { } }
  async _auth(grant, body) {
    const r = await fetch(`${this.url}/auth/v1/token?grant_type=${grant}`, { method: 'POST', headers: { apikey: this.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error_description || j.msg || j.message || 'No se pudo iniciar sesión');
    this._saveSes({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000, user: j.user });
  }
  async _token() {
    if (!this.ses) return null;
    if (Date.now() > this.ses.expires_at - 60000) { try { await this._auth('refresh_token', { refresh_token: this.ses.refresh_token }); } catch (e) { this._saveSes(null); return null; } }
    return this.ses.access_token;
  }
  async _req(path, { method = 'GET', body, headers = {} } = {}) {
    const tok = await this._token();
    const r = await fetch(`${this.url}/rest/v1/${path}`, { method, headers: { apikey: this.key, ...(tok ? { Authorization: 'Bearer ' + tok } : (/^eyJ/.test(this.key) ? { Authorization: 'Bearer ' + this.key } : {})), 'Content-Type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 204) return null;
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error((j && (j.message || j.hint)) || ('Error ' + r.status));
    return j;
  }
  async _all(path) { // paginado (Supabase entrega máx. 1000 por consulta)
    const out = []; let from = 0; const step = 1000;
    for (;;) { const part = await this._req(path, { headers: { Range: `${from}-${from + step - 1}`, 'Range-Unit': 'items' } }); out.push(...(part || [])); if (!part || part.length < step) break; from += step; }
    return out;
  }
  async login(usuario, nip) {
    const u = String(usuario || '').trim().toLowerCase(); const email = u.includes('@') ? u : u + '@i2m.app';
    try { await this._auth('password', { email, password: String(nip) }); } catch (e) { throw new Error('Usuario o NIP incorrecto'); }
    return this.session();
  }
  async rpc(fn, args) { return this._req('rpc/' + fn, { method: 'POST', body: args }); }
  async crearUsuario(usuario, nip, nombre, rolP, obras) { return this.rpc('crear_usuario', { p_usuario: usuario, p_nip: nip, p_nombre: nombre, p_rol: rolP, p_obras: obras || [] }); }
  async cambiarNip(id, nip) { return this.rpc('cambiar_nip', { p_id: id, p_nip: nip }); }
  async session() {
    if (!(await this._token())) return null;
    const p = await this._req(`perfiles?id=eq.${this.ses.user.id}&select=*`);
    if (!p || !p.length) throw new Error('Tu usuario todavía no tiene perfil. Pide al director que te dé de alta.');
    if (!p[0].activo) throw new Error('Tu usuario está desactivado.');
    return p[0];
  }
  async logout() { try { const tok = await this._token(); if (tok) await fetch(`${this.url}/auth/v1/logout`, { method: 'POST', headers: { apikey: this.key, Authorization: 'Bearer ' + tok } }); } catch (e) { } this._saveSes(null); }
  async loadAll(obraId) {
    const o = `obra_id=eq.${obraId}`;
    const strip = (rows, k) => rows.map(r => { delete r[k]; return r; });
    const desde = RH_DESDE();
    const [obras, perfiles, insumos, presupuesto, requisiciones, req_items, ordenes_compra, oc_items, movimientos, mov_items, bitacora, proveedores, cotizaciones, minimos, adjuntos, traspasos_in, traspasos_in_items, trabajadores, trab_priv, importaciones, nominas, asistencias, horas_extras, trab_banco, cierres, ajustes, trab_docs] = await Promise.all([
      this._all('obras?select=*&order=nombre'),
      this._all('perfiles?select=*&order=nombre'),
      this._all('insumos?select=*&order=clave'),
      obraId ? this._all(`presupuesto?select=*&${o}`) : [],
      obraId ? this._all(`requisiciones?select=*&${o}&order=creada`) : [],
      obraId ? this._all(`req_items?select=*,requisiciones!inner(obra_id)&requisiciones.obra_id=eq.${obraId}`).then(r => strip(r, 'requisiciones')) : [],
      obraId ? this._all(`ordenes_compra?select=*&${o}&order=creada`).catch(() => []) : [],
      obraId ? this._all(`oc_items?select=*,ordenes_compra!inner(obra_id)&ordenes_compra.obra_id=eq.${obraId}`).then(r => strip(r, 'ordenes_compra')).catch(() => []) : [],
      obraId ? this._all(`movimientos?select=*&${o}&order=creado`).catch(() => []) : [],
      obraId ? this._all(`mov_items?select=*,movimientos!inner(obra_id)&movimientos.obra_id=eq.${obraId}`).then(r => strip(r, 'movimientos')).catch(() => []) : [],
      obraId ? this._req(`bitacora?select=*&${o}&order=fecha.desc&limit=200`).catch(() => []) : [],
      this._all('proveedores?select=*&order=nombre').catch(() => []),
      obraId ? this._all(`cotizaciones?select=*&${o}`).catch(() => []) : [],
      obraId ? this._all(`minimos?select=*&${o}`).catch(() => []) : [],
      obraId ? this._all(`adjuntos?select=*&${o}`).catch(() => []) : [],
      obraId ? this._all(`movimientos?select=*&obra_destino_id=eq.${obraId}`).catch(() => []) : [],
      obraId ? this._all(`mov_items?select=*,movimientos!inner(obra_destino_id)&movimientos.obra_destino_id=eq.${obraId}`).then(r => strip(r, 'movimientos')).catch(() => []) : [],
      this._all('trabajadores?select=*&order=no_empleado').catch(() => []),
      this._all('trabajadores_priv?select=*').catch(() => []),
      this._all('importaciones_integra?select=*&order=fecha').catch(() => []),
      obraId ? this._all(`nominas?select=*&${o}`).catch(() => []) : [],
      obraId ? this._all(`asistencias?select=*&${o}&fecha=gte.${desde}`).catch(() => []) : [],
      obraId ? this._all(`horas_extras?select=*&${o}&fecha=gte.${desde}`).catch(() => []) : [],
      this._all('trabajadores_banco?select=*').catch(() => []),
      obraId ? this._all(`cierres_semana?select=*&${o}`).catch(() => []) : [],
      obraId ? this._all(`nomina_ajustes?select=*&${o}`).catch(() => []) : [],
      this._all('trabajador_docs?select=*').catch(() => []),
    ]);
    const [conceptos, estimaciones, est_items, contrato_config] = obraId ? await Promise.all([
      this._all(`contrato_conceptos?select=*&${o}&order=orden`).catch(() => []), this._all(`estimaciones?select=*&${o}&order=numero`).catch(() => []),
      this._all(`est_items?select=*&${o}`).catch(() => []), this._all(`contrato_config?select=*&${o}`).catch(() => [])]) : [[], [], [], []];
    return { conceptos, estimaciones, est_items, contrato_config, obras, perfiles, insumos, presupuesto, requisiciones, req_items, ordenes_compra, oc_items, movimientos, mov_items, bitacora: (bitacora || []).reverse(), proveedores, cotizaciones, minimos, adjuntos, traspasos_in, traspasos_in_items, trabajadores, trab_priv, importaciones, nominas, asistencias, horas_extras, trab_banco, cierres, ajustes, trab_docs };
  }
  async insert(t, rows) {
    const out = [];
    if (t === 'bitacora') { await this._req(t, { method: 'POST', body: rows, headers: { Prefer: 'return=minimal' } }); return rows; }
    for (let i = 0; i < rows.length; i += 500) out.push(...await this._req(t, { method: 'POST', body: rows.slice(i, i + 500), headers: { Prefer: 'return=representation' } }));
    return out;
  }
  async update(t, id, patch) { const r = await this._req(`${t}?id=eq.${id}`, { method: 'PATCH', body: patch, headers: { Prefer: 'return=representation' } }); if (!r || !r.length) throw new Error('No tienes permiso para este cambio'); return r[0]; }
  async remove(t, field, val) { await this._req(`${t}?${field}=eq.${val}`, { method: 'DELETE' }); }
  async rangoRH(obraId, desde) { const [asistencias, horas_extras] = await Promise.all([this._all(`asistencias?select=*&obra_id=eq.${obraId}&fecha=gte.${desde}`), this._all(`horas_extras?select=*&obra_id=eq.${obraId}&fecha=gte.${desde}`)]); return { asistencias, horas_extras }; }
  async updatePriv(tid, patch) { await this._req(`trabajadores_priv?trabajador_id=eq.${tid}`, { method: 'PATCH', body: patch }); }
  async updateBanco(tid, patch) { await this._req(`trabajadores_banco?trabajador_id=eq.${tid}`, { method: 'PATCH', body: patch }); }
  async subirArchivo(blob, ruta, bucket = 'evidencias') {
    const tok = await this._token();
    const r = await fetch(`${this.url}/storage/v1/object/${bucket}/${ruta}`, { method: 'POST', headers: { apikey: this.key, Authorization: 'Bearer ' + tok, 'Content-Type': blob.type || 'application/octet-stream', 'x-upsert': 'true' }, body: blob });
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.message || j.error || 'No se pudo subir'); }
    return ruta;
  }
  async urlArchivo(ruta, bucket = 'evidencias') {
    const tok = await this._token();
    const r = await fetch(`${this.url}/storage/v1/object/sign/${bucket}/${ruta}`, { method: 'POST', headers: { apikey: this.key, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 3600 }) });
    const j = await r.json(); if (!r.ok) throw new Error(j.message || 'Sin acceso'); return `${this.url}/storage/v1${j.signedURL || j.signedUrl}`;
  }
}

const DB = MODO_DEMO ? new DemoStore() : new SupaStore(CFG.supabaseUrl, CFG.supabaseKey);

// ---------------------------------------------------------------------
// Estado
// ---------------------------------------------------------------------
const S = { me: null, obra: null, d: null, ruta: 'inicio', sub: null };
const RH_DESDE = () => { const d = new Date(); d.setDate(d.getDate() - 75); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const byId = (t, id) => (S.d[t] || []).find(x => x.id === id);
const insumo = id => byId('insumos', id);
const perfilNombre = id => { const p = byId('perfiles', id); return p ? p.nombre : ''; };

async function recargar() {
  const obraId = S.obra ? S.obra.id : localStorage.getItem('i2m_obra');
  S.d = await DB.loadAll(obraId);
  let obra = S.d.obras.find(o => o.id === obraId);
  if (!obra) {
    const vis = S.d.obras.filter(o => veTodasObras() || (S.me.obras || []).includes(o.id));
    obra = vis[0] || null;
    if (obra && obra.id !== obraId) { S.obra = obra; try { localStorage.setItem('i2m_obra', obra.id); } catch (e) { } S.d = await DB.loadAll(obra.id); }
  }
  S.obra = obra; S.rhDesde = RH_DESDE(); calcular();
}
async function log(tabla, registro, accion, detalle) {
  try { await DB.insert('bitacora', [{ obra_id: S.obra && S.obra.id, tabla, registro, accion, detalle, usuario: S.me.id, fecha: new Date().toISOString() }]); } catch (e) { }
}

// ---------------------------------------------------------------------
// Cálculos: balance por insumo
// ---------------------------------------------------------------------
const OC_VIGENTE = ['autorizada', 'recibida_parcial', 'recibida'];
const OC_ABIERTA = ['borrador', 'por_autorizar', 'autorizada', 'recibida_parcial', 'recibida'];
function calcular() {
  const d = S.d, B = {};
  const g = id => B[id] || (B[id] = { insumo_id: id, pres: 0, imp_pres: 0, req: 0, comp: 0, imp_comp: 0, ent: 0, sal: 0 });
  d.presupuesto.forEach(p => { const b = g(p.insumo_id); b.pres += num(p.cantidad); b.imp_pres += num(p.cantidad) * num(p.costo_unitario); });
  const reqOk = new Set(d.requisiciones.filter(r => r.estado !== 'rechazada').map(r => r.id));
  d.req_items.forEach(i => { if (i.insumo_id && reqOk.has(i.req_id)) g(i.insumo_id).req += num(i.cantidad); });
  const ocOk = new Set(d.ordenes_compra.filter(o => OC_VIGENTE.includes(o.estado)).map(o => o.id));
  d.oc_items.forEach(i => { if (i.insumo_id && ocOk.has(i.oc_id)) { const b = g(i.insumo_id); b.comp += num(i.cantidad); b.imp_comp += num(i.cantidad) * num(i.precio_unitario); } });
  const tipo = {}; d.movimientos.forEach(m => tipo[m.id] = m.tipo);
  d.mov_items.forEach(i => { if (!i.insumo_id || !tipo[i.mov_id]) return; const b = g(i.insumo_id); const t = tipo[i.mov_id], c = num(i.cantidad);
    if (t === 'entrada') b.ent += c; else if (t === 'salida') b.sal += c; else if (t === 'dev_obra') b.sal -= c;
    b.mov = (b.mov || 0) + (MOV[t] ? MOV[t].s : 0) * c; });
  Object.values(B).forEach(b => { b.exist = r4(b.mov || 0); b.pu_pres = b.pres ? b.imp_pres / b.pres : 0; b.exc_cant = b.comp > b.pres + EPS; b.exc_imp = b.imp_comp > b.imp_pres + 0.01; b.exc = b.exc_cant || b.exc_imp; b.exc_req = b.req > b.pres + EPS; });
  S.B = B;
}
const bal = id => S.B[id] || { pres: 0, imp_pres: 0, req: 0, comp: 0, imp_comp: 0, ent: 0, sal: 0, exist: 0, pu_pres: 0 };

// Revisión de una OC contra presupuesto (lo mismo que hace el servidor)
function revisarOC(items, ocId) {
  const prev = {};
  const ocOk = new Set(S.d.ordenes_compra.filter(o => OC_VIGENTE.includes(o.estado) && o.id !== ocId).map(o => o.id));
  S.d.oc_items.forEach(i => { if (i.insumo_id && ocOk.has(i.oc_id)) { const p = prev[i.insumo_id] || (prev[i.insumo_id] = { c: 0, i: 0 }); p.c += num(i.cantidad); p.i += num(i.cantidad) * num(i.precio_unitario); } });
  const agg = {};
  items.forEach(it => { const k = it.insumo_id || ('libre:' + it.descripcion); const a = agg[k] || (agg[k] = { c: 0, i: 0 }); a.c += num(it.cantidad); a.i += num(it.cantidad) * num(it.precio_unitario); });
  let excede = false;
  const lineas = items.map(it => {
    const b = it.insumo_id ? bal(it.insumo_id) : null; const k = it.insumo_id || ('libre:' + it.descripcion);
    const p = (it.insumo_id && prev[it.insumo_id]) || { c: 0, i: 0 }; const a = agg[k];
    const fuera = !b || b.pres <= 0;
    const totC = p.c + a.c, totI = p.i + a.i;
    const exC = fuera || totC > (b ? b.pres : 0) + EPS, exI = fuera || totI > (b ? b.imp_pres : 0) + 0.01;
    if (exC || exI) excede = true;
    return { fuera, exC, exI, pres: b ? b.pres : 0, impPres: b ? b.imp_pres : 0, prevC: p.c, prevI: p.i, totC, totI, difC: totC - (b ? b.pres : 0), difI: totI - (b ? b.imp_pres : 0) };
  });
  return { excede, lineas };
}

// ---------------------------------------------------------------------
// Arranque y sesión
// ---------------------------------------------------------------------
async function iniciar() {
  try { S.me = await DB.session(); } catch (e) { S.me = null; pantallaLogin(e.message); return; }
  if (!S.me) return pantallaLogin();
  await entrar();
}
async function entrar() {
  $('#login').classList.add('hide');
  $('#app').classList.remove('hide');
  try { await recargar(); } catch (e) { toast('Error al cargar: ' + e.message, 5000); }
  if (MODO_DEMO) { const id = DB.pendingSamples(); if (id) { await crearEjemplos(); await recargar(); } }
  window.onhashchange = () => { if (S.me) ir(location.hash.slice(1)); };
  ir(location.hash.slice(1) || 'inicio');
}
function pantallaLogin(err) {
  $('#app').classList.add('hide');
  const L = $('#login'); L.classList.remove('hide');
  L.innerHTML = `<div class="lg-wrap">
    <aside class="lg-brand"><div class="lg-logo"><svg class="i2m" viewBox="0 0 240 82" role="img" aria-label="I2M"><use href="#i2mlogo"/></svg></div>
      <div class="lg-tag">Control de obra<br>y materiales</div>
      <ul class="lg-list"><li>${ic('layers', 18)} Explosión de insumos desde Excel</li><li>${ic('clip', 18)} Requisas desde el celular</li><li>${ic('cart', 18)} Órdenes de compra con autorización</li><li>${ic('chart', 18)} Balance y alarmas contra presupuesto</li></ul>
      <svg class="lg-art" viewBox="0 0 400 220" aria-hidden="true"><g fill="none" stroke="rgba(255,255,255,.35)" stroke-width="2"><path d="M20 200h360"/><path d="M60 200V90h70v110M150 200V40h90v160M260 200V110h80v90"/><path d="M75 110h40M75 135h40M75 160h40M165 60h60M165 85h60M165 110h60M165 135h60M165 160h60M275 130h50M275 155h50"/><path d="M240 40l60-25v25"/></g></svg>
    </aside>
    <main class="lg-form"><div class="lg-box">
      <div class="lg-mlogo"><svg class="i2m" viewBox="0 0 240 82" role="img" aria-label="I2M"><use href="#i2mlogo"/></svg></div>
      <h1>Entrar</h1><p class="sm">Usa tu usuario y tu NIP de 6 números.</p>
      ${err ? `<div class="alert bad">${esc(err)}</div>` : ''}
      <form id="lf" class="grid" style="margin-top:14px" autocomplete="on">
        <label class="f">Usuario<input class="i" id="lu" autocomplete="username" autocapitalize="none" spellcheck="false" required placeholder="ej. pedro.sup"></label>
        <label class="f">NIP<input class="i nip" type="password" id="lp" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="current-password" required placeholder="••••••"></label>
        <button class="btn p big">Entrar</button>
      </form>
      ${MODO_DEMO ? `<div class="lg-demo"><div class="sm"><b>Modo de prueba.</b> Todos los usuarios de prueba tienen NIP <b>123456</b>. Entrar rápido como:</div>
        <div class="chips">${Object.entries(ROLES).map(([k, r]) => `<button type="button" data-r="${k}">${esc(r.n)}</button>`).join('')}</div></div>` : ''}
    </div></main></div>`;
  $('#lf').onsubmit = async e => {
    e.preventDefault(); const b = $('#lf button'); b.disabled = true; b.textContent = 'Entrando…';
    try { S.me = await DB.login($('#lu').value.trim(), $('#lp').value.trim()); location.hash = 'inicio'; entrar(); }
    catch (er) { pantallaLogin(er.message); }
  };
  $$('.lg-demo [data-r]', L).forEach(b => b.onclick = async () => { S.me = await DB.loginDemo(b.dataset.r); location.hash = 'inicio'; entrar(); });
}
async function salir() { await DB.logout(); S.me = null; S.obra = null; location.hash = ''; pantallaLogin(); }

// ---------------------------------------------------------------------
// Navegación
// ---------------------------------------------------------------------
function contadores() {
  const c = {};
  const d = S.d;
  if (can.autorizarReq()) c.requisas = d.requisiciones.filter(r => r.estado === 'por_autorizar').length;
  else if (can.crearOC()) c.requisas = d.requisiciones.filter(r => ['pendiente', 'aprobada'].includes(r.estado)).length;
  if (can.algunaAutOC()) c.oc = d.ordenes_compra.filter(o => o.estado === 'por_autorizar' && can.autorizarOC(o)).length;
  if (can.almacen()) c.almacen = d.ordenes_compra.filter(o => ['autorizada', 'recibida_parcial'].includes(o.estado)).length;
  return c;
}
function pintarNav() {
  const mods = misModulos(), c = contadores();
  const qa = [['inicio', 'home', 'Inicio'], [mods.includes('balance') ? 'balance' : mods.includes('reportes') ? 'reportes' : 'inicio', 'pie', 'Tablero: balance vs presupuesto'], [mods.includes('usuarios') ? 'usuarios' : mods.includes('proyectos') && S.obra ? 'proyectos/' + S.obra.id : 'inicio', 'gear', 'Configuración: obra, usuarios y permisos']];
  if ($('#qa')) $('#qa').innerHTML = qa.map(([h, i, t], k) => `<a href="#${h}" class="q${k}" aria-label="${t}" data-tip="${t}">${ic(i, 22)}</a>`).join('');
  $('#nav').innerHTML = navGrupos(mods, c) + `<a href="#" id="navSalir">${ic('out')}<span>Salir</span></a>`;
  $$('#nav .ngh').forEach(b => b.onclick = () => { const g = b.parentElement, ab = !g.classList.contains('ab'); g.classList.toggle('ab', ab); S._navAb[b.dataset.g] = ab; });
  $('#navSalir').onclick = e => { e.preventDefault(); salir(); };
  const bm = mods.slice(0, 4);
  const resto = mods.slice(4);
  $('#bnav').innerHTML = bm.map(m => `<a href="#${m}" class="${S.ruta === m ? 'on' : ''}">${ic(MODS[m].ic, 22)}<span>${MODS[m].tc || MODS[m].t}</span>${c[m] ? `<span class="cnt">${c[m]}</span>` : ''}</a>`).join('') +
    `<a href="#mas" class="${S.ruta === 'mas' || resto.includes(S.ruta) ? 'on' : ''}">${ic('more', 22)}<span>Más</span></a>`;
  const nAv = S.obra ? avisos().length : 0;
  $('#bell').innerHTML = `${ic('bell', 20)}${nAv ? `<span class="cnt">${nAv}</span>` : ''}`; $('#bell').onclick = abrirAvisos;
  $('#me').innerHTML = `<div class="av">${esc((S.me.nombre || '?').split(' ').map(x => x[0]).slice(0, 2).join(''))}</div><div><b>${esc(S.me.nombre)}</b><small>${esc(ROLES[rol()].n)}</small></div>`;
  const vis = S.d.obras.filter(o => veTodasObras() || (S.me.obras || []).includes(o.id));
  const grupos = {}; vis.forEach(o => (grupos[o.proyecto || 'OBRAS'] || (grupos[o.proyecto || 'OBRAS'] = [])).push(o));
  const opt = o => `<option value="${o.id}" ${S.obra && o.id === S.obra.id ? 'selected' : ''}>${esc(o.contrato ? o.contrato + ' · ' : '')}${esc(o.nombre)}</option>`;
  $('#obraSel').innerHTML = (Object.keys(grupos).length > 1 ? Object.entries(grupos).map(([g, l]) => `<optgroup label="${esc(g)}">${l.map(opt).join('')}</optgroup>`).join('') : vis.map(opt).join('')) +
    (can.admin() ? '<option value="__nueva">+ Nueva obra…</option>' : '') + (vis.length ? '' : '<option>Sin obra asignada</option>');
  $('#obraSel').onchange = async e => {
    if (e.target.value === '__nueva') { e.target.value = S.obra ? S.obra.id : ''; return nuevaObra(); }
    S.obra = S.d.obras.find(o => o.id === e.target.value); try { localStorage.setItem('i2m_obra', S.obra.id); } catch (er) { }
    await recargar(); ir(S.ruta);
  };
  const db = $('#demoBar');
  if (MODO_DEMO) { db.classList.remove('hide'); db.innerHTML = `Modo de prueba · entraste como <b>${esc(ROLES[rol()].n)}</b> · <a href="#" id="cambiaRol">cambiar de puesto</a> · <a href="#" id="resetDemo">reiniciar datos de prueba</a>`;
    $('#cambiaRol').onclick = e => { e.preventDefault(); salir(); };
    $('#resetDemo').onclick = async e => { e.preventDefault(); if (await confirmar('Reiniciar datos de prueba', 'Se borran las requisas, órdenes y movimientos de prueba y se vuelve a cargar el ejemplo.', { ok: 'Reiniciar', peligro: true }) !== null) { await DB.reset(); sessionStorage.clear(); location.hash = ''; location.reload(); } };
  } else db.classList.add('hide');
}
function ir(ruta) {
  ruta = ruta || 'inicio'; const k = ruta.indexOf('/'); const r = k < 0 ? ruta : ruta.slice(0, k), sub = k < 0 ? '' : ruta.slice(k + 1);
  const mods = misModulos();
  S.ruta = (r === 'mas' || mods.includes(r)) ? r : 'inicio'; S.sub = sub ? decodeURIComponent(sub) : null;
  pintarNav();
  const V = $('#view'); V.innerHTML = '';
  $('#title').textContent = S.ruta === 'mas' ? 'Más' : MODS[S.ruta].t;
  $('#crumb').textContent = S.obra ? [S.obra.contrato ? 'Contrato ' + S.obra.contrato : S.obra.clave, S.obra.proyecto, S.obra.ubicacion].filter(Boolean).join(' · ') : '';
  if (!S.obra && !['usuarios', 'mas', 'proyectos'].includes(S.ruta)) { V.innerHTML = `<div class="card empty">No tienes obra asignada. ${can.admin() ? 'Crea una obra con el selector de arriba.' : 'Pide al director que te asigne una obra.'}</div>`; return; }
  try { VIEWS[S.ruta](V, S.sub); } catch (e) { console.error(e); V.innerHTML = `<div class="alert bad">Error: ${esc(e.message)}</div>`; }
  window.scrollTo(0, 0);
}
const irA = r => { if (location.hash.slice(1) === r) ir(r); else location.hash = r; };
async function accion(btn, fn) { // ejecuta una acción con botón bloqueado y recarga
  const t = btn ? btn.textContent : ''; if (btn) { btn.disabled = true; btn.textContent = 'Guardando…'; }
  try { const r = await fn(); await recargar(); return r; }
  catch (e) { console.error(e); toast('No se pudo: ' + e.message, 5000); if (btn) { btn.disabled = false; btn.textContent = t; } throw e; }
}
const genNip = () => String(Math.floor(100000 + Math.random() * 900000));
const sugUsuario = n => { const p = String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z\s]/g, '').trim().split(/\s+/).filter(Boolean); return p.length ? (p[0] + (p[1] ? '.' + p[1] : '')).slice(0, 24) : ''; };
function nuevaObra() { return formObra(null); }
function formObra(obra) {
  const P = S.d.perfiles.filter(p => p.activo !== false);
  const dirs = P.filter(p => ['director', 'gerente'].includes(p.rol));
  const personal = P.filter(p => !['director', 'gerente'].includes(p.rol));
  const nuevos = []; // {nombre, usuario, nip, rol}
  modal(`<h3 class="mh">${ic('building')} ${obra ? 'Datos de la obra' : 'Nueva obra'}</h3>
    <div class="grid g2 st">
      <label class="f">No. de contrato<input class="i" id="oK" value="${esc(obra ? obra.contrato || '' : '')}" placeholder="MPPC-21391"></label>
      <label class="f">Proyecto / desarrollo<input class="i" id="oPr" list="proyectos" value="${esc(obra ? obra.proyecto || '' : '')}" placeholder="MOON PALACE"></label>
      <datalist id="proyectos">${[...new Set(S.d.obras.map(o => o.proyecto).filter(Boolean))].map(p => `<option>${esc(p)}</option>`).join('')}</datalist>
      <label class="f">Nombre de la obra / alcance del contrato<input class="i" id="oN" value="${esc(obra ? obra.nombre : '')}" placeholder="INSTALACIONES ELÉCTRICAS TORRE A"></label>
      <label class="f">Clave corta<input class="i" id="oC" value="${esc(obra ? obra.clave : '')}" placeholder="Se llena con el contrato"></label>
      <label class="f">Monto del contrato <span class="xs">(se llena solo al subir el presupuesto)</span><input class="i num" id="oMo" inputmode="decimal" value="${esc(obra && obra.monto_contrato != null ? obra.monto_contrato : '')}" placeholder="Se jala del presupuesto"></label>
      <label class="f">Cliente<input class="i" id="oCl" value="${esc(obra ? obra.cliente || '' : '')}"></label>
      <label class="f">Ubicación / dirección<input class="i" id="oU" value="${esc(obra ? obra.ubicacion || '' : '')}" placeholder="Tulum, Q. Roo"></label>
      <label class="f">Inicio<input class="i" type="date" id="oFi" value="${esc(obra ? obra.fecha_inicio || '' : '')}"></label>
      <label class="f">Término<input class="i" type="date" id="oFf" value="${esc(obra ? obra.fecha_fin || '' : '')}"></label>
      <label class="f">Director de la obra<select class="i" id="oD"><option value="">—</option>${dirs.map(p => `<option value="${p.id}" ${obra && obra.director_id === p.id ? 'selected' : ''}>${esc(p.nombre)} · ${esc(ROLES[p.rol].n)}</option>`).join('')}</select></label>
      <label class="f">Moneda<select class="i" id="oM">${['MXN', 'USD', 'DOP'].map(m => `<option ${obra && obra.moneda === m ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
    </div>
    <div class="sec-t">Supervisores, residentes y equipo de la obra</div>
    <div class="pick">${personal.length ? personal.map(p => `<label class="pk"><input type="checkbox" class="oP" value="${p.id}" ${obra && (p.obras || []).includes(obra.id) ? 'checked' : ''}><span><b>${esc(p.nombre)}</b><small>${esc(ROLES[p.rol].n)} · ${esc(p.usuario || '')}</small></span></label>`).join('') : '<div class="xs">Todavía no hay personal dado de alta.</div>'}</div>
    <div id="oNu"></div>
    <button class="btn sm" id="oAdd" type="button">${ic('plus', 16)} Agregar supervisor nuevo (con usuario y NIP)</button>
    ${obra ? '' : `<label class="pk" style="margin-top:12px"><input type="checkbox" id="oEj"><span><b>Cargar datos de ejemplo</b><small>Pone el presupuesto de muestra (Departamentos Tulum) para practicar. Después puedes reemplazarlo con el Excel real.</small></span></label>`}
    <div class="row" style="margin-top:16px"><span class="sp"></span><button class="btn" id="oX">Cancelar</button><button class="btn p" id="oOk">${obra ? 'Guardar' : 'Crear obra'}</button></div>`, (box, close) => {
    const pintarNuevos = () => {
      $('#oNu', box).innerHTML = nuevos.map((n, k) => `<div class="nu"><input class="i" data-n="${k}" data-f="nombre" placeholder="Nombre completo" value="${esc(n.nombre)}">
        <input class="i" data-n="${k}" data-f="usuario" placeholder="usuario" value="${esc(n.usuario)}" autocapitalize="none">
        <input class="i nip" data-n="${k}" data-f="nip" value="${esc(n.nip)}" inputmode="numeric" maxlength="6">
        <select class="i" data-n="${k}" data-f="rol">${['supervisor', 'residente', 'tecnico', 'almacen_recepcion', 'almacen_encargado', 'compras'].map(r => `<option value="${r}" ${n.rol === r ? 'selected' : ''}>${ROLES[r].n}</option>`).join('')}</select>
        <button class="btn sm bad" type="button" data-x="${k}">✕</button></div>`).join('');
      $$('[data-n]', box).forEach(i => i.oninput = () => { const n = nuevos[+i.dataset.n]; n[i.dataset.f] = i.value; if (i.dataset.f === 'nombre' && !n._u) { n.usuario = sugUsuario(i.value); const u = $(`[data-n="${i.dataset.n}"][data-f="usuario"]`, box); if (u) u.value = n.usuario; } if (i.dataset.f === 'usuario') n._u = true; });
      $$('[data-x]', box).forEach(b => b.onclick = () => { nuevos.splice(+b.dataset.x, 1); pintarNuevos(); });
    };
    $('#oAdd', box).onclick = () => { nuevos.push({ nombre: '', usuario: '', nip: genNip(), rol: 'supervisor' }); pintarNuevos(); };
    $('#oX', box).onclick = close;
    $('#oOk', box).onclick = async e => {
      const contrato = $('#oK', box).value.trim().toUpperCase();
      const row = { contrato, proyecto: $('#oPr', box).value.trim().toUpperCase(), monto_contrato: $('#oMo', box).value.trim() === '' ? null : num($('#oMo', box).value), clave: ($('#oC', box).value.trim() || contrato).toUpperCase(), nombre: $('#oN', box).value.trim().toUpperCase(), cliente: $('#oCl', box).value.trim().toUpperCase(), ubicacion: $('#oU', box).value.trim(), fecha_inicio: $('#oFi', box).value || null, fecha_fin: $('#oFf', box).value || null, director_id: $('#oD', box).value || null, moneda: $('#oM', box).value };
      if (!row.contrato) return toast('Pon el número de contrato'); if (!row.nombre) return toast('Pon el nombre de la obra');
      if (S.d.obras.some(x => x.clave === row.clave && (!obra || x.id !== obra.id))) return toast('Esa clave / contrato ya existe');
      for (const n of nuevos) { if (!n.nombre.trim() || !n.usuario.trim()) return toast('Completa nombre y usuario de los nuevos'); if (!/^[0-9]{6}$/.test(n.nip)) return toast('El NIP debe ser de 6 números'); }
      const elegidos = new Set($$('.oP', box).filter(c => c.checked).map(c => c.value));
      const ejemplo = !obra && $('#oEj', box) && $('#oEj', box).checked;
      let o;
      await accion(e.target, async () => {
        if (obra) o = await DB.update('obras', obra.id, row); else [o] = await DB.insert('obras', [{ ...row, activa: true }]);
        for (const p of personal) {
          const tiene = (p.obras || []).includes(o.id), quiere = elegidos.has(p.id);
          if (tiene !== quiere) await DB.update('perfiles', p.id, { obras: quiere ? [...(p.obras || []), o.id] : (p.obras || []).filter(x => x !== o.id) });
        }
        for (const n of nuevos) await DB.crearUsuario(n.usuario.trim().toLowerCase(), n.nip, n.nombre, n.rol, [o.id]);
        if (ejemplo) await cargarEjemploPresupuesto(o.id);
        const claves = [o.contrato, o.clave].filter(Boolean).map(x => String(x).toUpperCase());
        for (const t of (S.d.trabajadores || []).filter(t => !t.obra_id && t.obra_integra && claves.includes(String(t.obra_integra).toUpperCase()))) await DB.update('trabajadores', t.id, { obra_id: o.id });
        if (!obra) await log('obras', o.id, 'crear', `Obra ${o.nombre} dada de alta por ${S.me.nombre}`);
        S.obra = o; try { localStorage.setItem('i2m_obra', o.id); } catch (er) { }
      });
      close();
      if (nuevos.length) mostrarAccesos(nuevos.map(n => ({ nombre: n.nombre.toUpperCase(), usuario: n.usuario.trim().toLowerCase(), nip: n.nip, rol: n.rol })), o.nombre);
      toast(obra ? 'Obra actualizada' : 'Obra creada'); irA(obra ? (S.ruta === 'proyectos' ? 'proyectos/' + o.id : 'usuarios/obras') : (ejemplo ? 'explosion' : 'proyectos/' + o.id));
    };
  });
}
async function cargarEjemploPresupuesto(obraId) {
  const sd = window.I2M_SEED; if (!sd) return;
  const map = {}; S.d.insumos.forEach(i => map[i.clave] = i.id);
  const nuevos = sd.insumos.filter(i => !map[i.clave]).map(i => ({ ...i, activo: true }));
  if (nuevos.length) (await DB.insert('insumos', nuevos)).forEach(i => map[i.clave] = i.id);
  await DB.insert('presupuesto', sd.presupuesto.map(p => ({ obra_id: obraId, insumo_id: map[p.clave], capitulo: p.capitulo, partida: p.partida || '', cantidad: p.cantidad, costo_unitario: p.costo_unitario })));
}
function mostrarAccesos(lista, obraNombre) {
  const txt = lista.map(n => `${n.nombre} (${ROLES[n.rol] ? ROLES[n.rol].n : n.rol})\nUsuario: ${n.usuario}\nNIP: ${n.nip}`).join('\n\n');
  modal(`<h3 class="mh">${ic('key')} Accesos para entregar</h3><p class="sm">Entrégale a cada persona su usuario y su NIP${obraNombre ? ' de la obra <b>' + esc(obraNombre) + '</b>' : ''}. El NIP no se vuelve a mostrar; si lo olvidan, cámbialo en "Usuarios y permisos".</p>
    <div class="accs">${lista.map(n => `<div class="acc"><b>${esc(n.nombre)}</b><small>${esc(ROLES[n.rol] ? ROLES[n.rol].n : n.rol)}</small><div class="row"><span class="tag">Usuario <b>${esc(n.usuario)}</b></span><span class="tag br">NIP <b>${esc(n.nip)}</b></span></div></div>`).join('')}</div>
    <div class="row" style="margin-top:14px"><button class="btn" id="acC">Copiar texto</button><span class="sp"></span><button class="btn p" id="acX">Listo</button></div>`, (box, close) => {
    $('#acX', box).onclick = close;
    $('#acC', box).onclick = async () => { try { await navigator.clipboard.writeText(txt); toast('Copiado'); } catch (e) { toast('No se pudo copiar'); } };
  });
}

// ---------------------------------------------------------------------
// Componentes compartidos
// ---------------------------------------------------------------------
const EST_REQ = { pendiente: ['Nueva', 'info'], por_autorizar: ['Por autorizar', 'bad'], aprobada: ['Autorizada', 'ok'], en_oc: ['En compra', 'br'], surtida: ['Surtida', 'ok'], rechazada: ['Rechazada', ''] };
const EST_OC = { borrador: ['Borrador', ''], por_autorizar: ['Por autorizar', 'warn'], autorizada: ['Autorizada', 'ok'], rechazada: ['Rechazada', 'bad'], recibida_parcial: ['Recibida parcial', 'info'], recibida: ['Recibida', 'ok'], cancelada: ['Cancelada', ''] };
const tag = (m, e) => { const x = m[e] || [e, '']; return `<span class="tag ${x[1]}">${esc(x[0])}</span>`; };
function barra(a, b) { const p = b ? a / b * 100 : (a > 0 ? 101 : 0); const c = p > 100.01 ? 'b' : p >= 90 ? 'w' : ''; return `<div class="bar" title="${Math.round(p)}%"><i class="${c}" style="width:${Math.min(100, p)}%"></i></div>`; }

// Buscador de insumos (catálogo + explosión de la obra)
// Insumos de ESTA obra: los de su explosión (sin mano de obra/equipo); con almacen=true también los que tienen movimientos aquí
function insumosDeObra(almacen = false) {
  const ids = new Set(S.d.presupuesto.filter(p => !esNoMat(p)).map(p => p.insumo_id));
  if (almacen) { Object.values(S.B || {}).forEach(b => { if (b.ent > 0 || b.sal !== 0 || Math.abs(b.exist) > EPS) ids.add(b.insumo_id); }); (S.d.minimos || []).forEach(m => ids.add(m.insumo_id)); }
  return S.d.insumos.filter(i => ids.has(i.id));
}
function buscadorInsumo(input, onPick, opts = {}) {
  const wrap = input.parentElement; wrap.classList.add('rel');
  let box = null, sel = -1, res = [];
  const cerrar = () => { if (box) box.remove(); box = null; sel = -1; };
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  input.addEventListener('input', () => {
    const q = norm(input.value).split(/\s+/).filter(Boolean); cerrar(); if (!q.length) return;
    res = (opts.todos ? S.d.insumos : insumosDeObra(opts.almacen)).filter(i => i.activo !== false && !GRUPOS_NO_MAT.includes(i.familia || '')).map(i => ({ i, h: norm(i.clave + ' ' + i.descripcion + ' ' + (i.descripcion_larga || '')) }))
      .filter(x => q.every(w => x.h.includes(w))).map(x => x.i)
      .sort((a, b) => (bal(b.id).pres > 0) - (bal(a.id).pres > 0)).slice(0, 25);
    box = document.createElement('div'); box.className = 'sugg';
    box.innerHTML = res.length ? res.map((i, k) => { const b = bal(i.id); return `<button type="button" data-k="${k}"><div style="font-weight:600">${esc(i.descripcion)}</div><div class="xs"><span class="mono">${esc(i.clave)}</span> · ${esc(i.unidad)} · ${b.pres > 0 ? `explosión ${fCant(b.pres)} · pedido ${fCant(b.req)} · disponible <b>${fCant(Math.max(0, b.pres - b.req))}</b>` : '<span style="color:var(--bad)">fuera de la explosión</span>'}</div></button>`; }).join('')
      : `<div class="empty" style="padding:12px">${S.d.presupuesto.length ? 'No está en la explosión de esta obra.' : 'Esta obra todavía no tiene presupuesto cargado.'} Puedes agregarlo como material fuera de catálogo.</div>`;
    wrap.appendChild(box);
    $$('button', box).forEach(b => b.onmousedown = e => { e.preventDefault(); const it = res[+b.dataset.k]; cerrar(); onPick(it); });
  });
  input.addEventListener('keydown', e => {
    if (!box) return; const bs = $$('button', box);
    if (e.key === 'ArrowDown') { sel = Math.min(bs.length - 1, sel + 1); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); e.preventDefault(); }
    else if (e.key === 'Enter' && sel >= 0) { e.preventDefault(); const it = res[sel]; cerrar(); onPick(it); return; }
    else if (e.key === 'Escape') cerrar();
    bs.forEach((b, k) => b.classList.toggle('on', k === sel));
  });
  input.addEventListener('blur', () => setTimeout(cerrar, 150));
}
function exportar(nombre, hojas) { XLSXLite.write(hojas, nombre.replace(/[\\/:*?"<>|]/g, '-') + '.xlsx'); }
function imprimir(html) { $('#print').innerHTML = html; setTimeout(() => window.print(), 50); }
const encabezadoImp = (titulo, folio) => `<div style="display:flex;align-items:center;border-bottom:2px solid #000;padding-bottom:6px;margin-bottom:8px">
  <svg viewBox="0 0 240 82" style="width:80px;height:28px"><use href="#i2mlogo"/></svg><div style="flex:1;text-align:center;font-size:15px;font-weight:700">${esc(titulo)}</div><div style="font-weight:700">${esc(folio || '')}</div></div>
  <div style="margin-bottom:8px"><b>Obra:</b> ${esc(S.obra.nombre)} · <b>Contrato:</b> ${esc(S.obra.contrato || S.obra.clave)}${S.obra.proyecto ? ' · ' + esc(S.obra.proyecto) : ''}${S.obra.ubicacion ? ' · ' + esc(S.obra.ubicacion) : ''}</div>`;
function sigFolio(pref, lista, campo = 'folio') {
  let mx = 0; lista.forEach(x => { const m = String(x[campo] || '').match(/(\d+)\s*$/); if (m) mx = Math.max(mx, +m[1]); });
  return `${pref}-${String(mx + 1).padStart(4, '0')}`;
}

// ---------------------------------------------------------------------
// VISTAS
// ---------------------------------------------------------------------
const VIEWS = {};

// ===== INICIO =====
VIEWS.inicio = V => {
  const d = S.d, B = Object.values(S.B);
  const presT = B.reduce((a, b) => a + b.imp_pres, 0), compT = B.reduce((a, b) => a + b.imp_comp, 0);
  const exc = B.filter(b => b.exc && (b.comp > 0));
  const reqAut = d.requisiciones.filter(r => r.estado === 'por_autorizar');
  const ocAut = d.ordenes_compra.filter(o => o.estado === 'por_autorizar' && can.autorizarOC(o));
  const mias = d.requisiciones.filter(r => r.solicitante_id === S.me.id);
  let h = `<div class="hello"><div class="sm">Hola, ${esc(S.me.nombre)} · ${esc(ROLES[rol()].n)}</div><h2>${esc(S.obra.nombre)}</h2>${S.obra.contrato ? `<div class="row" style="margin-top:6px"><span class="tag br">Contrato ${esc(S.obra.contrato)}</span>${S.obra.proyecto ? `<span class="tag">${esc(S.obra.proyecto)}</span>` : ''}${S.obra.monto_contrato ? `<span class="tag">Monto ${fMon(S.obra.monto_contrato)}</span>` : ''}</div>` : ''}</div>`;
  const soloRH = !perm('crear_requisa') && !can.almacen() && !can.verOC() && !can.money() && !perm('ver_todas_requisas');
  if (soloRH) { /* sin tarjetas de materiales */ }
  else if (can.money()) {
    h += `<div class="grid g4 kp" style="margin-bottom:16px">
      <div class="kpi hero"><span class="kic">${ic('layers', 18)}</span><div class="l">Presupuesto de materiales</div><div class="v">${fMon(presT)}</div><div class="s">${d.presupuesto.length} renglones · ${Object.keys(S.B).filter(k => S.B[k].pres > 0).length} insumos</div></div>
      <div class="kpi"><span class="kic">${ic('cart', 18)}</span><div class="l">Comprado (OC autorizadas)</div><div class="v">${fMon(compT)}</div><div class="s">${fPct(compT, presT)} del presupuesto</div></div>
      <div class="kpi ${exc.length ? 'bad' : ''}"><span class="kic">${ic('alert', 18)}</span><div class="l">Insumos excedidos</div><div class="v">${exc.length}</div><div class="s">comprado más que la explosión</div></div>
      <div class="kpi ${reqAut.length + ocAut.length ? 'warn' : ''}"><span class="kic">${ic('check', 18)}</span><div class="l">Por autorizar</div><div class="v">${(can.autorizarReq() ? reqAut.length : 0) + ocAut.length}</div><div class="s">${can.autorizarReq() ? `${reqAut.length} requisas · ` : ''}${ocAut.length} OC</div></div></div>`;
  } else {
    const cuenta = e => mias.filter(r => r.estado === e).length;
    h += `<div class="grid g4 kp" style="margin-bottom:16px">${can.crearReq() ? `
      <div class="kpi"><div class="l">Mis requisas</div><div class="v">${mias.length}</div></div>
      <div class="kpi ${cuenta('por_autorizar') ? 'warn' : ''}"><div class="l">Esperando autorización</div><div class="v">${cuenta('por_autorizar')}</div></div>
      <div class="kpi"><div class="l">En compra</div><div class="v">${cuenta('en_oc')}</div></div>
      <div class="kpi"><div class="l">Surtidas</div><div class="v">${cuenta('surtida')}</div></div>` : `
      <div class="kpi"><div class="l">OC por recibir</div><div class="v">${d.ordenes_compra.filter(o => ['autorizada', 'recibida_parcial'].includes(o.estado)).length}</div></div>
      <div class="kpi"><div class="l">Requisas por surtir</div><div class="v">${d.requisiciones.filter(r => ['pendiente', 'aprobada', 'en_oc'].includes(r.estado)).length}</div></div>
      <div class="kpi"><div class="l">Insumos con existencia</div><div class="v">${B.filter(b => b.exist > 0).length}</div></div>
      <div class="kpi"><div class="l">Movimientos</div><div class="v">${d.movimientos.length}</div></div>`}</div>`;
  }
  if (perm('ver_personal')) {
    const T = trabObra().filter(t => t.estatus !== 'baja'); const hoy = hoyISO();
    const dentro = T.filter(t => { const a = asisDe(t.id, hoy) || (t.horario === 'nocturno' ? asisDe(t.id, sumDias(hoy, -1)) : null); return a && a.entrada && !a.salida; }).length;
    const heP = (S.d.horas_extras || []).filter(x => x.estado === 'capturada').length;
    if (T.length) h += `<div class="card"><h2>${ic('clock')} Personal hoy<span class="sp"></span><a class="btn sm" href="#asistencia/hoy">Ver asistencia</a></h2><div class="grid g4 kp"><div class="kpi"><div class="l">Trabajadores del contrato</div><div class="v">${T.length}</div></div><div class="kpi"><div class="l">En obra ahora</div><div class="v" style="color:var(--ok)">${dentro}</div></div><div class="kpi"><div class="l">Sin marcar hoy</div><div class="v">${T.filter(t => !asisDe(t.id, hoy)).length}</div></div><div class="kpi ${heP ? 'warn' : ''}"><div class="l">Horas extras por autorizar</div><div class="v">${heP}</div></div></div></div>`;
  }
  const AV = avisos();
  if (AV.length) h += `<div class="card"><h2>${ic('bell')} Avisos <span class="tag">${AV.length}</span></h2><div class="list av-l">${AV.slice(0, 6).map(a => `<a class="it" href="#${a.h}"><span class="ib ${a.n}">${ic(a.ic)}</span><div class="grow sm">${esc(a.t)}</div>›</a>`).join('')}</div>${AV.length > 6 ? '<div class="row" style="padding:8px 14px"><span class="sp"></span><button class="btn sm" onclick="abrirAvisos()">Ver todos</button></div>' : ''}</div>`;
  const acciones = [];
  if (can.crearReq()) acciones.push(`<a class="btn p" href="#requisas/nueva">${ic('plus', 18)} Nueva requisa</a>`);
  if (can.almacen()) acciones.push(`<a class="btn" href="#almacen/recibir">Recibir material</a>`, `<a class="btn" href="#almacen/entregar">Entregar material</a>`);
  if (perm('checar_asistencia')) acciones.push(`<a class="btn ${soloRH ? 'p' : ''}" href="#asistencia/escaner">${ic('clock', 18)} Abrir escáner de asistencia</a>`);
  if (perm('capturar_he')) acciones.push(`<a class="btn" href="#horas/capturar">${ic('plusclock', 18)} Capturar horas extras</a>`);
  if (can.importar() && !d.presupuesto.length) acciones.push(`<a class="btn p" href="#proyectos/${S.obra.id}">Cargar presupuesto (Proyectos)</a>`);
  if (acciones.length) h += `<div class="row" style="margin-bottom:16px">${acciones.join('')}</div>`;

  if ((can.autorizarReq() && reqAut.length) || ocAut.length) {
    h += `<div class="card"><h2>${ic('check')} Pendientes de tu autorización</h2><div class="list">`;
    if (can.autorizarReq()) reqAut.forEach(r => { h += `<div class="it" onclick="location.hash='requisas/${r.id}'"><div class="grow"><div class="t1">Requisa ${esc(r.folio)} · ${esc(r.solicitante || '')}</div><div class="xs">${fFecha(r.fecha)} · ${esc(r.frente || '')} · se pasa de la explosión de insumos</div></div>${tag(EST_REQ, r.estado)}</div>`; });
    ocAut.forEach(o => { const tot = ocTotal(o.id); h += `<div class="it" onclick="location.hash='oc/${o.id}'"><div class="grow"><div class="t1">OC ${esc(o.folio)} · ${esc(o.proveedor || '')}</div><div class="xs">${fFecha(o.fecha)} · ${fMon(tot)} ${o.excede ? '· <b style="color:var(--bad)">SE PASA DEL PRESUPUESTO · solo director</b>' : ''}</div></div>${tag(EST_OC, o.estado)}</div>`; });
    h += `</div></div>`;
  }
  if (can.money() && exc.length) {
    h += `<div class="card"><h2 style="color:var(--bad)">${ic('alert')} Alarmas: comprado más que la explosión<span class="sp"></span><a class="btn sm" href="#balance/excedidos">Ver balance</a></h2><div class="tw"><table class="t"><tr><th>Insumo</th><th class="n">Explosión</th><th class="n">Comprado</th><th class="n">Diferencia</th><th class="n">Importe excedido</th></tr>
      ${exc.slice(0, 10).map(b => { const i = insumo(b.insumo_id) || {}; return `<tr class="xbad"><td>${esc(i.descripcion)}<div class="xs mono">${esc(i.clave)}</div></td><td class="n">${fCant(b.pres)} ${esc(i.unidad)}</td><td class="n">${fCant(b.comp)}</td><td class="n" style="color:var(--bad)">${b.comp - b.pres > EPS ? '+' + fCant(b.comp - b.pres) : '—'}</td><td class="n" style="color:var(--bad)">${b.imp_comp - b.imp_pres > 0.01 ? fMon(b.imp_comp - b.imp_pres) : '—'}</td></tr>`; }).join('')}</table></div></div>`;
  }
  if (!can.verTodasReq() && mias.length) {
    h += `<div class="card"><h2>Mis últimas requisas<span class="sp"></span><a class="btn sm" href="#requisas">Ver todas</a></h2><div class="list">${mias.slice(-5).reverse().map(itemReq).join('')}</div></div>`;
  }
  {
    const eq = S.d.perfiles.filter(p => p.activo !== false && (['director', 'gerente'].includes(p.rol) || (p.obras || []).includes(S.obra.id)));
    h += `<div class="card"><h2>${ic('users')} Equipo de esta obra <span class="tag">${eq.length}</span><span class="sp"></span>${can.admin() ? '<a class="btn sm p" href="#usuarios">Usuarios y permisos</a>' : '<span class="xs">Solo el director da de alta usuarios y permisos</span>'}</h2>
      <div class="team">${eq.map(p => `<div class="tm" ${can.admin() ? `onclick="location.hash='usuarios'"` : ''}><div class="av">${esc((p.nombre || '?').split(' ').map(x => x[0]).slice(0, 2).join(''))}</div><div><b>${esc(p.nombre)}</b><small>${esc(ROLES[p.rol] ? ROLES[p.rol].n : p.rol)} · ${esc(p.usuario || '')}</small></div></div>`).join('')}</div></div>`;
  }
  if ((can.admin() || can.algunaAutOC()) && d.bitacora.length) {
    h += `<div class="card"><h2>Actividad reciente</h2><div class="list">${d.bitacora.slice(-8).reverse().map(b => `<div class="it" style="cursor:default"><div class="grow"><div class="sm">${esc(b.detalle || b.accion)}</div><div class="xs">${fFechaHora(b.fecha)} · ${esc(perfilNombre(b.usuario))}</div></div></div>`).join('')}</div></div>`;
  }
  V.innerHTML = h;
};

// ===== EXPLOSIÓN DE INSUMOS / PRESUPUESTO =====
VIEWS.explosion = (V, sub) => {
  if (sub === 'importar') { location.replace('#proyectos/' + S.obra.id); return; }
  if (esPC()) return tablaExplosion(V);
  const money = can.money();
  const caps = [...new Set(S.d.presupuesto.map(p => p.capitulo || 'SIN CAPÍTULO'))];
  V.innerHTML = `<div class="row" style="margin-bottom:12px">
      <input class="i" id="exQ" placeholder="Buscar insumo o clave…" style="max-width:340px">
      <select class="i" id="exC" style="max-width:320px"><option value="">Todos los capítulos</option>${caps.map(c => `<option>${esc(c)}</option>`).join('')}</select>
      <label class="sm row" style="gap:4px"><input type="checkbox" id="exAg"> Agrupar por insumo</label>
      <span class="sp"></span>${can.importar() ? `<a class="btn" href="#proyectos/${S.obra.id}">Cargar presupuesto</a>` : ''}<button class="btn" id="exX">Descargar Excel</button></div>
    <div id="exRes"></div>`;
  const pintar = () => {
    const q = $('#exQ').value.trim().toUpperCase(), cap = $('#exC').value, ag = $('#exAg').checked;
    let rows = S.d.presupuesto.filter(p => !cap || (p.capitulo || 'SIN CAPÍTULO') === cap).map(p => ({ p, i: insumo(p.insumo_id) || {} }))
      .filter(x => !q || (x.i.clave + ' ' + x.i.descripcion + ' ' + (x.i.descripcion_larga || '')).toUpperCase().includes(q));
    if (!rows.length) { $('#exRes').innerHTML = `<div class="card empty">${S.d.presupuesto.length ? 'Sin resultados.' : 'Esta obra todavía no tiene presupuesto cargado.' + (can.importar() ? ` <a href="#proyectos/${S.obra.id}">Cárgalo en Proyectos</a>.` : '')}</div>`; return; }
    const tot = rows.reduce((a, x) => a + num(x.p.cantidad) * num(x.p.costo_unitario), 0);
    let h = `<div class="sm" style="margin-bottom:8px">${rows.length} renglones${money ? ' · total ' + fMon(tot) : ''}</div><div class="tw"><table class="t"><tr><th class="hm">Clave</th><th>Insumo</th><th>Unidad</th><th class="n">Explosión</th>${money ? '<th class="n">P.U.</th><th class="n">Importe</th>' : ''}<th class="n">Pedido</th><th class="n">Comprado</th><th>Avance compra</th></tr>`;
    if (ag) {
      const m = {}; rows.forEach(x => { const k = x.p.insumo_id; (m[k] || (m[k] = { i: x.i, c: 0, imp: 0 })); m[k].c += num(x.p.cantidad); m[k].imp += num(x.p.cantidad) * num(x.p.costo_unitario); });
      Object.values(m).sort((a, b) => b.imp - a.imp).forEach(x => { const b = bal(x.i.id); h += filaEx(x.i, x.c, x.c ? x.imp / x.c : 0, x.imp, b, money); });
    } else {
      let last = null;
      rows.forEach(x => { const c = x.p.capitulo || 'SIN CAPÍTULO'; if (c !== last) { h += `<tr class="cap"><td colspan="${money ? 9 : 7}" class="capc">${esc(c)}</td></tr>`; last = c; } h += filaEx(x.i, num(x.p.cantidad), num(x.p.costo_unitario), num(x.p.cantidad) * num(x.p.costo_unitario), bal(x.i.id), money); });
    }
    $('#exRes').innerHTML = h + '</table></div>';
    $$('#exRes tr.click').forEach(tr => tr.onclick = () => verInsumo(tr.dataset.id));
  };
  $('#exQ').oninput = pintar; $('#exC').onchange = pintar; $('#exAg').onchange = pintar; pintar();
  $('#exX').onclick = () => {
    const hd = ['Capítulo', 'Clave', 'Descripción genérica', 'Unidad', 'Cantidad explosión'].concat(money ? ['Costo unitario', 'Importe'] : []).concat(['Pedido (requisas)', 'Comprado (OC autorizadas)', 'Recibido', 'Existencia']);
    const rows = S.d.presupuesto.map(p => { const i = insumo(p.insumo_id) || {}, b = bal(p.insumo_id); return [p.capitulo, i.clave, i.descripcion, i.unidad, num(p.cantidad)].concat(money ? [num(p.costo_unitario), r4(num(p.cantidad) * num(p.costo_unitario))] : []).concat([b.req, b.comp, b.ent, b.exist]); });
    exportar(`Explosion de insumos ${S.obra.clave}`, [{ name: 'Explosión', rows: [hd, ...rows], widths: [40, 18, 60, 8, 12].concat(money ? [14, 16] : []).concat([12, 14, 12, 12]), money: money ? [5, 6] : [], wrap: [0, 2] }]);
  };
};
function filaEx(i, c, pu, imp, b, money) {
  return `<tr class="click ${b.exc ? 'xbad' : ''}" data-id="${i.id}"><td class="mono hm">${esc(i.clave)}</td><td class="d">${esc(i.descripcion)}<div class="xs mono sm-only">${esc(i.clave)}</div></td><td>${esc(i.unidad)}</td><td class="n">${fCant(c)}</td>${money ? `<td class="n">${fMon(pu)}</td><td class="n">${fMon(imp)}</td>` : ''}<td class="n">${fCant(b.req)}</td><td class="n">${fCant(b.comp)}</td><td>${barra(b.comp, b.pres)}</td></tr>`;
}
function verInsumo(id) {
  const i = insumo(id), b = bal(id), money = can.money();
  const ocs = S.d.oc_items.filter(x => x.insumo_id === id).map(x => ({ x, o: byId('ordenes_compra', x.oc_id) })).filter(y => y.o);
  modal(`<h3 style="margin:0 0 4px">${esc(i.descripcion)}</h3><div class="xs mono" style="margin-bottom:10px">${esc(i.clave)} · ${esc(i.unidad)} · ${esc(i.familia || '')}</div>
    ${i.descripcion_larga ? `<details style="margin-bottom:10px"><summary class="sm">Descripción completa del presupuesto</summary><div class="sm" style="margin-top:6px">${esc(i.descripcion_larga)}</div></details>` : ''}
    <div class="grid g3">${[['Explosión', b.pres], ['Pedido', b.req], ['Comprado', b.comp], ['Recibido', b.ent], ['Entregado', b.sal], ['Existencia', b.exist]].map(([l, v]) => `<div class="kpi"><div class="l">${l}</div><div class="v" style="font-size:18px">${fCant(v)}</div></div>`).join('')}</div>
    ${money ? `<div class="sm" style="margin-top:10px">Importe presupuesto ${fMon(b.imp_pres)} · comprado ${fMon(b.imp_comp)} ${b.exc ? '<span class="tag bad">EXCEDIDO</span>' : ''}</div>` : ''}
    ${money && ocs.length ? `<div class="sec-t">Historial de precios</div><div class="tw"><table class="t"><tr><th>OC</th><th>Proveedor</th><th class="n">Cant.</th><th class="n">P.U.</th><th>Estado</th></tr>${ocs.map(y => `<tr><td>${esc(y.o.folio)}</td><td>${esc(y.o.proveedor || '')}</td><td class="n">${fCant(y.x.cantidad)}</td><td class="n">${fMon(y.x.precio_unitario)}</td><td>${tag(EST_OC, y.o.estado)}</td></tr>`).join('')}</table></div>` : ''}
    <div class="row" style="margin-top:14px"><span class="sp"></span><button class="btn" id="viX">Cerrar</button></div>`, (box, close) => $('#viX', box).onclick = close);
}

// ----- Importar presupuesto desde Excel -----
// Formato de presupuesto del cliente (Palace): encabezados PEP | PARTIDA | U. M. | CANT. | P.U. | IMPORTE.
// Secciones con PEP entero (1 SUMINISTRO…, 2 MANO DE OBRA…): solo se carga lo que es SUMINISTRO (material).
// PEP decimal (1.1 IHS) = especialidad; renglón con clave y sin unidad (H227 CASINO N2) = área; texto sin clave ni unidad = sistema.
function analizarPresupuestoPEP(sh, hr, c) {
  const out = [], descs = {}; let sec = '', esp = '', area = '', sub = '', sinClave = 0, secciones = new Set();
  const limpia = d => String(d ?? '').replace(/\s+/g, ' ').trim();
  const base = d => limpia(d).split(/\s+incluye\s*:?/i)[0].trim();
  const llave = d => base(d).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9/]+/g, ' ').trim();
  const COL = ['AZUL', 'ROJO', 'BLANCO', 'NEGRO', 'VERDE', 'AMARILLO', 'NARANJA', 'GRIS', 'CALIENTE', 'FRIA'];
  const colores = k => COL.filter(x => k.includes(x)).join();
  const parecido = (a, b) => { const A = new Set(a.split(' ')), B = new Set(b.split(' ')); let n = 0; A.forEach(w => { if (B.has(w)) n++; }); return A.size + B.size ? 2 * n / (A.size + B.size) : 1; };
  for (let r = hr + 1; r < sh.rows.length; r++) {
    const x = sh.rows[r] || []; const pep = x[c.cod], par = limpia(x[c.des]), um = String(x[c.uni] ?? '').trim().toUpperCase(), cant = x[c.can];
    const pepS = String(pep ?? '').trim();
    if (!pepS && !par) continue;
    if (/^\d+$/.test(pepS) && !um) { sec = par.toUpperCase(); secciones.add(par); esp = area = sub = ''; continue; }
    const grp = /SUMINISTRO/.test(sec) ? 'MATERIALES' : /MANO DE OBRA/.test(sec) ? 'MANO DE OBRA' : null;
    if (!grp) continue;
    if (/^\d+\.\d+$/.test(pepS) && !um) { esp = par.toUpperCase(); area = sub = ''; continue; }
    if (!um) { if (pepS) { area = par.toUpperCase(); sub = ''; } else if (par) sub = par.toUpperCase(); continue; }
    const cn = typeof cant === 'number' ? cant : parseFloat(String(cant ?? '').replace(/[$,\s]/g, '')); if (!isFinite(cn)) continue;   // encabezados repetidos, renglones sin cantidad
    let clave = pepS || ('SIN-CLAVE-' + String(++sinClave).padStart(2, '0'));
    const k = llave(par), lista = descs[clave] || (descs[clave] = []);
    let idx = lista.findIndex(v => colores(v) === colores(k) && parecido(v, k) >= 0.75);
    if (idx < 0) { lista.push(k); idx = lista.length - 1; }
    if (idx > 0) clave += '-' + (idx + 1);                                 // misma clave pero otro material (ej. PEX azul / rojo / blanco)
    const pre = c.pre >= 0 ? num(x[c.pre]) : 0;
    const cap = [esp, area, sub].filter(Boolean).join(' › ');
    if (grp === 'MATERIALES') out.push({ clave, larga: base(par), descripcion: generica(base(par)) || base(par).slice(0, 140), unidad: um, cantidad: r4(cn), costo_unitario: r4(pre), capitulo: cap, familia: esp || cap, grupo: grp });
    else out.push({ clave: 'MO-' + clave, larga: base(par), descripcion: base(par).slice(0, 140), unidad: um, cantidad: r4(cn), costo_unitario: r4(pre), capitulo: ['MANO DE OBRA', cap].filter(Boolean).join(' › '), familia: 'MANO DE OBRA', grupo: grp });
  }
  const G = {}; out.forEach(r => G[r.grupo] = (G[r.grupo] || 0) + 1);
  return { hoja: sh.name, filaEncabezado: hr + 1, caps: 0, rows: out, grupos: G, nota: 'Formato PEP / PARTIDA: SUMINISTRO = materiales; MANO DE OBRA = su propio grupo (claves con MO- para no revolverse con el material). Los conceptos "INC" van con precio 0' + (sinClave ? '; ' + sinClave + ' renglones sin clave quedaron como SIN-CLAVE-01…' : '') + '.' };
}
// Grupos de la explosión de insumos de Opus
const GRUPOS_NO_MAT = ['MANO DE OBRA', 'HERRAMIENTA', 'EQUIPO', 'AUXILIARES', 'SUBCONTRATOS'];
function grupoOpus(t) {
  t = String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
  if (/^MATERIALES?$|^MATERIALES\b/.test(t)) return 'MATERIALES';
  if (/^MANO DE OBRA/.test(t)) return 'MANO DE OBRA';
  if (/^HERRAMIENTA/.test(t)) return 'HERRAMIENTA';
  if (/^(EQUIPO|MAQUINARIA)/.test(t)) return 'EQUIPO';
  if (/^(AUXILIAR|BASICO)/.test(t)) return 'AUXILIARES';
  if (/^SUBCONTRAT/.test(t)) return 'SUBCONTRATOS';
  return null;
}
const esMO = p => (p.partida || '') === 'MANO DE OBRA';
const esNoMat = p => GRUPOS_NO_MAT.includes(p.partida || '');
function analizarPresupuesto(sheets) {
  const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const pick = (row, keys) => row.findIndex(c => keys.some(k => norm(c).startsWith(k)));
  for (const sh of sheets) {
    for (let hr = 0; hr < Math.min(60, sh.rows.length); hr++) {
      const row = sh.rows[hr] || [];
      const pPep = row.findIndex(c => norm(c) === 'pep'), pPar = row.findIndex(c => norm(c) === 'partida');
      if (pPep >= 0 && pPar >= 0) {
        const c = { cod: pPep, des: pPar, uni: pick(row, ['unid', 'um', 'udm']), can: pick(row, ['cant']), pre: row.findIndex(c => ['pu', 'precio', 'preciounitario', 'costounitario'].includes(norm(c))) };
        if (c.uni >= 0 && c.can >= 0) { const A = analizarPresupuestoPEP(sh, hr, c); if (A.rows.length) return A; }
      }
      const cCod = pick(row, ['codigo', 'clave', 'idmat', 'id', 'cod']);
      const cDes = pick(row, ['descripcion', 'concepto', 'insumo', 'material']);
      const cUni = pick(row, ['unid', 'um', 'udm']);
      const cCan = pick(row, ['cant']);
      const cPre = pick(row, ['precio', 'costo', 'pu', 'punit', 'costounitario', 'valorunitario']);
      const cCap = pick(row, ['capitulo', 'frente', 'familia', 'especialidad']);
      if (cCod < 0 || cDes < 0 || cUni < 0 || cCan < 0) continue;
      const out = [], stack = []; let caps = 0, grupo = 'MATERIALES', vioGrupo = false;
      const hCod = norm(row[cCod]), hDes = norm(row[cDes]);
      for (let r = hr + 1; r < sh.rows.length; r++) {
        const x = sh.rows[r] || []; const code = String(x[cCod] ?? '').trim(); const desc = String(x[cDes] ?? '').replace(/\s+/g, ' ').trim();
        if (!code && !desc) continue;
        if (norm(code) === hCod && norm(desc) === hDes) continue;            // encabezado repetido en cada página (Opus)
        const uni = String(x[cUni] ?? '').trim().toUpperCase(); const cant = x[cCan]; const pre = cPre >= 0 ? x[cPre] : 0;
        const esCap = /^CAP/i.test(code) || (!uni && (cant === null || cant === undefined || cant === ''));
        if (esCap) {
          const nomCap = (desc || code).toUpperCase();
          if (/^(TOTAL|SUB-?TOTAL|IMPORTE|SUMA)/.test(nomCap)) continue;                 // renglones de totales de Opus
          const g = grupoOpus(nomCap); if (g) { grupo = g; vioGrupo = true; stack.length = 0; continue; }   // Materiales / Mano de obra / Herramienta / Equipo (Opus)
          const suf = code.replace(/^CAP[_\-\s]*/i, '');
          const lvl = /^[A-Z]$/i.test(suf) ? 0 : (suf ? suf.split('.').length : stack.length);
          while (stack.length && stack[stack.length - 1].lvl >= lvl) stack.pop();
          stack.push({ lvl, nombre: desc || code, mult: typeof cant === 'number' && cant > 0 ? cant : 1 }); caps++;
          continue;
        }
        const cantN = typeof cant === 'number' ? cant : parseFloat(String(cant ?? '').replace(/[$,\s]/g, ''));
        if (!code || !isFinite(cantN)) continue;
        if (cCap >= 0 && String(x[cCap] ?? '').trim()) { stack.length = 0; stack.push({ lvl: 0, nombre: String(x[cCap]).trim().toUpperCase(), mult: 1 }); }
        const mult = stack.reduce((a, s) => a * s.mult, 1);
        const capT = stack.filter(s => s.lvl > 0 || stack.length === 1).map(s => s.nombre).join(' › ');
        out.push({ clave: code, larga: desc, descripcion: grupo === 'MATERIALES' ? (generica(desc) || desc.slice(0, 140)) : desc.slice(0, 140), unidad: uni, cantidad: r4(num(cant) * mult), costo_unitario: r4(num(pre)), grupo,
          capitulo: grupo === 'MATERIALES' ? (capT || (vioGrupo ? 'MATERIALES' : '')) : [grupo, capT].filter(Boolean).join(' › '), familia: grupo === 'MATERIALES' ? (stack.length ? stack[0].nombre : '') : grupo });
      }
      if (out.length) { const G = {}; out.forEach(r => G[r.grupo] = (G[r.grupo] || 0) + 1); return { hoja: sh.name, filaEncabezado: hr + 1, caps, rows: out, grupos: G, nota: '' }; }
    }
  }
  throw new Error('No encontré las columnas. El Excel debe tener encabezados como: Código / Descripción / Unidad / Cantidad / Precio (o Costo).');
}
function descargarFormato() {
  const H = ['Capítulo', 'Código', 'Descripción', 'Unidad', 'Cantidad', 'Precio unitario'];
  const R = [H,
    ['INSTALACIÓN ELÉCTRICA', 'TUBO-PVC-16', 'TUBO CONDUIT PVC LIGERO 16 MM (1/2")', 'M', 250, 32.5],
    ['INSTALACIÓN ELÉCTRICA', 'CABLE-THW-12', 'CABLE THW CALIBRE 12 AWG', 'M', 900, 23.16],
    ['INSTALACIÓN ELÉCTRICA', 'CAJA-CHAL-4X4', 'CAJA CHALUPA GALVANIZADA 4X4', 'PZA', 120, 18.9],
    ['INSTALACIÓN HIDRÁULICA', 'TUB-CPVC-3/4', 'TUBO CPVC 3/4" CED 80', 'M', 180, 75],
    ['INSTALACIÓN HIDRÁULICA', 'CODO-CPVC-3/4', 'CODO CPVC 90° 3/4"', 'PZA', 140, 12.4],
    ['INSTALACIÓN SANITARIA', 'TUB-PVC-4', 'TUBO PVC SANITARIO 4"', 'M', 96, 118],
    ['HVAC', 'TUB-COBRE-3/8', 'TUBO DE COBRE FLEXIBLE 3/8"', 'M', 60, 145]];
  const I = [['Cómo llenar el formato'], ['1. Usa la hoja PRESUPUESTO. No cambies el nombre ni el orden de las columnas.'], ['2. Capítulo: agrupa los materiales (por ejemplo INSTALACIÓN ELÉCTRICA). Opcional.'], ['3. Código: clave única del insumo. El mismo código siempre es el mismo material en todas las obras.'], ['4. Descripción: escribe el material genérico, SIN MARCA (la marca la define el técnico o compras).'], ['5. Unidad: PZA, M, KG, LT, JGO, ROLLO, etc.'], ['6. Cantidad: total de la explosión de insumos para la obra (número, sin texto).'], ['7. Precio unitario: costo presupuestado por unidad (número, sin signo $).'], ['8. Un renglón por insumo. Si el mismo insumo va en varios capítulos, pon un renglón en cada capítulo.'], ['9. También se acepta el Excel exportado de Opus con columnas Código / Descripción / Unidad / Cantidad / Precio.']];
  exportar('Formato presupuesto I2M', [{ name: 'PRESUPUESTO', rows: R, widths: [28, 18, 55, 10, 12, 16], money: [5], wrap: [2] }, { name: 'INSTRUCCIONES', rows: I, widths: [110] }]);
}
// ===== OPUS NATIVO: lee la carpeta de la obra (tablas .DBF / .FPT de Opus) sin exportar a Excel =====
const OPUS_TIPOS = { 1: 'MATERIALES', 2: 'MANO DE OBRA', 4: 'HERRAMIENTA', 8: 'EQUIPO', 16: 'AUXILIARES' };
function leerDBF(u8, memo) {
  const td = new TextDecoder('windows-1252'), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const n = dv.getUint32(4, true), hl = dv.getUint16(8, true), rl = dv.getUint16(10, true);
  const F = []; let o = 1;
  for (let p = 32; p + 32 <= hl && u8[p] !== 0x0D; p += 32) {
    F.push({ name: td.decode(u8.subarray(p, p + 11)).replace(/\0[\s\S]*$/, '').trim(), t: String.fromCharCode(u8[p + 11]), o, len: u8[p + 16] }); o += u8[p + 16];
  }
  const bs = memo && memo.length > 8 ? ((memo[6] << 8) | memo[7]) || 64 : 0;
  const rdMemo = blk => {
    if (!bs || !blk) return ''; const q = blk * bs; if (q + 8 > memo.length) return '';
    const L = ((memo[q + 4] << 24) | (memo[q + 5] << 16) | (memo[q + 6] << 8) | memo[q + 7]) >>> 0;
    return td.decode(memo.subarray(q + 8, Math.min(memo.length, q + 8 + L))).replace(/\0+$/, '');
  };
  const rows = [];
  for (let i = 0; i < n; i++) {
    const b = hl + i * rl; if (b + rl > u8.length) break; if (u8[b] === 0x2A) continue;   // '*' = renglón borrado en Opus
    const r = {};
    for (const f of F) {
      const s = u8.subarray(b + f.o, b + f.o + f.len), sv = () => new DataView(s.buffer, s.byteOffset, s.byteLength);
      if (f.t === 'C') r[f.name] = td.decode(s).trim();
      else if (f.t === 'N' || f.t === 'F') { const x = parseFloat(td.decode(s)); r[f.name] = isFinite(x) ? x : 0; }
      else if (f.t === 'L') r[f.name] = /[TtYy]/.test(String.fromCharCode(s[0]));
      else if (f.t === 'D') { const x = td.decode(s).trim(); r[f.name] = x.length === 8 ? `${x.slice(6, 8)}/${x.slice(4, 6)}/${x.slice(0, 4)}` : ''; }
      else if (f.t === 'M') r[f.name] = rdMemo(f.len === 4 ? sv().getUint32(0, true) : parseInt(td.decode(s)) || 0);
      else if (f.t === 'I') r[f.name] = sv().getInt32(0, true);
      else if (f.t === 'B') r[f.name] = sv().getFloat64(0, true);
      else if (f.t === 'Y') r[f.name] = Number(sv().getBigInt64(0, true)) / 10000;
    }
    rows.push(r);
  }
  return rows;
}
const esArchivoOpus = files => [...files].some(f => /\.(dbf|fpt|cdx|zip|rar)$/i.test(f.webkitRelativePath || f.name));
async function leerOpus(files) {
  const M = {};
  for (const f of files) {
    const nm = (f.webkitRelativePath || f.name).replace(/\\/g, '/');
    if (/\.rar$/i.test(nm)) throw new Error('El navegador no puede abrir archivos .rar. Descomprímelo en tu computadora (clic derecho › Extraer aquí) y usa el botón "Elegir carpeta de Opus", o vuelve a comprimir la carpeta como .zip.');
    if (/\.zip$/i.test(nm)) { const z = await XLSXLite.unzip(await f.arrayBuffer()); z.names.forEach(n => { M[n.replace(/\\/g, '/').toUpperCase()] = () => z.bytes(n); }); }
    else if (/\.(dbf|fpt)$/i.test(nm)) M[nm.toUpperCase()] = async () => new Uint8Array(await f.arrayBuffer());
  }
  const pref = Object.keys(M).filter(k => k.endsWith('1.DBF')).map(k => k.slice(0, -5)).filter(p => M[p + 'P.DBF'] && M[p + 'F.DBF']);
  if (!pref.length) throw new Error('No encontré una obra de Opus. Elige la carpeta completa de la obra (la que tiene archivos como NOMBRE1.DBF, NOMBREP.DBF, NOMBREF.DBF) o un .zip con esa carpeta.');
  const obras = [];
  for (const p of pref) {
    const T = async s => M[p + s + '.DBF'] ? leerDBF(await M[p + s + '.DBF'](), M[p + s + '.FPT'] ? await M[p + s + '.FPT']() : null) : [];
    const carpeta = p.split('/').slice(0, -1).join('/');
    const tipos = M[(carpeta ? carpeta + '/' : '') + 'TIPOSINS.DBF'] ? leerDBF(await M[(carpeta ? carpeta + '/' : '') + 'TIPOSINS.DBF']()) : [];
    obras.push(procesarOpus(p.split('/').pop(), await T('1'), await T('P'), await T('F'), await T('A'), (await T('C'))[0] || {}, tipos));
  }
  return obras;
}
function procesarOpus(nombre, tree, ins, mat, nod, dat, tipos) {
  const K = (t, n) => t + '|' + String(n ?? '').trim().toUpperCase();
  const limpia = d => String(d ?? '').replace(/\s+/g, ' ').trim();
  const TIP = { ...OPUS_TIPOS }; tipos.forEach(t => { const g = grupoOpus(t.STRTIPO); if (g) TIP[t.PREFIJO] = g; });
  const I = {}; ins.forEach(r => { I[K(r.PREFIJO, r.NOMBRE)] = r; });
  const MX = {}; mat.forEach(r => { (MX[K(r.PREF, r.NOMBRE)] ||= []).push(r); });
  const N = {}; tree.forEach(r => { if (r.PRE_TIP === 1) N[r.PRE_IDUNI] = r; });
  const D = {}; nod.forEach(r => { D[r.IDUNI] = limpia(r.DESC || r.DESCCORTA || r.NOMBRE).toUpperCase(); });
  const ruta = r => { const caps = []; let m = 1, p = r.PRE_IDPAD, g = 0; while (N[p] && g++ < 40) { m *= N[p].PRE_VOL || 1; if (D[p]) caps.unshift(D[p]); p = N[p].PRE_IDPAD; } return { m, caps }; };
  // --- catálogo de conceptos (presupuesto) ---
  const conceptos = [];
  tree.forEach(r => {
    if (r.PRE_TIP !== 0 || !r.PRE_COM) return;
    const c = I[K(32, r.PRE_COM)] || {}, { m, caps } = ruta(r), des = limpia(c.DESCRIPCIO || c.DESCCORTA || r.PRE_COM);
    conceptos.push({ clave: r.PRE_COM.trim(), descripcion: des.split(/\s+incluye\s*:/i)[0].trim() || des, unidad: String(c.UNIDAD || '').trim().toUpperCase().replace(/\.$/, ''),
      cantidad: r4((r.PRE_VOL || 0) * m), pu: r4(r.PRE_PRE || c.PRECIO || 0), partida: caps.slice(0, 2).join(' › '), subpartida: caps.slice(2).join(' › '), _cap1: caps[caps.length > 1 ? 1 : 0] || '' });
  });
  // --- explosión de insumos: cada concepto se abre por su matriz hasta llegar a los insumos básicos ---
  const ex = {}, capQ = {};
  const abrir = (k, q, cap, d) => {
    const comp = MX[k], it = I[k];
    if (!comp || !comp.length || (it && it.BASICO === 'S') || d > 15) { ex[k] = (ex[k] || 0) + q; (capQ[k] ||= {})[cap] = (capQ[k][cap] || 0) + q; return; }
    comp.forEach(x => abrir(K(x.PREFCOMP, x.COMPONENTE), q * (x.CANTIDAD || 0), cap, d + 1));
  };
  conceptos.forEach(c => abrir(K(32, c.clave), c.cantidad, c._cap1, 0));
  const rows = [];
  Object.entries(ex).forEach(([k, q]) => {
    const it = I[k]; if (!it || !(Math.abs(q) > 1e-9)) return;
    const grupo = TIP[it.PREFIJO] || 'OTROS'; if (grupo === 'CONCEPTOS') return;
    const des = limpia(it.DESCRIPCIO || it.DESCCORTA || it.NOMBRE);
    const capMat = Object.entries(capQ[k] || {}).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    rows.push({ clave: it.NOMBRE.trim(), larga: des, descripcion: grupo === 'MATERIALES' ? (generica(des) || des.slice(0, 140)) : des.slice(0, 140), unidad: String(it.UNIDAD || '').trim().toUpperCase(),
      cantidad: r4(q), costo_unitario: r4(it.PRECIO || 0), grupo, capitulo: grupo === 'MATERIALES' ? (capMat || 'MATERIALES') : grupo, familia: grupo === 'MATERIALES' ? limpia(it.ELE_GRUPO || capMat).toUpperCase() : grupo });
  });
  rows.sort((a, b) => (a.grupo === b.grupo ? 0 : a.grupo === 'MATERIALES' ? -1 : b.grupo === 'MATERIALES' ? 1 : a.grupo.localeCompare(b.grupo)) || a.capitulo.localeCompare(b.capitulo) || a.clave.localeCompare(b.clave));
  const G = {}; rows.forEach(r => { G[r.grupo] = (G[r.grupo] || 0) + 1; });
  const totCon = conceptos.reduce((a, c) => a + c.cantidad * c.pu, 0), totIns = rows.reduce((a, r) => a + r.cantidad * r.costo_unitario, 0);
  conceptos.forEach(c => delete c._cap1);
  return { nombre, obra: limpia(dat.OBRDES), cliente: limpia(dat.DEPREN1), contrato: limpia(dat.CONNUM), conceptos, totCon, totIns,
    explosion: { opus: true, hoja: nombre, filaEncabezado: '—', caps: 0, rows, grupos: G, nota: `Leído directo de la carpeta de Opus: ${conceptos.length} conceptos del presupuesto abiertos por sus matrices (análisis de precios) hasta los insumos básicos. Costo directo de la explosión ${fMon(totIns)}.` } };
}
// Si el archivo trae varias obras (por ejemplo una a costo directo y otra con porcentajes), deja escoger.
function elegirObraOpus(obras, cont, campo) {
  if (obras.length === 1) return Promise.resolve(obras[0]);
  return new Promise(res => {
    cont.innerHTML = `<div class="card" style="padding:12px"><b class="sm">Encontré ${obras.length} obras de Opus. ¿Cuál cargo?</b>${obras.map((o, i) => `<label class="sm row" style="gap:8px;margin-top:8px"><input type="radio" name="opO" value="${i}" ${i ? '' : 'checked'}> <span><b>${esc(o.nombre)}</b><br><span class="xs">${esc(o.obra)} · ${o.conceptos.length} conceptos · presupuesto ${fMon(o.totCon)}${campo === 'explosion' ? ` · costo directo insumos ${fMon(o.totIns)}` : ''}</span></span></label>`).join('')}
      <div class="xs" style="margin-top:8px">${campo === 'explosion' ? 'Las versiones pueden traer rendimientos o costos distintos: elige la que es la buena para controlar el material de obra.' : 'Para el catálogo del contrato normalmente va la que tiene los precios de venta al cliente (con indirectos y utilidad).'}</div>
      <button class="btn p" id="opOk" style="margin-top:10px">Continuar</button></div>`;
    $('#opOk').onclick = () => res(obras[+$('input[name=opO]:checked').value]);
  });
}
// Traduce los errores de la base de datos a algo que se entienda
function explicaErrorBD(er) {
  const m = String((er && er.message) || er || '');
  if (/contrato_conceptos|estimaciones|est_items|contrato_config/i.test(m) && /exist|schema cache|not find|no existe/i.test(m)) return 'Falta preparar la base de datos para el catálogo del contrato: en Supabase › SQL Editor corre el archivo "actualizacion_base_14-12-2026 (estimaciones).sql" y vuelve a intentar.';
  if (/folio/i.test(m) && /exist|schema cache|not find/i.test(m)) return 'Falta correr en Supabase el archivo "actualizacion_base_15-12-2026 (folios automaticos).sql".';
  if (/permiso|permission|row-level|policy|42501/i.test(m)) return 'Tu usuario no tiene permiso para cargar el presupuesto de esta obra. Revisa en Usuarios y permisos que tenga "Cargar presupuesto" y que esté asignado a la obra.';
  if (/duplicate|unique|23505/i.test(m)) return 'Hay claves repetidas que ya existen en el catálogo de insumos. Mándame este mensaje para revisarlo.';
  if (/Failed to fetch|NetworkError|network/i.test(m)) return 'Se cortó la conexión a internet mientras guardaba. Vuelve a intentar con buena señal.';
  if (/too large|413|payload/i.test(m)) return 'El presupuesto es muy grande para mandarlo de una vez. Mándame este mensaje para dividirlo.';
  return 'Mándame una captura de este mensaje para revisarlo.';
}
async function insertarPorPartes(tabla, filas, n = 300) { const out = []; for (let i = 0; i < filas.length; i += n) out.push(...(await DB.insert(tabla, filas.slice(i, i + n)) || [])); return out; }
// ===== Guardar presupuesto (se usa en Proyectos y en las cargas sueltas) =====
async function guardarExplosion(rows, rep, fuente) {
  const map = {}; S.d.insumos.forEach(i => map[i.clave] = i.id);
  const nuevos = []; const vistos = new Set();
  rows.forEach(r => { if (!map[r.clave] && !vistos.has(r.clave)) { vistos.add(r.clave); nuevos.push({ clave: r.clave, descripcion: r.descripcion, descripcion_larga: r.larga, unidad: r.unidad, familia: r.familia, activo: true }); } });
  if (nuevos.length) (await insertarPorPartes('insumos', nuevos)).forEach(i => map[i.clave] = i.id);
  if (rep) await DB.remove('presupuesto', 'obra_id', S.obra.id);
  if (rows.length) await insertarPorPartes('presupuesto', rows.map(r => ({ obra_id: S.obra.id, insumo_id: map[r.clave], capitulo: r.capitulo, partida: r.grupo && r.grupo !== 'MATERIALES' ? r.grupo : '', cantidad: r.cantidad, costo_unitario: r.costo_unitario })));
  await log('presupuesto', null, 'importar', `Explosión de insumos cargada desde "${fuente}": ${rows.length} renglones, ${nuevos.length} insumos nuevos`);
}
async function guardarConceptos(rows, modo, fuente) {
  const tipo = modo === 'rep' ? 'ORDINARIO' : modo;
  if (modo === 'rep') await DB.remove('contrato_conceptos', 'obra_id', S.obra.id);
  let ord = modo === 'rep' ? 0 : conceptosObra().reduce((m, x) => Math.max(m, num(x.orden)), 0);
  if (rows.length) await insertarPorPartes('contrato_conceptos', rows.map(r => ({ clave: r.clave, descripcion: r.descripcion, unidad: r.unidad, cantidad: r.cantidad, pu: r.pu, partida: r.partida, subpartida: r.subpartida, obra_id: S.obra.id, tipo, orden: ++ord })));
  await log('contrato_conceptos', null, 'importar', `Catálogo del contrato cargado desde "${fuente}": ${rows.length} conceptos (${tipo})`);
  if (tipo === 'ORDINARIO') {   // el monto del contrato se jala solo del presupuesto (conceptos ordinarios)
    const tNuevo = rows.reduce((a, r) => a + num(r.cantidad) * num(r.pu), 0);
    const tAntes = modo === 'rep' ? 0 : conceptosObra().filter(c => (c.tipo || 'ORDINARIO') === 'ORDINARIO').reduce((a, c) => a + num(c.cantidad) * num(c.pu), 0);
    const m = Math.round((tAntes + tNuevo) * 100) / 100;
    const o = await DB.update('obras', S.obra.id, { monto_contrato: m }); S.obra = o || { ...S.obra, monto_contrato: m };
  }
}

// ===== PROYECTOS: alta de la obra, sus datos, el encargado y EL presupuesto (uno solo para toda la página) =====
const obrasVisibles = () => S.d.obras.filter(o => veTodasObras() || (S.me.obras || []).includes(o.id));
async function abrirObra(o) { S.obra = o; try { localStorage.setItem('i2m_obra', o.id); } catch (e) { } await recargar(); }
VIEWS.proyectos = (V, sub) => {
  if (sub) {
    const o = byId('obras', sub);
    if (!o) { V.innerHTML = '<div class="alert bad">No encontré ese proyecto.</div>'; return; }
    if (!S.obra || S.obra.id !== o.id) { V.innerHTML = '<div class="sm">Abriendo proyecto…</div>'; abrirObra(o).then(() => ir('proyectos/' + o.id)); return; }
    return vistaProyecto(V, o);
  }
  const L = obrasVisibles();
  V.innerHTML = `<div class="row" style="margin-bottom:12px"><div class="sm">Aquí das de alta cada obra con sus datos y su encargado, y cargas <b>una sola vez</b> su presupuesto. Explosión de insumos, requisas, balance, estimaciones y costos trabajan con ese mismo presupuesto.</div><span class="sp"></span>${can.admin() ? `<button class="btn p" id="prN">${ic('plus', 18)} Nuevo proyecto</button>` : ''}</div>
    ${L.length ? `<div class="grid g3">${L.map(o => { const dir = byId('perfiles', o.director_id); const abierta = S.obra && S.obra.id === o.id;
      return `<div class="card obra click" data-p="${o.id}"><div class="ob-top"><span class="tag br">Contrato ${esc(o.contrato || o.clave)}</span>${o.proyecto ? `<span class="tag">${esc(o.proyecto)}</span>` : ''}${abierta ? '<span class="tag ok">Abierta</span>' : ''}</div>
        <h3>${esc(o.nombre)}</h3>
        ${o.cliente ? `<div class="ob-l">${ic('building', 16)} ${esc(o.cliente)}</div>` : ''}
        <div class="ob-l">${ic('users', 16)} Encargado: <b>${esc(dir ? dir.nombre : '—')}</b></div>
        ${o.monto_contrato != null && o.monto_contrato !== '' ? `<div class="ob-l">${ic('money', 16)} ${fMon(o.monto_contrato)}</div>` : ''}
        ${abierta ? `<div class="ob-l xs">${conceptosObra().length} conceptos · ${S.d.presupuesto.length} insumos en la explosión</div>` : ''}
        <div class="row" style="margin-top:10px"><span class="btn sm p">Abrir proyecto</span></div></div>`; }).join('')}</div>`
      : `<div class="card empty">Todavía no hay proyectos. ${can.admin() ? 'Crea el primero con <b>Nuevo proyecto</b>.' : ''}</div>`}`;
  if ($('#prN')) $('#prN').onclick = nuevaObra;
  $$('[data-p]', V).forEach(c => c.onclick = () => { location.hash = 'proyectos/' + c.dataset.p; });
};
function vistaProyecto(V, o) {
  const dir = byId('perfiles', o.director_id);
  const eq = S.d.perfiles.filter(p => p.activo !== false && !['director', 'gerente'].includes(p.rol) && (p.obras || []).includes(o.id));
  const C = conceptosObra(), P = S.d.presupuesto;
  const totC = C.reduce((a, c) => a + num(c.cantidad) * num(c.pu), 0);
  const nMO = P.filter(esNoMat).length, totP = P.reduce((a, p) => a + num(p.cantidad) * num(p.costo_unitario), 0);
  const dato = (t, v) => `<div><div class="xs">${t}</div><b class="sm">${v || '—'}</b></div>`;
  V.innerHTML = `<div class="row" style="margin-bottom:10px"><a class="btn sm" href="#proyectos">← Todos los proyectos</a></div>
    <div class="card"><h2>${ic('building')} ${esc(o.nombre)}<span class="sp"></span>${can.admin() ? `<button class="btn sm" id="pjE">${ic('edit', 16)} Editar datos y equipo</button>` : ''}</h2>
      <div class="grid g3" style="gap:12px">
        ${dato('No. de contrato', esc(o.contrato))}${dato('Proyecto / desarrollo', esc(o.proyecto))}${dato('Cliente', esc(o.cliente))}
        ${dato('Ubicación', esc(o.ubicacion))}${dato('Monto del contrato', o.monto_contrato != null && o.monto_contrato !== '' ? fMon(o.monto_contrato) : '')}${dato('Periodo', o.fecha_inicio || o.fecha_fin ? `${fFecha(o.fecha_inicio) || '¿?'} → ${fFecha(o.fecha_fin) || '¿?'}` : '')}
        ${dato('Encargado (director de la obra)', esc(dir ? dir.nombre : ''))}${dato('Moneda', esc(o.moneda || 'MXN'))}
        <div><div class="xs">Equipo</div>${eq.length ? eq.map(p => `<span class="tag" title="${esc(ROLES[p.rol] ? ROLES[p.rol].n : '')}">${esc(p.nombre.split(' ').slice(0, 2).join(' '))}</span>`).join(' ') : '<span class="xs">Sin equipo asignado</span>'}</div>
      </div></div>
    <div class="card"><h2>${ic('layers')} Presupuesto del proyecto</h2>
      <div class="grid g2" style="gap:12px;margin-bottom:12px">
        <div class="card" style="margin:0;padding:12px"><b class="sm">Catálogo del contrato</b><div class="xs">Lo usan Estimaciones y Costos (precio de venta)</div><div style="margin-top:6px">${C.length ? `<b>${C.length}</b> conceptos · <b>${fMon(totC)}</b>` : '<span class="xs">Sin cargar</span>'}</div></div>
        <div class="card" style="margin:0;padding:12px"><b class="sm">Explosión de insumos</b><div class="xs">La usan Requisas, Compras, Almacén, Balance y Costos (mano de obra)</div><div style="margin-top:6px">${P.length ? `<b>${P.length - nMO}</b> materiales${nMO ? ` · <b>${nMO}</b> de mano de obra / herramienta / equipo` : ''}${can.money() ? ` · <b>${fMon(totP)}</b>` : ''}` : '<span class="xs">Sin cargar</span>'}</div></div>
      </div>
      ${can.importar() ? `<div class="sm" style="margin-bottom:8px">${C.length || P.length ? 'Para cambiarlo, vuelve a cargar el presupuesto:' : 'Carga el presupuesto una sola vez:'} la <b>carpeta de la obra de Opus</b> (o un .zip con ella) o un <b>Excel</b> (presupuesto de Opus, explosión de insumos o formato del cliente PEP / PARTIDA). De ahí salen el catálogo de conceptos y la explosión de insumos.</div>
      <div class="row"><button class="btn p" id="pjFB" type="button">${ic('up', 18)} Subir archivo: .zip de Opus o Excel</button><input type="file" id="pjF" accept=".xlsx,.xlsm,.xls,.zip,.rar,.dbf,.fpt" multiple hidden><button class="btn" id="pjD" type="button">${ic('building', 18)} Elegir carpeta de Opus (ya descomprimida)</button><input type="file" id="pjDF" webkitdirectory multiple hidden><button class="btn" id="pjT" type="button">${ic('down', 18)} Formato de ejemplo</button></div>
      <div id="pjR" style="margin-top:12px"></div>` : '<div class="xs">Solo director o gerente cargan el presupuesto.</div>'}
    </div>`;
  if ($('#pjE')) $('#pjE').onclick = () => formObra(o);
  if (!can.importar()) return;
  $('#pjT').onclick = descargarFormato; $('#pjD').onclick = () => $('#pjDF').click(); $('#pjFB').onclick = () => $('#pjF').click();
  $('#pjF').onchange = $('#pjDF').onchange = e => leerPresupuestoProyecto([...e.target.files], o);
}
async function leerPresupuestoProyecto(files, o) {
  const R = $('#pjR'), f = files[0]; if (!f) return; R.innerHTML = '<div class="sm">Leyendo…</div>';
  try {
    let EX = null, CO = null, fuente = f.name;
    if (esArchivoOpus(files)) {
      const obras = await leerOpus(files); fuente = 'Opus: ' + ((f.webkitRelativePath || '').split('/')[0] || f.name);
      let oC = obras[0], oE = obras[0];
      if (obras.length > 1) {
        const porVenta = [...obras].sort((a, b) => b.totCon - a.totCon), cuadra = [...obras].sort((a, b) => Math.abs(a.totIns - a.totCon) / (a.totCon || 1) - Math.abs(b.totIns - b.totCon) / (b.totCon || 1));
        const opt = sel => obras.map((x, i) => `<option value="${i}" ${x === sel ? 'selected' : ''}>${esc(x.nombre)} · presupuesto ${fMon(x.totCon)} · insumos ${fMon(x.totIns)}</option>`).join('');
        R.innerHTML = `<div class="card" style="padding:12px"><b class="sm">El archivo trae ${obras.length} versiones de la obra. ¿Cuál uso para cada cosa?</b>
          <label class="f" style="margin-top:8px">Catálogo del contrato (estimaciones, precio de venta al cliente)<select class="i" id="pjVC">${opt(porVenta[0])}</select></label>
          <label class="f">Explosión de insumos (material, mano de obra y equipo a costo)<select class="i" id="pjVE">${opt(cuadra[0])}</select></label>
          <div class="xs">Sugerencia: el catálogo con la versión de total más alto (precio de venta) y la explosión con la versión cuyo costo de insumos cuadra con su presupuesto.</div>
          <button class="btn p" id="pjVOk" style="margin-top:10px">Continuar</button></div>`;
        await new Promise(res => { $('#pjVOk').onclick = res; });
        oC = obras[+$('#pjVC').value]; oE = obras[+$('#pjVE').value];
        fuente += ` (catálogo: ${oC.nombre}; explosión: ${oE.nombre})`;
      }
      CO = oC.conceptos; EX = oE.explosion;
    } else {
      if (/\.xls$/i.test(f.name)) throw new Error('Ese archivo es .xls (Excel 97-2003). Ábrelo en Excel y guárdalo como "Libro de Excel (.xlsx)"; después súbelo.');
      const sh = await XLSXLite.read(await f.arrayBuffer());
      try { CO = analizarConceptos(sh).rows; } catch (e) { CO = null; }
      try { EX = analizarPresupuesto(sh); } catch (e) { EX = null; }
      if (!CO && !EX) throw new Error('No encontré columnas de presupuesto en ese Excel. Debe tener Clave / Concepto (o Descripción) / Unidad / Cantidad / Precio.');
    }
    const usados = new Set((S.d.est_items || []).map(i => i.concepto_id));
    const hayEst = conceptosObra().some(c => usados.has(c.id));
    const gNoMat = EX ? Object.keys(EX.grupos || {}).filter(g => g !== 'MATERIALES') : [];
    const elegidos = new Set(gNoMat.filter(g => g === 'MANO DE OBRA'));
    const filasEx = () => EX ? EX.rows.filter(r => !r.grupo || r.grupo === 'MATERIALES' || elegidos.has(r.grupo)) : [];
    const totC = CO ? CO.reduce((a, r) => a + r.cantidad * r.pu, 0) : 0;
    const tabla = (cab, filas) => `<div class="tw" style="max-height:260px"><table class="t"><tr>${cab.map(h => `<th>${h}</th>`).join('')}</tr>${filas.join('')}</table></div>`;
    R.innerHTML = `<div class="alert ok">Leído de <b>${esc(fuente)}</b></div>
      <div class="grid g2" style="gap:12px">
        <div class="card" style="margin:0;padding:12px"><label class="sm row" style="gap:6px"><input type="checkbox" id="pjUC" ${CO ? 'checked' : 'disabled'}> <b>Catálogo del contrato</b></label>
          ${CO ? `<div class="sm" style="margin:6px 0">${CO.length} conceptos · total <b>${fMon(totC)}</b></div>
            ${hayEst ? `<div class="alert warn xs">Esta obra ya tiene estimaciones con cantidades, así que el catálogo no se puede reemplazar. Los conceptos se agregan como <select class="i" id="pjCT" style="width:auto;display:inline-block"><option>ADICIONAL</option><option>EXTRAORDINARIO</option><option>ORDINARIO</option></select></div>` : `<div class="xs">Reemplaza el catálogo actual (${conceptosObra().length} conceptos).</div>`}
            <div class="xs" style="margin-top:6px">${hayEst ? 'El monto del contrato se actualiza solo si los agregas como ORDINARIO.' : `El monto del contrato se actualiza solo: <b>${fMon(totC)}</b>${num(o.monto_contrato) ? ` (antes ${fMon(o.monto_contrato)})` : ''}.`}</div>
            <details style="margin-top:6px"><summary class="xs">Ver conceptos</summary>${tabla(['Partida', 'Clave', 'Concepto', 'U.M.', 'Cant.', 'P.U.'], CO.slice(0, 120).map(r => `<tr><td class="xs">${esc(r.partida)}</td><td class="mono xs">${esc(r.clave)}</td><td class="xs">${esc(r.descripcion.slice(0, 90))}</td><td>${esc(r.unidad)}</td><td class="n">${fCant(r.cantidad)}</td><td class="n">${fMon(r.pu)}</td></tr>`))}</details>` : '<div class="xs">Este archivo no trae precios de venta por concepto.</div>'}
        </div>
        <div class="card" style="margin:0;padding:12px"><label class="sm row" style="gap:6px"><input type="checkbox" id="pjUE" ${EX ? 'checked' : 'disabled'}> <b>Explosión de insumos</b></label>
          ${EX ? `<div class="sm" style="margin:6px 0" id="pjEXr"></div>
            ${gNoMat.length ? `<div class="row" style="gap:12px;flex-wrap:wrap"><label class="xs row" style="gap:4px"><input type="checkbox" checked disabled> MATERIALES</label>${gNoMat.map(g => `<label class="xs row" style="gap:4px"><input type="checkbox" class="pjG" value="${esc(g)}" ${elegidos.has(g) ? 'checked' : ''}> ${esc(g)} (${EX.grupos[g]})</label>`).join('')}</div>` : ''}
            <div class="xs" style="margin-top:4px">Reemplaza la explosión actual (${S.d.presupuesto.length} renglones). Requisas, compras y almacén no se borran.</div>
            <details style="margin-top:6px"><summary class="xs">Ver insumos</summary>${tabla(['Grupo / capítulo', 'Clave', 'Descripción', 'Unidad', 'Cant.', 'Costo'], EX.rows.slice(0, 150).map(r => `<tr><td class="xs">${esc(r.capitulo)}</td><td class="mono xs">${esc(r.clave)}</td><td class="xs">${esc(r.descripcion.slice(0, 80))}</td><td>${esc(r.unidad)}</td><td class="n">${fCant(r.cantidad)}</td><td class="n">${fMon(r.costo_unitario)}</td></tr>`))}</details>` : '<div class="xs">Este archivo no trae explosión de insumos. Para la explosión sube la carpeta de Opus o el reporte "Explosión de insumos".</div>'}
        </div></div>
      <div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn p" id="pjOk">Guardar presupuesto del proyecto</button></div>`;
    const pintaEx = () => { if ($('#pjEXr')) { const F = filasEx(); $('#pjEXr').innerHTML = `${F.length} renglones · costo ${fMon(F.reduce((a, r) => a + r.cantidad * r.costo_unitario, 0))}`; } };
    $$('.pjG', R).forEach(c => c.onchange = () => { c.checked ? elegidos.add(c.value) : elegidos.delete(c.value); pintaEx(); }); pintaEx();
    $('#pjOk').onclick = async ev => {
      const usaC = CO && $('#pjUC').checked, usaE = EX && $('#pjUE').checked;
      if (!usaC && !usaE) return toast('Marca qué quieres guardar');
      const quita = [usaC && !hayEst && conceptosObra().length ? `${conceptosObra().length} conceptos del catálogo` : '', usaE && S.d.presupuesto.length ? `${S.d.presupuesto.length} renglones de la explosión` : ''].filter(Boolean);
      if (quita.length && await confirmar('Reemplazar presupuesto', `Se reemplazan ${quita.join(' y ')} de ${o.nombre} por lo que acabas de cargar.`, { ok: 'Reemplazar', peligro: true }) === null) return;
      const tipo = hayEst ? ($('#pjCT') ? $('#pjCT').value : 'ADICIONAL') : 'rep';
      let paso = '';
      try {
        await accion(ev.target, async () => {
          if (usaE) { paso = 'la explosión de insumos'; await guardarExplosion(filasEx(), true, fuente); }
          if (usaC) { paso = 'el catálogo del contrato'; await guardarConceptos(CO, tipo, fuente); }
        });
      } catch (er) { R.insertAdjacentHTML('afterbegin', `<div class="alert bad"><b>No se pudo guardar ${paso}.</b><br>${esc(explicaErrorBD(er))}<div class="xs" style="margin-top:4px">Mensaje técnico: ${esc(er.message || er)}</div></div>`); R.scrollIntoView({ behavior: 'smooth' }); return; }
      toast('Presupuesto del proyecto guardado'); irA('proyectos/' + o.id);
    };
  } catch (er) { R.innerHTML = `<div class="alert bad">${esc(er.message)}</div>`; }
}
function vistaImportar(V) {
  if (!can.importar()) { V.innerHTML = '<div class="alert bad">Solo director o gerente cargan el presupuesto.</div>'; return; }
  V.innerHTML = `<div class="card"><h2>Cargar presupuesto / explosión de insumos desde Excel u Opus</h2>
    <div class="alert info" style="margin-bottom:10px"><b>Directo de Opus, sin exportar:</b> usa <b>Elegir carpeta de Opus</b> y selecciona la carpeta de la obra (la que tiene los archivos .DBF), o sube esa carpeta comprimida en <b>.zip</b>. El sistema abre cada concepto con su análisis de precios y saca la explosión de materiales, mano de obra, herramienta y equipo. Los .rar hay que descomprimirlos primero.</div>
    <div class="sm" style="margin-bottom:12px">Sube la <b>Explosión de insumos</b> exportada de Opus (Reportes › Explosión de insumos › Excel: materiales y, si quieres, mano de obra, herramienta y equipo), el presupuesto del cliente (formato PEP / PARTIDA, también .xlsm) o tu propio catálogo. Debe tener columnas de <b>Código</b>, <b>Descripción</b>, <b>Unidad</b>, <b>Cantidad</b> y <b>Precio o Costo unitario</b>. Los capítulos (renglones sin unidad o con código CAP_) se usan para agrupar, y si un capítulo trae cantidad (por ejemplo "Departamento × 6") se multiplica.</div>
    <div class="row"><input type="file" id="imF" accept=".xlsx,.xlsm,.xls,.zip,.rar,.dbf,.fpt" multiple class="i" style="max-width:420px"><button class="btn" id="imD" type="button">${ic('up', 18)} Elegir carpeta de Opus</button><input type="file" id="imDF" webkitdirectory multiple hidden><button class="btn" id="imT" type="button">${ic('down', 18)} Descargar formato de ejemplo</button></div><div id="imR" style="margin-top:12px"></div></div>`;
  $('#imT').onclick = descargarFormato;
  $('#imD').onclick = () => $('#imDF').click();
  $('#imF').onchange = $('#imDF').onchange = async e => {
    const files = [...e.target.files], f = files[0]; if (!f) return; $('#imR').innerHTML = '<div class="sm">Leyendo…</div>';
    const fname = esArchivoOpus(files) ? ((f.webkitRelativePath || '').split('/')[0] || f.name) : f.name;
    try {
      if (/\.xls$/i.test(f.name)) throw new Error('Ese archivo es .xls (Excel 97-2003). Ábrelo en Excel y guárdalo como "Libro de Excel (.xlsx)"; después súbelo.');
      const A0 = esArchivoOpus(files) ? (await elegirObraOpus(await leerOpus(files), $('#imR'), 'explosion')).explosion : analizarPresupuesto(await XLSXLite.read(await f.arrayBuffer()));
      const gNoMat = Object.keys(A0.grupos || {}).filter(g => g !== 'MATERIALES');
      const elegidos = new Set(gNoMat.filter(g => g === 'MANO DE OBRA'));
      const A = { ...A0, rows: A0.rows.filter(r => !r.grupo || r.grupo === 'MATERIALES' || elegidos.has(r.grupo)) };
      const tot = A.rows.reduce((a, r) => a + r.cantidad * r.costo_unitario, 0);
      const claves = new Set(A.rows.map(r => r.clave)); const existen = [...claves].filter(c => S.d.insumos.some(i => i.clave === c)).length;
      $('#imR').innerHTML = `<div class="alert ok">${A.opus ? `Obra de Opus <b>${esc(A.hoja)}</b>` : `Hoja <b>${esc(A.hoja)}</b> · encabezados en la fila ${A.filaEncabezado}`} · ${A.rows.length} renglones · ${new Set(A.rows.map(r => r.capitulo)).size} capítulos · ${claves.size} insumos distintos (${existen} ya están en el catálogo) · total ${fMon(tot)}</div>${A.nota ? `<div class="alert info">${esc(A.nota)}</div>` : ''}
        ${gNoMat.length ? `<div class="card" style="margin:8px 0;padding:12px"><b class="sm">Explosión de Opus: ¿qué cargar además de los materiales?</b><div class="row" style="gap:14px;flex-wrap:wrap;margin-top:6px"><label class="sm row" style="gap:6px"><input type="checkbox" checked disabled> MATERIALES (${A0.grupos.MATERIALES || 0})</label>${gNoMat.map(g => `<label class="sm row" style="gap:6px"><input type="checkbox" class="imG" value="${esc(g)}" ${elegidos.has(g) ? 'checked' : ''}> ${esc(g)} (${A0.grupos[g]})</label>`).join('')}</div><div class="xs" style="margin-top:6px">La mano de obra queda en la explosión como su propio grupo: no sale para requisas ni almacén, y en Costos se compara contra la nómina real.</div></div>` : ''}
        <div class="tw" style="max-height:360px"><table class="t"><tr><th>Capítulo</th><th>Clave</th><th>Descripción genérica (sin marca)</th><th>Unidad</th><th class="n">Cantidad</th><th class="n">P.U.</th></tr>${A.rows.slice(0, 200).map(r => `<tr><td class="xs">${esc(r.capitulo)}</td><td class="mono">${esc(r.clave)}</td><td>${esc(r.descripcion)}</td><td>${esc(r.unidad)}</td><td class="n">${fCant(r.cantidad)}</td><td class="n">${fMon(r.costo_unitario)}</td></tr>`).join('')}</table></div>
        <div class="row" style="margin-top:12px"><label class="sm row" style="gap:6px"><input type="radio" name="imM" value="rep" checked> Reemplazar el presupuesto de <b>${esc(S.obra.nombre)}</b></label><label class="sm row" style="gap:6px"><input type="radio" name="imM" value="add"> Agregar a lo que ya tiene</label><span class="sp"></span><button class="btn p" id="imOk">Cargar ${A.rows.length} renglones</button></div>`;
      $$('.imG').forEach(c => c.onchange = () => { if (c.checked) elegidos.add(c.value); else elegidos.delete(c.value); A.rows = A0.rows.filter(r => !r.grupo || r.grupo === 'MATERIALES' || elegidos.has(r.grupo)); $('#imOk').textContent = `Cargar ${A.rows.length} renglones`; });
      $('#imOk').onclick = async ev => {
        const rep = $('input[name=imM]:checked').value === 'rep';
        if (rep && S.d.presupuesto.length && await confirmar('Reemplazar presupuesto', `Se borran los ${S.d.presupuesto.length} renglones actuales de la explosión de esta obra y se cargan los nuevos. Las requisas y compras no se borran.`, { ok: 'Reemplazar', peligro: true }) === null) return;
        await accion(ev.target, () => guardarExplosion(A.rows, rep, fname));
        toast('Presupuesto cargado'); location.hash = 'explosion';
      };
    } catch (er) { $('#imR').innerHTML = `<div class="alert bad">${esc(er.message)}</div>`; }
  };
}

// ===== CATÁLOGO =====
VIEWS.catalogo = V => {
  const ed = can.catalogo();
  const CAT = insumosDeObra(true);
  V.innerHTML = `<div class="row" style="margin-bottom:12px"><input class="i" id="caQ" placeholder="Buscar en el catálogo…" style="max-width:380px"><select class="i" id="caF" style="max-width:240px"><option value="">Todas las familias</option>${[...new Set(CAT.map(i => i.familia).filter(Boolean))].map(f => `<option>${esc(f)}</option>`).join('')}</select><span class="sp"></span>${ed ? '<button class="btn p" id="caN">＋ Nuevo insumo</button>' : ''}<button class="btn" id="caX">Descargar Excel</button></div>
    <div class="alert info">Materiales de <b>${esc(S.obra.nombre)}</b>: salen de la explosión de insumos de su presupuesto (más lo que ya tiene movimientos en el almacén de esta obra). No se mezclan materiales de otras obras. Se piden <b>sin marca</b>; la marca la define el técnico o compras.</div><div id="caR"></div>`;
  const pintar = () => {
    const q = $('#caQ').value.trim().toUpperCase(), f = $('#caF').value;
    const rows = CAT.filter(i => (!f || i.familia === f) && (!q || (i.clave + ' ' + i.descripcion).toUpperCase().includes(q)));
    $('#caR').innerHTML = `<div class="sm" style="margin:8px 0">${rows.length} insumos</div><div class="tw"><table class="t"><tr><th>Clave</th><th>Descripción genérica</th><th>Unidad</th><th>Familia</th><th>En esta obra</th></tr>${rows.slice(0, 500).map(i => `<tr class="${ed ? 'click' : ''}" data-id="${i.id}"><td class="mono">${esc(i.clave)}</td><td class="d">${esc(i.descripcion)}${i.activo === false ? ' <span class="tag">inactivo</span>' : ''}</td><td>${esc(i.unidad)}</td><td class="xs">${esc(i.familia || '')}</td><td>${bal(i.id).pres > 0 ? '<span class="tag ok">En explosión</span>' : ''}</td></tr>`).join('')}</table></div>`;
    if (ed) $$('#caR tr.click').forEach(tr => tr.onclick = () => editarInsumo(byId('insumos', tr.dataset.id)));
  };
  $('#caQ').oninput = pintar; $('#caF').onchange = pintar; pintar();
  if (ed) $('#caN').onclick = () => editarInsumo(null);
  $('#caX').onclick = () => exportar('Catalogo de insumos ' + (S.obra.contrato || S.obra.clave), [{ name: 'Catálogo', rows: [['Clave', 'Descripción genérica', 'Unidad', 'Familia', 'Descripción larga']].concat(CAT.map(i => [i.clave, i.descripcion, i.unidad, i.familia, i.descripcion_larga])), widths: [22, 60, 8, 24, 80], wrap: [1, 4] }]);
};
function editarInsumo(i) {
  modal(`<h3 style="margin:0 0 12px">${i ? 'Editar insumo' : 'Nuevo insumo'}</h3><div class="grid">
    <label class="f">Clave<input class="i" id="eiC" value="${esc(i ? i.clave : '')}" ${i ? 'readonly' : ''}></label>
    <label class="f">Descripción genérica (sin marca)<textarea class="i" id="eiD" rows="2">${esc(i ? i.descripcion : '')}</textarea></label>
    <div class="grid g2"><label class="f">Unidad<input class="i" id="eiU" value="${esc(i ? i.unidad : '')}"></label><label class="f">Familia<input class="i" id="eiF" list="familias" value="${esc(i ? i.familia || '' : '')}"></label></div>
    <datalist id="familias">${[...new Set(S.d.insumos.map(x => x.familia).filter(Boolean))].map(f => `<option>${esc(f)}</option>`).join('')}</datalist>
    ${i && i.descripcion_larga ? `<details><summary class="sm">Descripción original del presupuesto</summary><div class="sm">${esc(i.descripcion_larga)}</div></details>` : ''}
    ${i ? `<label class="sm row" style="gap:6px"><input type="checkbox" id="eiA" ${i.activo !== false ? 'checked' : ''}> Activo (se puede pedir)</label>` : ''}</div>
    <div class="row" style="margin-top:14px"><span class="sp"></span><button class="btn" id="eiX">Cancelar</button><button class="btn p" id="eiOk">Guardar</button></div>`, (box, close) => {
    $('#eiX', box).onclick = close;
    $('#eiOk', box).onclick = async e => {
      const row = { descripcion: $('#eiD', box).value.trim().toUpperCase(), unidad: $('#eiU', box).value.trim().toUpperCase(), familia: $('#eiF', box).value.trim().toUpperCase() };
      if (!row.descripcion || !row.unidad) return toast('Falta descripción o unidad');
      if (i) { row.activo = $('#eiA', box).checked; await accion(e.target, () => DB.update('insumos', i.id, row)); }
      else { row.clave = $('#eiC', box).value.trim().toUpperCase(); if (!row.clave) return toast('Falta la clave'); if (S.d.insumos.some(x => x.clave === row.clave)) return toast('Esa clave ya existe'); row.activo = true; await accion(e.target, () => DB.insert('insumos', [row])); }
      close(); toast('Guardado'); ir('catalogo');
    };
  });
}

// ===== REQUISAS =====
function reqItems(id) { return S.d.req_items.filter(i => i.req_id === id); }
function itemReq(r) {
  const n = reqItems(r.id).length;
  return `<div class="it" onclick="location.hash='requisas/${r.id}'"><div class="grow"><div class="t1">${esc(r.folio)} · ${esc(r.frente || 'Sin frente')}</div><div class="xs">${fFecha(r.fecha)} · ${esc(r.solicitante || '')} · ${n} material${n === 1 ? '' : 'es'}${r.fecha_requerida ? ' · para el ' + fFecha(r.fecha_requerida) : ''}</div></div>${r.excede ? '<span class="tag bad">Excede</span>' : ''}${tag(EST_REQ, r.estado)}</div>`;
}
VIEWS.requisas = (V, sub) => {
  if (sub === 'nueva') return formRequisa(V);
  if (sub) return detalleRequisa(V, sub);
  const todas = S.d.requisiciones.filter(r => can.verTodasReq() || r.solicitante_id === S.me.id).slice().reverse();
  const F = [['', 'Todas'], ['por_autorizar', 'Por autorizar'], ['pendiente', 'Nuevas'], ['aprobada', 'Autorizadas'], ['en_oc', 'En compra'], ['surtida', 'Surtidas'], ['rechazada', 'Rechazadas']];
  if (esPC()) return tablaReq(V, todas);
  let f = S._fReq || '';
  V.innerHTML = `<div class="row" style="margin-bottom:10px"><input class="i" id="rqQ" placeholder="Buscar folio, frente, material…" style="max-width:340px"><span class="sp"></span>${can.crearReq() ? `<a class="btn p" href="#requisas/nueva">${ic('plus', 18)} Nueva requisa</a>` : ''}</div>
    <div class="tabs" id="rqT">${F.map(([k, t]) => `<button data-f="${k}" class="${k === f ? 'on' : ''}">${t} <span class="xs">${k ? todas.filter(r => r.estado === k).length : todas.length}</span></button>`).join('')}</div><div class="card" style="padding:0" id="rqL"></div>`;
  const pintar = () => {
    const q = $('#rqQ').value.trim().toUpperCase();
    const rows = todas.filter(r => (!f || r.estado === f) && (!q || (r.folio + ' ' + (r.frente || '') + ' ' + (r.solicitante || '') + ' ' + reqItems(r.id).map(i => i.descripcion).join(' ')).toUpperCase().includes(q)));
    $('#rqL').innerHTML = rows.length ? `<div class="list">${rows.map(itemReq).join('')}</div>` : '<div class="empty">No hay requisas aquí.</div>';
  };
  $$('#rqT button').forEach(b => b.onclick = () => { f = S._fReq = b.dataset.f; $$('#rqT button').forEach(x => x.classList.toggle('on', x === b)); pintar(); });
  $('#rqQ').oninput = pintar; pintar();
};
function formRequisa(V) {
  if (!can.crearReq()) { V.innerHTML = '<div class="alert bad">Tu puesto no hace requisas.</div>'; return; }
  const L = []; // {insumo_id, descripcion, unidad, cantidad}
  V.innerHTML = `<div class="card"><h2>Nueva requisa <span class="tag info" title="El sistema le pone el número consecutivo de la obra al enviarla">Folio automático · ${esc(sigFolio('REQ', S.d.requisiciones))}</span></h2><div class="grid g3 st">
      <label class="f">Frente / área / ubicación<input class="i" id="nrF" placeholder="EDIFICIO 1 · PLANTA BAJA · DEPTO 3"></label>
      <label class="f">¿Para cuándo se necesita?<input class="i" type="date" id="nrD"></label>
      <label class="f">Notas<input class="i" id="nrN" placeholder="Opcional"></label></div></div>
    <div class="card"><h2>Materiales<span class="sp"></span><span class="xs">Busca en la explosión de insumos de la obra</span></h2>
      <div class="rel"><input class="i" id="nrB" placeholder="Escribe el material: tubo conduit 16, cable 12, codo pvc…"></div>
      <div class="row" style="margin-top:6px"><button class="btn sm" id="nrLibre">＋ Material fuera de catálogo</button></div>
      <div id="nrL" style="margin-top:12px"></div></div>
    <div class="card"><h2>${ic('list')} Materiales de la explosión de esta obra<span class="sp"></span><span class="xs" id="nrCn"></span></h2>
      <div class="row" style="margin-bottom:8px"><select class="i" id="nrCap" style="max-width:300px"><option value="">Todos los capítulos</option>${[...new Set(S.d.presupuesto.filter(p => !esNoMat(p)).map(p => p.capitulo || 'SIN CAPÍTULO'))].sort().map(c => `<option>${esc(c)}</option>`).join('')}</select><input class="i" id="nrQ2" placeholder="Filtrar la lista…" style="max-width:260px"><label class="sm row" style="gap:4px"><input type="checkbox" id="nrDisp"> Solo con disponible</label></div>
      <div id="nrLis"></div></div>
    <div id="nrAl"></div>
    <div class="row"><a class="btn" href="#requisas">Cancelar</a><span class="sp"></span><button class="btn p" id="nrOk">Enviar requisa</button></div>`;
  const pintar = () => {
    if (!$('#nrL')) return;
    const usado = {}; let excede = false;
    $('#nrL').innerHTML = L.length ? L.map((l, k) => {
      let aviso = '', x = false;
      if (l.insumo_id) {
        const b = bal(l.insumo_id); usado[l.insumo_id] = (usado[l.insumo_id] || 0) + num(l.cantidad);
        const disp = b.pres - b.req; const tras = usado[l.insumo_id] - disp;
        if (b.pres <= 0) { x = true; aviso = 'Este insumo no está en la explosión de la obra.'; }
        else if (tras > EPS) { x = true; aviso = `Se pasa de la explosión por <b>${fCant(tras)} ${esc(l.unidad)}</b> (explosión ${fCant(b.pres)}, ya pedido ${fCant(b.req)}).`; }
        else aviso = `Disponible en la explosión: ${fCant(disp)} ${esc(l.unidad)}`;
      } else { x = true; aviso = 'Material fuera de catálogo.'; }
      if (x) excede = true;
      return `<div class="line ${x ? 'xbad' : ''}"><div class="row"><div class="ld" style="flex:1;min-width:180px"><div style="font-weight:600">${esc(l.descripcion)}</div><div class="xs">${l.clave ? `<span class="mono">${esc(l.clave)}</span> · ` : ''}${aviso}</div></div>
        <input class="i num" style="width:110px" inputmode="decimal" data-k="${k}" value="${esc(l.cantidad)}" placeholder="Cant."><span class="sm" style="width:46px">${esc(l.unidad)}</span><button class="btn sm bad" data-del="${k}">✕</button></div></div>`;
    }).join('') : '<div class="empty" style="padding:14px">Agrega materiales con el buscador.</div>';
    $$('#nrL input[data-k]').forEach(inp => inp.onchange = () => { L[+inp.dataset.k].cantidad = inp.value; setTimeout(pintar); });
    $$('#nrL [data-del]').forEach(b => b.onclick = () => { L.splice(+b.dataset.del, 1); setTimeout(() => { pintar(); pintarLista(); }); });
    $('#nrAl').innerHTML = excede ? `<div class="alert bad">⚠ Esta requisa se pasa de la explosión de insumos (o trae material fuera de catálogo). Al enviarla quedará <b>por autorizar</b> por el gerente o el director.</div>` : '';
  };
  const agregar = i => { const k0 = L.findIndex(l => l.insumo_id === i.id); if (k0 < 0) L.push({ insumo_id: i.id, clave: i.clave, descripcion: i.descripcion, unidad: i.unidad, cantidad: '' }); $('#nrB').value = ''; pintar(); pintarLista(); setTimeout(() => { const ins = $$('#nrL input[data-k]'); const t = ins[k0 < 0 ? ins.length - 1 : k0]; if (t) { t.focus(); t.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }, 30); };
  buscadorInsumo($('#nrB'), agregar);
  // listado de la explosión para escoger sin tener que escribir
  const LIS = (() => { const m = {}; S.d.presupuesto.filter(p => !esNoMat(p)).forEach(p => { const i = insumo(p.insumo_id); if (!i || i.activo === false) return; const x = m[i.id] || (m[i.id] = { i, caps: new Set() }); x.caps.add(p.capitulo || 'SIN CAPÍTULO'); }); return Object.values(m).sort((a, b) => a.i.descripcion.localeCompare(b.i.descripcion)); })();
  const pintarLista = () => {
    const cap = $('#nrCap').value, q = nrmE($('#nrQ2').value), sd = $('#nrDisp').checked, ya = new Set(L.map(l => l.insumo_id));
    const F = LIS.filter(x => (!cap || x.caps.has(cap)) && (!q || nrmE(x.i.clave + ' ' + x.i.descripcion).includes(q)) && (!sd || bal(x.i.id).pres - bal(x.i.id).req > EPS));
    $('#nrCn').textContent = `${F.length} de ${LIS.length} materiales`;
    $('#nrLis').innerHTML = !LIS.length ? `<div class="empty" style="padding:12px">Esta obra todavía no tiene explosión de insumos cargada.${can.importar() ? ` <a href="#proyectos/${S.obra.id}">Cárgala en Proyectos</a>.` : ''}</div>`
      : `<div class="tw" style="max-height:420px"><table class="t"><tr><th class="hm">Clave</th><th>Material</th><th>Unidad</th><th class="n">Explosión</th><th class="n">Ya pedido</th><th class="n">Disponible</th><th></th></tr>${F.slice(0, 300).map(x => { const b = bal(x.i.id), d = b.pres - b.req; return `<tr class="${ya.has(x.i.id) ? 'sel' : ''}"><td class="mono hm xs">${esc(x.i.clave)}</td><td class="d">${esc(x.i.descripcion)}<div class="xs">${esc([...x.caps].join(' · ').slice(0, 120))}</div></td><td>${esc(x.i.unidad)}</td><td class="n">${fCant(b.pres)}</td><td class="n">${fCant(b.req)}</td><td class="n" style="${d <= EPS ? 'color:var(--bad)' : ''}"><b>${fCant(d)}</b></td><td><button class="btn sm ${ya.has(x.i.id) ? '' : 'p'}" data-ad="${x.i.id}" type="button">${ya.has(x.i.id) ? 'Agregado' : '＋ Agregar'}</button></td></tr>`; }).join('')}</table></div>${F.length > 300 ? '<div class="xs" style="margin-top:6px">Se muestran los primeros 300: usa el filtro o el capítulo para encontrar más.</div>' : ''}`;
    $$('#nrLis [data-ad]').forEach(b => b.onclick = () => agregar(insumo(b.dataset.ad)));
  };
  $('#nrCap').onchange = pintarLista; $('#nrQ2').oninput = pintarLista; $('#nrDisp').onchange = pintarLista; pintarLista();
  $('#nrLibre').onclick = () => {
    modal(`<h3 style="margin:0 0 12px">Material fuera de catálogo</h3><div class="grid"><label class="f">Descripción<input class="i" id="mlD"></label><label class="f">Unidad<input class="i" id="mlU" placeholder="PZA, M, KG…"></label></div><div class="row" style="margin-top:14px"><span class="sp"></span><button class="btn" id="mlX">Cancelar</button><button class="btn p" id="mlOk">Agregar</button></div>`, (box, close) => {
      $('#mlX', box).onclick = close; $('#mlOk', box).onclick = () => { const d = $('#mlD', box).value.trim().toUpperCase(); if (!d) return; L.push({ insumo_id: null, descripcion: d, unidad: $('#mlU', box).value.trim().toUpperCase(), cantidad: '' }); close(); pintar(); };
    });
  };
  pintar();
  $('#nrOk').onclick = async e => {
    if (!L.length) return toast('Agrega al menos un material');
    if (L.some(l => !(num(l.cantidad) > 0))) return toast('Falta la cantidad en algún material');
    if (!$('#nrF').value.trim()) return toast('Pon el frente o área');
    // revisión de excedente
    const usado = {}; let excede = false; const flags = L.map(l => { if (!l.insumo_id) { excede = true; return true; } const b = bal(l.insumo_id); usado[l.insumo_id] = (usado[l.insumo_id] || 0) + num(l.cantidad); const x = b.pres <= 0 || usado[l.insumo_id] > b.pres - b.req + EPS; if (x) excede = true; return x; });
    const r = await accion(e.target, async () => {
      const folio = sigFolio('REQ', S.d.requisiciones);
      const [req] = await DB.insert('requisiciones', [{ obra_id: S.obra.id, folio, fecha: hoyISO(), solicitante_id: S.me.id, solicitante: S.me.nombre, frente: $('#nrF').value.trim().toUpperCase(), fecha_requerida: $('#nrD').value || null, notas: $('#nrN').value.trim(), estado: excede ? 'por_autorizar' : 'pendiente', excede }]);
      await DB.insert('req_items', L.map((l, k) => ({ req_id: req.id, insumo_id: l.insumo_id, descripcion: l.descripcion, unidad: l.unidad, cantidad: num(l.cantidad), excede: flags[k] })));
      await log('requisiciones', req.id, 'crear', `Requisa ${req.folio || folio} creada por ${S.me.nombre}${excede ? ' (se pasa de la explosión: por autorizar)' : ''}`);
      return req;
    });
    toast(`Requisa ${r.folio} enviada${excede ? ' · queda por autorizar' : ''}`); location.hash = 'requisas/' + r.id;
  };
}
function enOCporItem(reqItemId) { return S.d.oc_items.filter(i => i.req_item_id === reqItemId && OC_ABIERTA.includes((byId('ordenes_compra', i.oc_id) || {}).estado)).reduce((a, i) => a + num(i.cantidad), 0); }
function entregadoReq(reqId, insumoId, desc) {
  return S.d.movimientos.filter(m => ['salida', 'dev_obra'].includes(m.tipo) && m.req_id === reqId).reduce((a, m) => a + (m.tipo === 'salida' ? 1 : -1) * S.d.mov_items.filter(i => i.mov_id === m.id && (insumoId ? i.insumo_id === insumoId : i.descripcion === desc)).reduce((x, i) => x + num(i.cantidad), 0), 0);
}
function detalleRequisa(V, id) {
  const r = byId('requisiciones', id); if (!r) { V.innerHTML = '<div class="card empty">No encontré la requisa.</div>'; return; }
  const items = reqItems(id); const espec = can.especificar() && !['rechazada', 'surtida'].includes(r.estado);
  const pendOC = items.filter(i => num(i.cantidad) - enOCporItem(i.id) > EPS);
  let h = `<div class="row" style="margin-bottom:10px"><a class="btn sm" href="#requisas">← Requisas</a><span class="sp"></span><button class="btn sm" id="rqP">Imprimir</button></div>
    <div class="card"><div class="row"><div style="font-size:20px;font-weight:700">${esc(r.folio)}</div>${tag(EST_REQ, r.estado)}${r.excede ? '<span class="tag bad">Se pasa de la explosión</span>' : ''}</div>
    <div class="grid g4" style="margin-top:10px"><div><div class="xs">Fecha</div>${fFecha(r.fecha)}</div><div><div class="xs">Solicita</div>${esc(r.solicitante || '')}</div><div><div class="xs">Frente</div>${esc(r.frente || '')}</div><div><div class="xs">Se necesita</div>${fFecha(r.fecha_requerida) || '—'}</div></div>
    ${r.notas ? `<div class="sm" style="margin-top:8px">Notas: ${esc(r.notas)}</div>` : ''}
    ${r.autorizada_en ? `<div class="xs" style="margin-top:8px">${r.estado === 'rechazada' ? 'Rechazada' : 'Autorizada'} por ${esc(perfilNombre(r.autorizada_por))} el ${fFechaHora(r.autorizada_en)}${r.motivo_rechazo ? ' · Motivo: ' + esc(r.motivo_rechazo) : ''}</div>` : ''}</div>`;
  h += `<div class="card"><h2>Materiales</h2><div class="tw"><table class="t"><tr><th>Material</th><th class="n">Cantidad</th><th>Unidad</th><th>Especificación / marca</th><th class="n">En OC</th><th class="n">Entregado</th></tr>
    ${items.map(i => { const b = i.insumo_id ? bal(i.insumo_id) : null; return `<tr class="${i.excede ? 'xbad' : ''}"><td class="d">${esc(i.descripcion)}<div class="xs">${i.insumo_id ? `<span class="mono">${esc((insumo(i.insumo_id) || {}).clave)}</span> · explosión ${fCant(b.pres)} · pedido total ${fCant(b.req)}` : 'fuera de catálogo'}${i.excede ? ' · <b style="color:var(--bad)">excede</b>' : ''}</div></td><td class="n">${fCant(i.cantidad)}</td><td>${esc(i.unidad)}</td>
      <td>${espec ? `<input class="i" data-esp="${i.id}" value="${esc(i.especificacion || '')}" placeholder="Marca / modelo / equivalente" style="min-width:180px">` : esc(i.especificacion || '—')}</td><td class="n">${fCant(enOCporItem(i.id))}</td><td class="n">${fCant(entregadoReq(r.id, i.insumo_id, i.descripcion))}</td></tr>`; }).join('')}</table></div>
    ${espec ? '<div class="row" style="margin-top:10px"><span class="xs">La especificación / marca la define el técnico o compras; el residente pide el material genérico.</span><span class="sp"></span><button class="btn" id="rqEsp">Guardar especificaciones</button></div>' : ''}</div>`;
  const acc = [];
  if (r.estado === 'por_autorizar' && can.autorizarReq()) acc.push('<button class="btn bad" id="rqRe">Rechazar</button><button class="btn ok" id="rqAu">Autorizar requisa</button>');
  if (r.estado === 'por_autorizar' && !can.autorizarReq()) acc.push(`<div class="alert warn" style="flex:1">Esperando autorización del gerente o director porque se pasa de la explosión de insumos.</div><div class="row">${botonesCompartir(`I2M · ${S.obra.nombre}\nLa requisa ${r.folio} (${r.frente || ''}) se pasa de la explosión y está por autorizar.\nRevísala en el sistema I2M Obra.`, `Requisa ${r.folio} por autorizar`)}</div>`);
  if (['pendiente', 'aprobada', 'en_oc'].includes(r.estado) && can.crearOC() && pendOC.length) acc.push(`<button class="btn p" id="rqOC">Generar orden de compra</button>`);
  if (['pendiente', 'aprobada', 'en_oc'].includes(r.estado) && can.almacen()) acc.push(`<a class="btn" href="#almacen/entregar/${r.id}">Entregar de almacén</a>`);
  if (['pendiente', 'por_autorizar'].includes(r.estado) && (r.solicitante_id === S.me.id || can.autorizarReq())) acc.push('<button class="btn bad" id="rqCa">Cancelar requisa</button>');
  if (acc.length) h += `<div class="row">${acc.join('')}</div>`;
  const ocs = S.d.ordenes_compra.filter(o => o.req_id === r.id);
  if (ocs.length && can.verOC()) h += `<div class="card" style="margin-top:16px"><h2>Órdenes de compra de esta requisa</h2><div class="list">${ocs.map(itemOC).join('')}</div></div>`;
  V.innerHTML = h;
  $('#rqP').onclick = () => imprimirRequisa(r);
  if ($('#rqEsp')) $('#rqEsp').onclick = async e => { await accion(e.target, async () => { for (const inp of $$('[data-esp]')) { const it = byId('req_items', inp.dataset.esp); if ((it.especificacion || '') !== inp.value.trim()) await DB.update('req_items', it.id, { especificacion: inp.value.trim() }); } }); toast('Especificaciones guardadas'); ir('requisas/' + id); };
  if ($('#rqAu')) $('#rqAu').onclick = async e => { await accion(e.target, async () => { await DB.update('requisiciones', id, { estado: 'aprobada', autorizada_por: S.me.id, autorizada_en: new Date().toISOString() }); if (MODO_DEMO) await log('requisiciones', id, 'estado', `Requisa ${r.folio} autorizada por ${S.me.nombre} (excedía la explosión)`); }); toast('Requisa autorizada'); ir('requisas/' + id); };
  if ($('#rqRe')) $('#rqRe').onclick = async () => { const m = await confirmar('Rechazar requisa', 'El residente verá el motivo.', { ok: 'Rechazar', peligro: true, pedir: 'Motivo' }); if (m === null) return; await accion(null, async () => { await DB.update('requisiciones', id, { estado: 'rechazada', motivo_rechazo: m, autorizada_por: S.me.id, autorizada_en: new Date().toISOString() }); if (MODO_DEMO) await log('requisiciones', id, 'estado', `Requisa ${r.folio} rechazada por ${S.me.nombre}`); }); ir('requisas/' + id); };
  if ($('#rqCa')) $('#rqCa').onclick = async () => { if (await confirmar('Cancelar requisa', 'La requisa quedará como rechazada (cancelada).', { ok: 'Cancelar requisa', peligro: true }) === null) return; await accion(null, () => DB.update('requisiciones', id, { estado: 'rechazada', motivo_rechazo: 'Cancelada por ' + S.me.nombre })); ir('requisas/' + id); };
  if ($('#rqOC')) $('#rqOC').onclick = () => { location.hash = 'oc/nueva:' + id; };
}
function imprimirRequisa(r) {
  const items = reqItems(r.id);
  imprimir(`${encabezadoImp('REQUISA DE MATERIALES', r.folio)}
    <table style="margin-bottom:8px"><tr><td><b>Fecha:</b> ${fFecha(r.fecha)}</td><td><b>Solicita:</b> ${esc(r.solicitante || '')}</td><td><b>Frente:</b> ${esc(r.frente || '')}</td><td><b>Se necesita:</b> ${fFecha(r.fecha_requerida)}</td></tr></table>
    <table><tr><th>#</th><th>Clave</th><th>Descripción</th><th>Especificación / marca</th><th>Unidad</th><th>Cantidad</th><th>Entregado</th></tr>
    ${items.map((i, k) => `<tr><td>${k + 1}</td><td>${esc((insumo(i.insumo_id) || {}).clave || '')}</td><td>${esc(i.descripcion)}</td><td>${esc(i.especificacion || '')}</td><td>${esc(i.unidad)}</td><td style="text-align:right">${fCant(i.cantidad)}</td><td style="text-align:right">${fCant(entregadoReq(r.id, i.insumo_id, i.descripcion))}</td></tr>`).join('')}</table>
    ${r.notas ? `<p><b>Notas:</b> ${esc(r.notas)}</p>` : ''}
    <table style="margin-top:40px;border:0"><tr>${['Solicita', 'Autoriza', 'Recibe'].map(t => `<td style="border:0;text-align:center;padding-top:30px;width:33%"><div style="border-top:1px solid #000;margin:0 20px">${t}</div></td>`).join('')}</tr></table>`);
}

// ===== ÓRDENES DE COMPRA =====
const ocItems = id => S.d.oc_items.filter(i => i.oc_id === id);
const ocTotal = id => ocItems(id).reduce((a, i) => a + num(i.cantidad) * num(i.precio_unitario), 0);
function itemOC(o) {
  return `<div class="it" onclick="location.hash='oc/${o.id}'"><div class="grow"><div class="t1">${esc(o.folio)} · ${esc(o.proveedor || 'Sin proveedor')}</div><div class="xs">${fFecha(o.fecha)} · ${ocItems(o.id).length} renglones · ${fMon(ocTotal(o.id))}${o.req_id ? ' · ' + esc((byId('requisiciones', o.req_id) || {}).folio || '') : ''}</div></div>${ocAtrasada(o) ? '<span class="tag bad">Atrasada</span>' : ''}${o.excede ? '<span class="tag bad">Excede · Director</span>' : ''}${tag(EST_OC, o.estado)}</div>`;
}
// ===== TABLA TIPO HOJA (computadora): barra de botones, filtro por columna, periodo, orden, páginas y Excel =====
const esPC = () => window.matchMedia('(min-width: 861px)').matches;
function tablaGrid(el, cfg) {
  S._grid = S._grid || {};
  const st = S._grid[cfg.id] = S._grid[cfg.id] || { f: {}, sort: cfg.sort || null, dir: cfg.dir || -1, page: 1, per: cfg.per || 100, desde: '', hasta: '', sel: null, ms: new Set() };
  const K = r => String(cfg.key(r));
  const val = (c, r) => { const v = c.v(r); return v == null ? '' : v; };
  const txt = (c, r) => { const v = val(c, r); return c.tipo === 'fecha' ? fFecha(v) : String(v); };
  const opciones = c => c.opciones || [...new Set(cfg.rows.map(r => String(val(c, r))).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
  const filtrar = () => {
    let R = cfg.rows;
    if (cfg.fecha && (st.desde || st.hasta)) R = R.filter(r => { const d = String(cfg.fecha(r) || '').slice(0, 10); return (!st.desde || d >= st.desde) && (!st.hasta || d <= st.hasta); });
    cfg.cols.forEach(c => {
      const q = st.f[c.k]; if (!q) return;
      if (c.sel) R = R.filter(r => String(val(c, r)) === q);
      else { const Q = nrmE(q); R = R.filter(r => nrmE(txt(c, r)).includes(Q)); }
    });
    if (st.sort) { const c = cfg.cols.find(x => x.k === st.sort); if (c) R = R.slice().sort((a, b) => { const x = val(c, a), y = val(c, b); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'es', { numeric: true })) * st.dir; }); }
    return R;
  };
  const W = c => c.w ? `style="min-width:${c.w}px;max-width:${Math.round(c.w * 1.6)}px"` : '';
  const N = c => c.tipo === 'mon' || c.tipo === 'num' ? 'n' : '';
  const haySum = cfg.cols.some(c => c.sum);
  el.innerHTML = `${cfg.arriba || ''}
    <div class="gtool" id="${cfg.id}T"></div>
    <div class="gbox">
      <div class="gbar">${cfg.fecha ? `<span class="gper">${ic('clock', 16)} Periodo <input type="date" class="i" id="${cfg.id}D" value="${st.desde}"> a <input type="date" class="i" id="${cfg.id}H" value="${st.hasta}"></span>` : ''}<button class="gbtn" id="${cfg.id}L" data-tip="Quitar filtros">${ic('x', 16)}</button>${cfg.barra || ''}<span class="sp"></span><b class="gtit">${esc(cfg.titulo)}</b></div>
      <div class="gwrap"><table class="g ${cfg.clsTabla || ''}"><thead>
        <tr><th class="gn">${cfg.multi ? `<input type="checkbox" id="${cfg.id}A" title="Seleccionar todos los filtrados">` : '#'}</th>${cfg.cols.map(c => `<th data-s="${c.k}" ${W(c)} class="${N(c)} ${c.thc || ''}">${c.th || esc(c.t)}<span class="gs">${st.sort === c.k ? (st.dir > 0 ? '▲' : '▼') : ''}</span></th>`).join('')}</tr>
        <tr class="gf"><th class="gn"></th>${cfg.cols.map(c => `<th>${c.sel ? `<select data-f="${c.k}"><option value="">TODOS</option>${opciones(c).map(o => `<option ${st.f[c.k] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>` : c.nofiltro ? '' : `<input data-f="${c.k}" value="${esc(st.f[c.k] || '')}">`}</th>`).join('')}</tr>
      </thead><tbody id="${cfg.id}B"></tbody>${haySum ? `<tfoot><tr id="${cfg.id}S"></tr></tfoot>` : ''}</table></div>
      <div class="gfoot"><button class="gbtn xl" id="${cfg.id}X">${ic('down', 16)} Excel</button><span class="sp"></span><span id="${cfg.id}P"></span><span class="sp"></span><span class="xs" id="${cfg.id}V"></span></div>
    </div>`;
  const B = $('#' + cfg.id + 'B');
  const seleccion = () => cfg.multi ? cfg.rows.filter(r => st.ms.has(K(r))) : cfg.rows.filter(r => K(r) === st.sel);
  const pintarTool = () => {
    const sels = seleccion(), r = sels.length === 1 ? sels[0] : null;
    const lista = cfg.toolbar.filter(b => !b.puede || b.puede());
    $('#' + cfg.id + 'T').innerHTML = lista.map((b, k) => { const ok = b.req === 'multi' ? sels.length > 0 && (!b.en || sels.every(b.en)) : !b.req || (r && (!b.en || b.en(r))); return `<button class="gtb ${b.c || ''}" data-k="${k}" aria-label="${esc(b.t)}" data-tip="${esc(b.t)}${b.req && !sels.length ? ' · selecciona un renglón' : ''}" ${ok ? '' : 'disabled'}>${ic(b.ic, 19)}</button>`; }).join('')
      + `<button class="gtb c-xls" id="${cfg.id}XX" aria-label="Excel" data-tip="Descargar a Excel lo filtrado">${ic('xls', 19)}</button>`
      + `<span class="gtsel xs">${sels.length > 1 ? `<b>${sels.length}</b> seleccionados` : r ? 'Seleccionado: <b>' + esc(cfg.nombreSel ? cfg.nombreSel(r) : K(r)) + '</b>' : lista.some(b => b.req) ? 'Da clic en un renglón para activar los botones' + (cfg.multi ? ' (puedes marcar varios)' : '') : ''}</span>`;
    $$('#' + cfg.id + 'T [data-k]').forEach(x => x.onclick = e => lista[+x.dataset.k].fn(r, e.currentTarget, seleccion()));
    $('#' + cfg.id + 'XX').onclick = () => $('#' + cfg.id + 'X').click();
  };
  const pintar = () => {
    const R = filtrar(), n = R.length, pags = Math.max(1, Math.ceil(n / st.per)); st.page = Math.min(Math.max(1, st.page), pags);
    const a = (st.page - 1) * st.per, P = R.slice(a, a + st.per);
    const esSel = r => cfg.multi ? st.ms.has(K(r)) : K(r) === st.sel;
    B.innerHTML = P.length ? P.map((r, i) => `<tr data-id="${esc(K(r))}" class="${esSel(r) ? 'sel' : ''} ${cfg.clase ? cfg.clase(r) : ''}"><td class="gn">${cfg.multi ? `<input type="checkbox" tabindex="-1" ${esSel(r) ? 'checked' : ''}>` : a + i + 1}</td>${cfg.cols.map(c => `<td ${W(c)} class="${N(c)} ${c.cls ? c.cls(r) : ''}" ${c.tip === false ? '' : `title="${esc(c.tip ? c.tip(r) : txt(c, r))}"`}>${c.html ? c.html(r) : c.tipo === 'mon' ? (val(c, r) === '' ? '' : fMon(val(c, r))) : c.tipo === 'num' ? (val(c, r) === '' ? '' : fCant(val(c, r))) : esc(txt(c, r))}</td>`).join('')}</tr>`).join('')
      : `<tr><td class="gn"></td><td colspan="${cfg.cols.length}" class="xs" style="padding:18px">${cfg.vacio || 'Sin renglones con estos filtros.'}</td></tr>`;
    if (haySum) $('#' + cfg.id + 'S').innerHTML = `<td class="gn">Σ</td>` + cfg.cols.map(c => { if (!c.sum) return '<td></td>'; const t = R.reduce((s, r) => s + num(val(c, r)), 0); return `<td class="n" ${W(c)}><b>${c.tipo === 'mon' ? fMon(t) : fCant(t)}</b></td>`; }).join('');
    $('#' + cfg.id + 'P').innerHTML = `<button class="gbtn" data-p="1" ${st.page > 1 ? '' : 'disabled'}>«</button><button class="gbtn" data-p="${st.page - 1}" ${st.page > 1 ? '' : 'disabled'}>‹</button> Página <input class="i gpg" id="${cfg.id}G" value="${st.page}"> de ${pags} <button class="gbtn" data-p="${st.page + 1}" ${st.page < pags ? '' : 'disabled'}>›</button><button class="gbtn" data-p="${pags}" ${st.page < pags ? '' : 'disabled'}>»</button>
      <select class="i gper2" id="${cfg.id}N">${[50, 100, 250, 500, 1000].map(x => `<option ${x === st.per ? 'selected' : ''}>${x}</option>`).join('')}</select>`;
    $('#' + cfg.id + 'V').textContent = n ? `Ver ${a + 1} - ${a + P.length} de ${n}` : 'Sin renglones';
    $$('#' + cfg.id + 'P [data-p]').forEach(x => x.onclick = () => { st.page = +x.dataset.p; pintar(); });
    $('#' + cfg.id + 'G').onchange = e => { st.page = parseInt(e.target.value) || 1; pintar(); };
    $('#' + cfg.id + 'N').onchange = e => { st.per = +e.target.value; st.page = 1; pintar(); };
    $$('tr[data-id]', B).forEach(tr => {
      tr.onclick = e => {
        if (e.target.closest('a,button,select,input:not([tabindex="-1"])')) return;
        const id = tr.dataset.id;
        if (cfg.multi) { st.ms.has(id) ? st.ms.delete(id) : st.ms.add(id); tr.classList.toggle('sel', st.ms.has(id)); const cb = tr.querySelector('td.gn input'); if (cb) cb.checked = st.ms.has(id); }
        else { st.sel = st.sel === id ? null : id; $$('tr.sel', B).forEach(x => x.classList.remove('sel')); if (st.sel) tr.classList.add('sel'); }
        pintarTool();
      };
      tr.ondblclick = () => { const r = cfg.rows.find(x => K(x) === tr.dataset.id); if (r && cfg.abrir) cfg.abrir(r); };
    });
    if (cfg.multi && $('#' + cfg.id + 'A')) $('#' + cfg.id + 'A').checked = R.length > 0 && R.every(r => st.ms.has(K(r)));
    return R;
  };
  $$('[data-f]', el).forEach(i => { const ev = i.tagName === 'SELECT' ? 'onchange' : 'oninput'; i[ev] = () => { st.f[i.dataset.f] = i.value; st.page = 1; pintar(); }; });
  $$('th[data-s]', el).forEach(th => th.onclick = () => { const k = th.dataset.s; if (st.sort === k) st.dir = -st.dir; else { st.sort = k; st.dir = 1; } $$('th[data-s] .gs', el).forEach(s => s.textContent = ''); th.querySelector('.gs').textContent = st.dir > 0 ? '▲' : '▼'; pintar(); });
  if ($('#' + cfg.id + 'D')) { $('#' + cfg.id + 'D').onchange = e => { st.desde = e.target.value; st.page = 1; pintar(); }; $('#' + cfg.id + 'H').onchange = e => { st.hasta = e.target.value; st.page = 1; pintar(); }; }
  if (cfg.multi) $('#' + cfg.id + 'A').onchange = e => { filtrar().forEach(r => e.target.checked ? st.ms.add(K(r)) : st.ms.delete(K(r))); pintar(); pintarTool(); };
  $('#' + cfg.id + 'L').onclick = () => { st.f = {}; st.desde = st.hasta = ''; st.page = 1; tablaGrid(el, cfg); };
  $('#' + cfg.id + 'X').onclick = () => { const R = filtrar(); const cols = cfg.cols.filter(c => !c.noexcel); exportar(cfg.titulo + ' ' + (S.obra ? S.obra.clave : ''), [{ name: cfg.titulo.slice(0, 30), rows: [cols.map(c => c.t), ...R.map(r => cols.map(c => { const v = c.xl ? c.xl(r) : val(c, r); return c.tipo === 'fecha' ? fFecha(v) : v; }))], widths: cols.map(c => Math.max(8, Math.round((c.w || 90) / 7))), money: cols.map((c, k) => c.tipo === 'mon' ? k : -1).filter(k => k >= 0) }]); };
  if (st.sel && !cfg.rows.some(x => K(x) === st.sel)) st.sel = null;
  const vivos = new Set(cfg.rows.map(K)); [...st.ms].forEach(id => { if (!vivos.has(id)) st.ms.delete(id); });
  pintar(); pintarTool();
  if (cfg.alMontar) cfg.alMontar(el);
}

// ----- Requisiciones en tabla -----
function tablaReq(V, todas) {
  const nOC = r => S.d.ordenes_compra.filter(o => o.req_id === r.id && o.estado !== 'cancelada').length;
  const mover = async (r, btn, patch, msg) => { await accion(btn, async () => { await DB.update('requisiciones', r.id, patch); if (MODO_DEMO) await log('requisiciones', r.id, 'estado', `Requisa ${r.folio} ${msg} por ${S.me.nombre}`); }); toast('Requisa ' + msg); ir('requisas'); };
  tablaGrid(V, {
    id: 'gRQ', titulo: 'Requisiciones', rows: todas, key: r => r.id, sort: 'folio', dir: -1, fecha: r => r.fecha,
    nombreSel: r => `${r.folio} · ${r.frente || ''}`, abrir: r => { location.hash = 'requisas/' + r.id; },
    clase: r => r.estado === 'por_autorizar' ? 'gx' : '',
    cols: [
      { k: 'folio', t: 'Folio', w: 85, v: r => r.folio, html: r => `<a href="#requisas/${r.id}">${esc(r.folio)}</a>` },
      { k: 'fecha', t: 'Fecha', w: 85, tipo: 'fecha', v: r => r.fecha },
      { k: 'frente', t: 'Frente / área', w: 190, v: r => r.frente || '' },
      { k: 'sol', t: 'Solicitó', w: 140, v: r => r.solicitante || perfilNombre(r.solicitante_id) },
      { k: 'est', t: 'Status', w: 110, sel: true, v: r => (EST_REQ[r.estado] || [r.estado])[0], html: r => tag(EST_REQ, r.estado) },
      { k: 'pres', t: 'Presupuesto', w: 100, sel: true, v: r => r.excede ? 'Se pasa' : 'Dentro', html: r => r.excede ? '<span class="tag bad">Se pasa</span>' : '<span class="xs">Dentro</span>' },
      { k: 'para', t: 'Para cuándo', w: 90, tipo: 'fecha', v: r => r.fecha_requerida || '' },
      { k: 'mat', t: 'Materiales', w: 70, tipo: 'num', nofiltro: true, v: r => reqItems(r.id).length },
      { k: 'desc', t: 'Material (resumen)', w: 220, v: r => reqItems(r.id).map(i => i.descripcion).join(' · ') },
      { k: 'oc', t: 'OC', w: 50, tipo: 'num', nofiltro: true, v: nOC },
      { k: 'aut', t: 'Autorizó', w: 130, v: r => perfilNombre(r.autorizada_por) },
      { k: 'nota', t: 'Notas / motivo', w: 160, v: r => r.motivo_rechazo || r.notas || '' },
    ],
    toolbar: [
      { ic: 'plus', t: 'Nueva requisa', c: 'c-new', puede: () => can.crearReq(), fn: () => { location.hash = 'requisas/nueva'; } },
      { ic: 'list', t: 'Ver detalle', c: 'c-ver', req: true, fn: r => { location.hash = 'requisas/' + r.id; } },
      { ic: 'thup', t: 'Autorizar requisa', c: 'c-aut', req: true, puede: () => can.autorizarReq(), en: r => r.estado === 'por_autorizar', fn: (r, b) => mover(r, b, { estado: 'aprobada', autorizada_por: S.me.id, autorizada_en: new Date().toISOString() }, 'autorizada') },
      { ic: 'thdn', t: 'Rechazar requisa', c: 'c-rec', req: true, puede: () => can.autorizarReq(), en: r => r.estado === 'por_autorizar', fn: async r => { const m = await confirmar('Rechazar requisa', `${r.folio}. El residente verá el motivo.`, { ok: 'Rechazar', peligro: true, pedir: 'Motivo' }); if (m === null) return; mover(r, null, { estado: 'rechazada', motivo_rechazo: m, autorizada_por: S.me.id, autorizada_en: new Date().toISOString() }, 'rechazada'); } },
      { ic: 'cart', t: 'Generar orden de compra', c: 'c-env', req: true, puede: () => can.crearOC(), en: r => ['pendiente', 'aprobada', 'en_oc'].includes(r.estado) && reqItems(r.id).some(i => num(i.cantidad) - enOCporItem(i.id) > EPS), fn: r => { location.hash = 'oc/nueva:' + r.id; } },
      { ic: 'truck', t: 'Entregar de almacén', c: 'c-rcb', req: true, puede: () => can.almacen(), en: r => ['pendiente', 'aprobada', 'en_oc'].includes(r.estado), fn: r => { location.hash = 'almacen/entregar/' + r.id; } },
      { ic: 'print', t: 'Imprimir / PDF', c: 'c-imp', req: true, fn: r => imprimirRequisa(r) },
      { ic: 'x', t: 'Cancelar requisa', c: 'c-can', req: true, en: r => ['pendiente', 'por_autorizar'].includes(r.estado) && (r.solicitante_id === S.me.id || can.autorizarReq()), fn: async r => { if (await confirmar('Cancelar requisa', `${r.folio} quedará como rechazada (cancelada).`, { ok: 'Cancelar requisa', peligro: true }) === null) return; mover(r, null, { estado: 'rechazada', motivo_rechazo: 'Cancelada por ' + S.me.nombre }, 'cancelada'); } },
    ],
  });
}
// ----- Explosión de insumos en tabla -----
function tablaExplosion(V) {
  const money = can.money();
  const I = p => insumo(p.insumo_id) || {};
  tablaGrid(V, {
    id: 'gEX', titulo: 'Explosión de insumos', rows: S.d.presupuesto, key: p => p.id, sort: 'cap', dir: 1, per: 250,
    vacio: S.d.presupuesto.length ? 'Sin resultados.' : `Esta obra todavía no tiene presupuesto. ${can.importar() ? `<a href="#proyectos/${S.obra.id}">Cárgalo en Proyectos</a>.` : ''}`,
    nombreSel: p => `${I(p).clave} · ${(I(p).descripcion || '').slice(0, 60)}`, abrir: p => verInsumo(p.insumo_id),
    clase: p => bal(p.insumo_id).exc ? 'gx' : '',
    cols: [
      { k: 'cap', t: 'Capítulo', w: 170, sel: true, v: p => p.capitulo || 'SIN CAPÍTULO' },
      { k: 'grp', t: 'Grupo', w: 110, sel: true, v: p => p.partida || 'MATERIALES' },
      { k: 'cla', t: 'Clave', w: 110, v: p => I(p).clave || '' },
      { k: 'des', t: 'Descripción genérica', w: 260, v: p => I(p).descripcion || '' },
      { k: 'uni', t: 'Unidad', w: 55, sel: true, v: p => I(p).unidad || '' },
      { k: 'can', t: 'Explosión', w: 85, tipo: 'num', v: p => r4(num(p.cantidad)) },
    ].concat(money ? [
      { k: 'pu', t: 'Costo unit.', w: 90, tipo: 'mon', v: p => num(p.costo_unitario) },
      { k: 'imp', t: 'Importe', w: 110, tipo: 'mon', sum: true, v: p => r4(num(p.cantidad) * num(p.costo_unitario)) },
    ] : []).concat([
      { k: 'ped', t: 'Pedido', w: 75, tipo: 'num', nofiltro: true, v: p => r4(bal(p.insumo_id).req) },
      { k: 'com', t: 'Comprado', w: 80, tipo: 'num', nofiltro: true, v: p => r4(bal(p.insumo_id).comp) },
      { k: 'av', t: '% comprado', w: 90, nofiltro: true, v: p => { const b = bal(p.insumo_id); return b.pres ? Math.round(b.comp / b.pres * 100) : 0; }, html: p => { const b = bal(p.insumo_id); return barra(b.comp, b.pres); } },
      { k: 'rec', t: 'Recibido', w: 75, tipo: 'num', nofiltro: true, v: p => r4(bal(p.insumo_id).ent) },
      { k: 'exi', t: 'Existencia', w: 80, tipo: 'num', nofiltro: true, v: p => r4(bal(p.insumo_id).exist) },
      { k: 'ala', t: 'Alarma', w: 90, sel: true, v: p => bal(p.insumo_id).exc ? 'Se pasa' : 'OK', html: p => bal(p.insumo_id).exc ? '<span class="tag bad">Se pasa</span>' : '' },
    ]),
    toolbar: [
      { ic: 'plus', t: 'Nueva requisa', c: 'c-new', puede: () => can.crearReq(), fn: () => { location.hash = 'requisas/nueva'; } },
      { ic: 'list', t: 'Ver insumo (pedido, comprado, recibido)', c: 'c-ver', req: true, fn: p => verInsumo(p.insumo_id) },
      { ic: 'up', t: 'Cargar presupuesto (Proyectos)', c: 'c-env', puede: () => can.importar(), fn: () => { location.hash = 'proyectos/' + S.obra.id; } },
    ],
  });
}
// ----- Almacén: inventario y movimientos en tabla -----
function tablaInventario(W, rows) {
  const editar = can.almacen() || can.crearOC();
  const pedir = x => x.min > 0 && x.b.exist < x.min - EPS;
  tablaGrid(W, {
    id: 'gIN', titulo: 'Inventario', rows, key: x => x.i.id, sort: 'des', dir: 1, per: 250,
    nombreSel: x => `${x.i.clave} · ${(x.i.descripcion || '').slice(0, 60)}`, abrir: x => verInsumo(x.i.id), clase: x => pedir(x) ? 'gx' : '',
    cols: [
      { k: 'cla', t: 'Clave', w: 110, v: x => x.i.clave || '' },
      { k: 'des', t: 'Insumo', w: 280, v: x => x.i.descripcion || '' },
      { k: 'fam', t: 'Familia', w: 120, sel: true, v: x => x.i.familia || '' },
      { k: 'uni', t: 'Unidad', w: 60, sel: true, v: x => x.i.unidad || '' },
      { k: 'ent', t: 'Recibido', w: 85, tipo: 'num', nofiltro: true, v: x => r4(x.b.ent) },
      { k: 'sal', t: 'Consumido', w: 85, tipo: 'num', nofiltro: true, v: x => r4(x.b.sal) },
      { k: 'exi', t: 'Existencia', w: 85, tipo: 'num', nofiltro: true, v: x => r4(x.b.exist), html: x => `<b>${fCant(x.b.exist)}</b>` },
      { k: 'min', t: 'Mínimo', w: 70, tipo: 'num', nofiltro: true, v: x => x.min || '' },
      { k: 'ped', t: 'Hay que pedir', w: 95, sel: true, v: x => pedir(x) ? 'SÍ' : 'NO', html: x => pedir(x) ? '<span class="tag bad">Pedir</span>' : '' },
    ],
    toolbar: [
      { ic: 'box', t: 'Inventario inicial', c: 'c-new', puede: () => can.almacen(), fn: () => { location.hash = 'almacen/inventario/inicial'; } },
      { ic: 'list', t: 'Ver insumo', c: 'c-ver', req: true, fn: x => verInsumo(x.i.id) },
      { ic: 'edit', t: 'Poner existencia mínima', c: 'c-edi', req: true, puede: () => editar, fn: async x => { const v = await confirmar('Existencia mínima', `${esc(x.i.descripcion)} (${esc(x.i.unidad)}). Actual: ${x.min || 'sin mínimo'}.`, { ok: 'Guardar', pedir: 'Mínimo' }); if (v === null) return; await guardarMinimo(x.i.id, v); ir('almacen/inventario'); } },
      { ic: 'plus', t: 'Mínimo de otro insumo', c: 'c-env', puede: () => editar, fn: () => minimoOtroInsumo() },
    ],
  });
}
function tablaMovimientos(W) {
  const tipoN = m => (MOV[m.tipo] || { n: m.tipo }).n;
  tablaGrid(W, {
    id: 'gMV', titulo: 'Movimientos de almacén', rows: S.d.movimientos, key: m => m.id, sort: 'fecha', dir: -1, fecha: m => m.fecha,
    nombreSel: m => `${m.folio} · ${tipoN(m)}`, abrir: m => { location.hash = 'almacen/movimientos/' + m.id; },
    cols: [
      { k: 'folio', t: 'Folio', w: 90, v: m => m.folio, html: m => `<a href="#almacen/movimientos/${m.id}">${esc(m.folio)}</a>` },
      { k: 'fecha', t: 'Fecha', w: 85, tipo: 'fecha', v: m => m.fecha },
      { k: 'es', t: 'Entrada / salida', w: 100, sel: true, v: m => ((MOV[m.tipo] || {}).s || 0) > 0 ? 'Entrada' : 'Salida' },
      { k: 'tipo', t: 'Tipo', w: 150, sel: true, v: tipoN, html: m => movTag(m) },
      { k: 'ref', t: 'Referencia', w: 170, v: m => movRef(m) || '' },
      { k: 'per', t: 'Persona', w: 150, v: m => m.persona || '' },
      { k: 'reg', t: 'Registró', w: 140, v: m => perfilNombre(m.usuario) },
      { k: 'ren', t: 'Renglones', w: 70, tipo: 'num', nofiltro: true, v: m => movItems(m.id).length },
      { k: 'pase', t: 'Pase', w: 85, v: m => m.pase_folio || '' },
      { k: 'rem', t: 'Factura / remisión', w: 120, v: m => m.remision || '' },
      { k: 'est', t: 'Estado', w: 95, sel: true, v: m => m.estado === 'en_transito' ? 'En tránsito' : 'Aplicado' },
    ],
    toolbar: [
      { ic: 'truck', t: 'Recibir material', c: 'c-new', puede: () => can.almacen(), fn: () => { location.hash = 'almacen/recibir'; } },
      { ic: 'send', t: 'Entregar material', c: 'c-env', puede: () => can.almacen(), fn: () => { location.hash = 'almacen/entregar'; } },
      { ic: 'list', t: 'Ver detalle / imprimir vale', c: 'c-ver', req: true, fn: m => { location.hash = 'almacen/movimientos/' + m.id; } },
    ],
  });
}
// ----- Estimaciones en tabla -----
function tablaEstimaciones(el, L, puede, hay) {
  tablaGrid(el, {
    id: 'gES', titulo: 'Estimaciones', rows: L, key: e => e.id, sort: 'num', dir: -1, fecha: e => e.fecha,
    nombreSel: e => `Estimación ${e.nombre || e.numero}`, abrir: e => { location.hash = 'estimaciones/e:' + e.id; },
    cols: [
      { k: 'num', t: 'Nº', w: 55, v: e => num(e.numero), html: e => `<a href="#estimaciones/e:${e.id}"><b>${esc(e.nombre || e.numero)}</b></a>` },
      { k: 'tipo', t: 'Tipo', w: 110, sel: true, v: e => e.tipo || '' },
      { k: 'ini', t: 'Del', w: 85, tipo: 'fecha', v: e => e.periodo_ini || '' },
      { k: 'fin', t: 'Al', w: 85, tipo: 'fecha', v: e => e.periodo_fin || '' },
      { k: 'fecha', t: 'Fecha', w: 85, tipo: 'fecha', v: e => e.fecha || '' },
      { k: 'est', t: 'Estado', w: 105, sel: true, v: e => (EST_EST[e.estado] || [e.estado])[0], html: e => tag(EST_EST, e.estado) },
      { k: 'mon', t: 'Monto', w: 115, tipo: 'mon', sum: true, v: e => r4(importesEst(e).monto) },
      { k: 'amo', t: 'Amort. anticipo', w: 105, tipo: 'mon', sum: true, v: e => r4(importesEst(e).amort) },
      { k: 'neto', t: 'Importe neto', w: 115, tipo: 'mon', sum: true, v: e => r4(importesEst(e).neto) },
      { k: 'tot', t: 'Total a cobrar', w: 120, tipo: 'mon', sum: true, v: e => r4(importesEst(e).total) },
    ],
    toolbar: [
      { ic: 'plus', t: 'Nueva estimación', c: 'c-new', puede: () => puede && hay, fn: () => nuevaEst() },
      { ic: 'up', t: 'Cargar estimación de Excel', c: 'c-env', puede: () => puede, fn: () => importarEstimacion($('#esImp')) },
      { ic: 'list', t: 'Ver / capturar estimación', c: 'c-ver', req: true, fn: e => { location.hash = 'estimaciones/e:' + e.id; } },
      { ic: 'report', t: 'Excel de la estimación (carátula y generadores)', c: 'c-edi', req: true, fn: e => exportarEst(e) },
      { ic: 'print', t: 'Imprimir / PDF', c: 'c-imp', req: true, fn: e => imprimirEst(e) },
    ],
  });
}
// ----- Trabajadores en tabla (se pueden marcar varios para asignar) -----
function tablaTrabajadores(el, L) {
  const ed = perm('editar_personal');
  tablaGrid(el, {
    id: 'gTR', titulo: 'Trabajadores', rows: L, key: t => t.id, sort: 'no', dir: 1, per: 250, multi: ed,
    nombreSel: t => `${t.no_empleado} · ${t.nombre}`, abrir: t => fichaTrabajador(t.id),
    cols: [
      { k: 'no', t: 'No.', w: 60, v: t => num(t.no_empleado) || t.no_empleado },
      { k: 'nom', t: 'Nombre', w: 230, v: t => t.nombre || '', html: t => `<b>${esc(t.nombre)}</b>` },
      { k: 'ofi', t: 'Oficio', w: 130, sel: true, v: t => t.puesto || '' },
      { k: 'cat', t: 'Categoría', w: 110, sel: true, v: t => t.categoria || '' },
      { k: 'aju', t: 'Ajustero', w: 140, sel: true, v: t => t.es_ajustero ? '(ES AJUSTERO)' : (t.ajustero || '') },
      { k: 'con', t: 'Contrato', w: 100, sel: true, v: t => { const o = S.d.obras.find(x => x.id === t.obra_id); return o ? (o.contrato || o.clave) : 'SIN ASIGNAR'; } },
      { k: 'hor', t: 'Horario', w: 80, sel: true, v: t => t.horario || '' },
      { k: 'sup', t: 'Supervisor', w: 140, sel: true, v: t => perfilNombre(t.supervisor_id) },
      { k: 'est', t: 'Estado', w: 80, sel: true, v: t => t.estatus === 'baja' ? 'Baja' : 'Activo', html: t => t.estatus === 'baja' ? '<span class="tag bad">Baja</span>' : '<span class="tag ok">Activo</span>' },
    ],
    toolbar: [
      { ic: 'list', t: 'Ver ficha del trabajador', c: 'c-ver', req: true, fn: t => fichaTrabajador(t.id) },
      { ic: 'users', t: 'Asignar contrato, horario y supervisor a los marcados', c: 'c-edi', req: 'multi', puede: () => ed, fn: (t, b, sels) => asignarTrabajadores(sels.map(x => x.id), () => { S._grid.gTR.ms.clear(); ir('personal/lista'); }) },
    ],
  });
}
// ----- Nómina en tabla -----
function gridNomina(el, D, sueldo) {
  const v = x => x === 1 ? '1' : x === 0 ? '' : String(x);
  tablaGrid(el, {
    id: 'gNO', titulo: 'Nómina', rows: D.filas, key: f => String(f.no), sort: 'no', dir: 1, per: 1000, clsTabla: 'nom',
    nombreSel: f => `${f.no} · ${f.nombre}`, abrir: f => { const t = (S.d.trabajadores || []).find(x => String(x.no_empleado) === String(f.no)); if (t) fichaTrabajador(t.id); },
    cols: [
      { k: 'no', t: 'No.', w: 55, v: f => num(f.no) || f.no },
      { k: 'nom', t: 'Nombre', w: 210, v: f => f.nombre || '', html: f => `<b>${esc(f.nombre)}</b>${f.estatus === 'baja' ? ' <span class="tag bad">BAJA</span>' : ''}` },
      { k: 'pue', t: 'Puesto', w: 110, sel: true, v: f => f.puesto || '' },
      { k: 'aju', t: 'Ajustero', w: 120, sel: true, v: f => f.ajustero || f.empresa || '' },
    ].concat(D.dias.map((d, k) => ({ k: 'd' + k, t: d, th: `${diaSem(d).slice(0, 2)}<br>${d.slice(8)}`, thc: 'c', w: 34, nofiltro: true, tip: false, v: f => f.d[k] || 0,
        cls: f => `c ${f.d[k] === 1 ? 'd1' : f.d[k] > 0 ? 'dh' : ''} ${f.rt && f.rt[k] ? 'dt' : ''}`,
        html: f => `${v(f.d[k])}${f.rt && f.rt[k] ? '<i>⏰</i>' : ''}${f.he[k] ? `<sup>+${f.he[k]}</sup>` : ''}`, xl: f => f.d[k] || '' })))
    .concat([
      { k: 'dias', t: 'Días', w: 55, tipo: 'num', sum: true, nofiltro: true, v: f => f.dias, html: f => `<b>${fCant(f.dias)}</b>` },
      { k: 'he', t: 'HE', w: 50, tipo: 'num', sum: true, nofiltro: true, v: f => f.heT || 0 },
      { k: 'fal', t: 'Faltas', w: 55, tipo: 'num', sum: true, nofiltro: true, v: f => f.faltas || 0 },
    ]).concat(sueldo ? [
      { k: 'sd', t: 'Salario', w: 90, tipo: 'mon', nofiltro: true, v: f => f.sd != null ? f.sd : '' },
      { k: 'id', t: 'Importe días', w: 105, tipo: 'mon', sum: true, nofiltro: true, v: f => f.impDias != null ? f.impDias : '' },
      { k: 'ih', t: 'Importe HE', w: 95, tipo: 'mon', sum: true, nofiltro: true, v: f => f.impHE != null ? f.impHE : '' },
    ] : []),
    toolbar: [
      { ic: 'list', t: 'Ver ficha del trabajador', c: 'c-ver', req: true, fn: f => { const t = (S.d.trabajadores || []).find(x => String(x.no_empleado) === String(f.no)); if (t) fichaTrabajador(t.id); else toast('No encontré al trabajador'); } },
    ],
  });
}

// ----- Órdenes de compra en tabla -----
async function cambiarOC(o, btn, patch, msg, volver) {
  const items = ocItems(o.id);
  await accion(btn, async () => {
    if (patch.estado === 'autorizada' && !can.autorizarOC({ ...o, excede: revisarOC(items, o.id).excede })) throw new Error('Esta OC se pasa del presupuesto: solo el director la puede autorizar');
    if (MODO_DEMO && ['por_autorizar', 'autorizada'].includes(patch.estado)) { const ex = revisarOC(items, o.id).excede; patch.excede = ex; patch.nivel_requerido = ex ? 'director' : 'gerente'; }
    await DB.update('ordenes_compra', o.id, patch);
    if (MODO_DEMO) await log('ordenes_compra', o.id, 'estado', `OC ${o.folio} ${msg} por ${S.me.nombre}`);
  });
  toast('OC ' + msg); ir(volver || 'oc/' + o.id);
}
const entregaOC = o => ({ autorizada: 'Pendiente de entrega', recibida_parcial: 'Entrega parcial', recibida: 'Entregada' })[o.estado] || '—';
const facturaOC = o => (S.d.adjuntos || []).some(a => a.oc_id === o.id && a.tipo === 'factura') ? 'Con factura' : 'Sin factura';
function tablaOC(V, porReq) {
  const todas = S.d.ordenes_compra.slice();
  const rq = o => byId('requisiciones', o.req_id) || {};
  tablaGrid(V, {
    id: 'gOC', titulo: 'Órdenes de compra', rows: todas, key: o => o.id, nombreSel: o => `${o.folio} · ${o.proveedor || ''} · ${fMon(ocTotal(o.id))}`, sort: 'folio', dir: -1, fecha: o => o.fecha,
    arriba: `<div class="tabs"><button class="on">Órdenes de compra</button><button onclick="location.hash='oc/proveedores'">Proveedores</button></div>${can.crearOC() && porReq.length ? `<div class="alert info" style="margin-bottom:10px">Hay <b>${porReq.length}</b> requisas listas para comprar: usa <b>Nueva desde requisa</b>.</div>` : ''}`,
    abrir: o => { location.hash = 'oc/' + o.id; },
    clase: o => o.excede && o.estado === 'por_autorizar' ? 'gx' : '',
    cols: [
      { k: 'folio', t: '# OC', w: 80, v: o => o.folio, html: o => `<a href="#oc/${o.id}">${esc(o.folio)}</a>` },
      { k: 'fecha', t: 'Fecha OC', w: 85, tipo: 'fecha', v: o => o.fecha },
      { k: 'prov', t: 'Proveedor', w: 170, v: o => o.proveedor || '' },
      { k: 'req', t: 'Requisa', w: 85, v: o => rq(o).folio || 'DIRECTA' },
      { k: 'frente', t: 'Frente / área', w: 120, v: o => rq(o).frente || '' },
      { k: 'est', t: 'Status OC', w: 110, sel: true, v: o => (EST_OC[o.estado] || [o.estado])[0], html: o => tag(EST_OC, o.estado) },
      { k: 'ent', t: 'Status entrega', w: 130, sel: true, v: entregaOC },
      { k: 'fac', t: 'Factura', w: 95, sel: true, v: facturaOC },
      { k: 'pres', t: 'Presupuesto', w: 105, sel: true, v: o => o.excede ? 'Se pasa' : 'Dentro', html: o => o.excede ? '<span class="tag bad">Se pasa</span>' : '<span class="xs">Dentro</span>' },
      { k: 'elab', t: 'Elaboró', w: 120, v: o => perfilNombre(o.creada_por) },
      { k: 'aut', t: 'Autorizó', w: 120, v: o => o.estado === 'rechazada' ? '' : perfilNombre(o.autorizada_por) },
      { k: 'fent', t: 'Fecha entrega', w: 95, tipo: 'fecha', v: o => o.fecha_entrega || '', html: o => `${fFecha(o.fecha_entrega)}${ocAtrasada(o) ? ' <span class="tag bad">Atrasada</span>' : ''}` },
      { k: 'cond', t: 'Condiciones', w: 140, v: o => o.condiciones || '' },
      { k: 'ren', t: 'Renglones', w: 70, tipo: 'num', nofiltro: true, v: o => ocItems(o.id).length },
      { k: 'imp', t: 'Importe', w: 110, tipo: 'mon', v: o => r4(ocTotal(o.id)) },
    ],
    toolbar: [
      { ic: 'plus', t: 'Nueva OC desde requisa', c: 'c-new', puede: () => can.crearOC(), fn: () => { if (!porReq.length) return toast('No hay requisas listas para comprar'); modal(`<h3 class="mh">Nueva orden de compra</h3><div class="sm" style="margin-bottom:8px">Elige la requisa a comprar:</div><div class="list">${porReq.slice().reverse().map(r => `<div class="it" onclick="location.hash='oc/nueva:${r.id}'"><div class="grow"><div class="t1">${esc(r.folio)} · ${esc(r.frente || '')}</div><div class="xs">${fFecha(r.fecha || r.creada)}</div></div></div>`).join('')}</div>`, (b, close) => b.querySelectorAll('.it').forEach(x => x.addEventListener('click', close))); } },
      { ic: 'list', t: 'Ver detalle', c: 'c-ver', req: true, fn: o => { location.hash = 'oc/' + o.id; } },
      { ic: 'thup', t: 'Autorizar OC', c: 'c-aut', req: true, puede: () => can.algunaAutOC(), en: o => o.estado === 'por_autorizar' && can.autorizarOC(o), fn: (o, b) => cambiarOC(o, b, { estado: 'autorizada', autorizada_por: S.me.id, autorizada_en: new Date().toISOString() }, 'autorizada', 'oc') },
      { ic: 'thdn', t: 'Rechazar OC', c: 'c-rec', req: true, puede: () => can.algunaAutOC(), en: o => o.estado === 'por_autorizar' && can.autorizarOC(o), fn: async o => { const m = await confirmar('Rechazar orden de compra', `OC ${o.folio}. Compras podrá corregirla y volver a enviarla.`, { ok: 'Rechazar', peligro: true, pedir: 'Motivo' }); if (m === null) return; cambiarOC(o, null, { estado: 'rechazada', motivo_rechazo: m, autorizada_por: S.me.id, autorizada_en: new Date().toISOString() }, 'rechazada', 'oc'); } },
      { ic: 'send', t: 'Enviar a autorización', c: 'c-env', req: true, puede: () => can.crearOC(), en: o => ['borrador', 'rechazada'].includes(o.estado), fn: (o, b) => cambiarOC(o, b, { estado: 'por_autorizar', motivo_rechazo: null }, 'enviada a autorización', 'oc') },
      { ic: 'edit', t: 'Editar OC', c: 'c-edi', req: true, puede: () => can.crearOC(), en: o => ['borrador', 'rechazada'].includes(o.estado), fn: o => { location.hash = 'oc/editar:' + o.id; } },
      { ic: 'truck', t: 'Recibir material', c: 'c-rcb', req: true, puede: () => can.almacen(), en: o => ['autorizada', 'recibida_parcial'].includes(o.estado), fn: o => { location.hash = 'almacen/recibir/' + o.id; } },
      { ic: 'print', t: 'Imprimir / PDF', c: 'c-imp', req: true, fn: o => imprimirOC(o) },
      { ic: 'x', t: 'Cancelar OC', c: 'c-can', req: true, puede: () => can.crearOC(), en: o => ['borrador', 'por_autorizar', 'rechazada'].includes(o.estado), fn: async o => { if (await confirmar('Cancelar orden de compra', `OC ${o.folio}: queda cancelada y sus cantidades vuelven a quedar pendientes en la requisa.`, { ok: 'Cancelar OC', peligro: true }) === null) return; cambiarOC(o, null, { estado: 'cancelada' }, 'cancelada', 'oc'); } },
    ],
  });
}

// ----- Menú lateral por grupos (computadora) -----
const NAV_GRUPOS = [
  { t: 'Inicio', ic: 'home', m: ['inicio'] },
  { t: 'Proyectos', ic: 'building', m: ['proyectos', 'explosion', 'balance', 'catalogo'] },
  { t: 'Requisiciones', ic: 'clip', m: ['requisas'] },
  { t: 'Órdenes de compra', ic: 'cart', m: ['oc', { h: 'oc/proveedores', t: 'Proveedores', base: 'oc' }] },
  { t: 'Inventarios', ic: 'box', m: ['almacen'] },
  { t: 'Estimaciones', ic: 'calc', m: ['estimaciones'] },
  { t: 'Personal y prenómina', ic: 'badge', m: ['asistencia', 'personal', 'horas', 'nomina'] },
  { t: 'Reportes', ic: 'report', m: ['reportes'] },
  { t: 'Usuarios y permisos', ic: 'users', m: ['usuarios'] },
];
function navGrupos(mods, c) {
  S._navAb = S._navAb || {};
  const ruta = S.ruta + (S.sub ? '/' + S.sub : '');
  return NAV_GRUPOS.map((g, gi) => {
    const items = g.m.map(x => typeof x === 'string' ? (mods.includes(x) ? { h: x, t: MODS[x].t, ic: MODS[x].ic, cnt: c[x] } : null) : (mods.includes(x.base) ? { ...x, ic: x.ic || MODS[x.base].ic } : null)).filter(Boolean);
    if (!items.length) return '';
    const activo = it => it.h.includes('/') ? ruta.startsWith(it.h) : (S.ruta === it.h && !(it.h === 'oc' && ruta.startsWith('oc/proveedores')));
    const cnt = items.reduce((a, it) => a + (it.cnt || 0), 0);
    if (items.length === 1 && items[0].h === g.m[0]) { const it = items[0]; return `<a href="#${it.h}" class="${activo(it) ? 'on' : ''}">${ic(g.ic)}<span>${g.t}</span>${cnt ? `<span class="cnt">${cnt}</span>` : ''}</a>`; }
    const dentro = items.some(activo), ab = S._navAb[gi] ?? dentro;
    return `<div class="ng ${ab ? 'ab' : ''} ${dentro ? 'dentro' : ''}"><button type="button" class="ngh" data-g="${gi}">${ic(g.ic)}<span>${g.t}</span>${cnt && !ab ? `<span class="cnt">${cnt}</span>` : ''}<svg class="chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg></button>
      <div class="ngs">${items.map(it => `<a href="#${it.h}" class="${activo(it) ? 'on' : ''}"><span>${esc(it.t)}</span>${it.cnt ? `<span class="cnt">${it.cnt}</span>` : ''}</a>`).join('')}</div></div>`;
  }).join('');
}
VIEWS.oc = (V, sub) => {
  if (sub && sub.startsWith('nueva:')) return formOC(V, null, sub.slice(6));
  if (sub && sub.startsWith('editar:')) return formOC(V, sub.slice(7));
  if (sub === 'proveedores') { V.innerHTML = `<div class="tabs"><button onclick="location.hash='oc'">Órdenes de compra</button><button class="on">Proveedores</button></div><div id="pvV"></div>`; return vistaProveedores($('#pvV')); }
  if (sub) return detalleOC(V, sub);
  const todas = S.d.ordenes_compra.slice().reverse();
  const F = [['', 'Todas'], ['por_autorizar', 'Por autorizar'], ['borrador', 'Borradores'], ['autorizada', 'Autorizadas'], ['recibida_parcial', 'Recibidas parcial'], ['recibida', 'Recibidas'], ['rechazada', 'Rechazadas']];
  let f = S._fOC ?? (can.algunaAutOC() ? 'por_autorizar' : '');
  const porReq = S.d.requisiciones.filter(r => ['pendiente', 'aprobada', 'en_oc'].includes(r.estado) && reqItems(r.id).some(i => num(i.cantidad) - enOCporItem(i.id) > EPS));
  if (esPC()) return tablaOC(V, porReq);
  V.innerHTML = `<div class="tabs"><button class="on">Órdenes de compra</button><button onclick="location.hash='oc/proveedores'">Proveedores</button></div>${can.crearOC() && porReq.length ? `<div class="card"><h2>Requisas listas para comprar <span class="tag br">${porReq.length}</span></h2><div class="list">${porReq.slice().reverse().map(r => `<div class="it" onclick="location.hash='oc/nueva:${r.id}'"><div class="grow"><div class="t1">${esc(r.folio)} · ${esc(r.frente || '')}</div><div class="xs">${fFecha(r.fecha)} · ${esc(r.solicitante || '')} · ${reqItems(r.id).length} materiales</div></div><span class="btn sm p">Generar OC</span></div>`).join('')}</div></div>` : ''}
    <div class="tabs" id="ocT">${F.map(([k, t]) => `<button data-f="${k}" class="${k === f ? 'on' : ''}">${t} <span class="xs">${k ? todas.filter(o => o.estado === k).length : todas.length}</span></button>`).join('')}</div><div class="card" style="padding:0" id="ocL"></div>`;
  const pintar = () => { const rows = todas.filter(o => !f || o.estado === f); $('#ocL').innerHTML = rows.length ? `<div class="list">${rows.map(itemOC).join('')}</div>` : '<div class="empty">No hay órdenes de compra aquí.</div>'; };
  $$('#ocT button').forEach(b => b.onclick = () => { f = S._fOC = b.dataset.f; $$('#ocT button').forEach(x => x.classList.toggle('on', x === b)); pintar(); });
  pintar();
};
function formOC(V, ocId, reqId) {
  if (!can.crearOC()) { V.innerHTML = '<div class="alert bad">Tu puesto no genera órdenes de compra.</div>'; return; }
  const oc = ocId ? byId('ordenes_compra', ocId) : null;
  const req = byId('requisiciones', oc ? oc.req_id : reqId);
  let L;
  if (oc) L = ocItems(oc.id).map(i => ({ ...i }));
  else L = reqItems(req.id).map(i => ({ req_item_id: i.id, insumo_id: i.insumo_id, descripcion: i.descripcion, unidad: i.unidad, marca: i.especificacion || '', cantidad: r4(num(i.cantidad) - enOCporItem(i.id)), precio_unitario: i.insumo_id ? Math.round(bal(i.insumo_id).pu_pres * 100) / 100 : 0, _sel: true })).filter(l => l.cantidad > EPS);
  L.forEach(l => { if (l._sel === undefined) l._sel = true; });
  V.innerHTML = `<div class="row" style="margin-bottom:10px"><a class="btn sm" href="#${oc ? 'oc/' + oc.id : 'requisas/' + (req ? req.id : '')}">← Volver</a></div>
    <div class="card"><h2>${oc ? 'Editar ' + esc(oc.folio) : `Nueva orden de compra <span class="tag info" title="El sistema le pone el número consecutivo de la obra al guardarla">Folio automático · ${esc(sigFolio('OC', S.d.ordenes_compra))}</span>`}${req ? ` <span class="tag info">de ${esc(req.folio)}</span>` : ''}</h2><div class="grid g3 st">
      <label class="f">Proveedor<div class="row" style="flex-wrap:nowrap;margin-top:6px"><input class="i" id="ocPr" value="${esc(oc ? oc.proveedor || '' : '')}" list="provs"><button class="btn sm" type="button" id="ocNP" title="Nuevo proveedor">${ic('plus', 16)}</button></div></label>
      <label class="f">Fecha<input class="i" type="date" id="ocFe" value="${oc ? oc.fecha : hoyISO()}"></label>
      <label class="f">Fecha de entrega comprometida<input class="i" type="date" id="ocFE" value="${esc(oc ? oc.fecha_entrega || '' : '')}"></label>
      <label class="f" style="grid-column:span 2">Condiciones (pago / entrega)<input class="i" id="ocCo" value="${esc(oc ? oc.condiciones || '' : '')}" placeholder="Crédito 30 días · entrega en obra"></label>
      <div class="f">Cotizaciones<div class="row" style="margin-top:6px"><button class="btn" type="button" id="ocCC">${ic('cart', 16)} Comparar proveedores</button><span class="xs" id="ocCCs"></span></div></div></div>
      <datalist id="provs">${[...new Set((S.d.proveedores || []).map(p => p.nombre).concat(S.d.ordenes_compra.map(o => o.proveedor)).filter(Boolean))].map(p => `<option>${esc(p)}</option>`).join('')}</datalist></div>
    <div class="card"><h2>Renglones y precios<span class="sp"></span><span class="xs">El precio inicial es el costo del presupuesto; cámbialo por el precio real del proveedor.</span></h2><div id="ocLn"></div><div id="ocRes"></div></div>
    <div class="row"><span class="sp"></span><button class="btn" id="ocBo">Guardar borrador</button><button class="btn p" id="ocEn">Enviar a autorización</button></div>`;
  let COT = oc ? (S.d.cotizaciones || []).filter(c => c.oc_id === oc.id) : (S.d.cotizaciones || []).filter(c => req && c.req_id === req.id && !c.oc_id);
  const pintarCot = () => { const e = COT.filter(c => c.proveedor); $('#ocCCs').textContent = e.length ? `${e.length} cotizaciones${e.some(c => c.elegida) ? ' · elegida: ' + e.find(c => c.elegida).proveedor : ''}` : ''; };
  const activos = () => L.filter(l => l._sel && num(l.cantidad) > 0);
  const pintar = () => {
    if (!$('#ocLn')) return;
    const rv = revisarOC(activos(), oc && oc.id); let k2 = 0;
    $('#ocLn').innerHTML = L.map((l, k) => {
      const lr = l._sel && num(l.cantidad) > 0 ? rv.lineas[k2++] : null; const x = lr && (lr.exC || lr.exI);
      return `<div class="line ${x ? 'xbad' : ''}"><div class="row"><label class="row ld" style="gap:6px;flex:1;min-width:200px"><input type="checkbox" data-s="${k}" ${l._sel ? 'checked' : ''}><div><div style="font-weight:600">${esc(l.descripcion)}</div><div class="xs">${l.insumo_id ? `<span class="mono">${esc((insumo(l.insumo_id) || {}).clave)}</span>` : 'fuera de catálogo'}</div></div></label>
        <input class="i" style="width:170px" data-m="${k}" value="${esc(l.marca || '')}" placeholder="Marca">
        <input class="i num" style="width:90px" inputmode="decimal" data-c="${k}" value="${esc(l.cantidad)}"><span class="sm" style="width:40px">${esc(l.unidad)}</span>
        <input class="i num" style="width:120px" inputmode="decimal" data-p="${k}" value="${esc(l.precio_unitario)}" title="Precio unitario">
        <div class="n" style="width:120px;text-align:right;font-weight:600">${fMon(num(l.cantidad) * num(l.precio_unitario))}</div></div>
        ${l.insumo_id && historialPrecios(l.insumo_id).length ? (() => { const H = historialPrecios(l.insumo_id); const min = H.reduce((a, h) => h.precio < a.precio ? h : a, H[0]); return `<div class="xs hp">Último precio ${fMon(H[0].precio)} (${esc(H[0].proveedor || '')}, ${fFecha(H[0].fecha)}) · más bajo ${fMon(min.precio)} (${esc(min.proveedor || '')})${num(l.precio_unitario) > H[0].precio + 0.005 ? ' · <b style="color:var(--warn)">más caro que la última compra</b>' : ''}</div>`; })() : ''}
        ${lr ? `<div class="xs" style="margin-top:6px;${x ? 'color:var(--bad)' : ''}">${lr.fuera ? '⚠ No está en la explosión de insumos de la obra.' : `Explosión ${fCant(lr.pres)} · comprado antes ${fCant(lr.prevC)} · con esta OC ${fCant(lr.totC)}${lr.exC ? ` · <b>se pasa ${fCant(lr.difC)} ${esc(l.unidad)}</b>` : ''} · importe con esta OC ${fMon(lr.totI)} de ${fMon(lr.impPres)}${lr.exI ? ` · <b>se pasa ${fMon(lr.difI)}</b>` : ''}`}</div>` : ''}</div>`;
    }).join('') || '<div class="empty">No hay renglones pendientes de comprar.</div>';
    const tot = activos().reduce((a, l) => a + num(l.cantidad) * num(l.precio_unitario), 0);
    $('#ocRes').innerHTML = `<div class="row" style="margin-top:10px;font-size:17px"><span class="sp"></span>Total OC: <b>${fMon(tot)}</b></div>` + (rv.excede ? `<div class="alert bad fx" style="margin-top:10px">${ic('alert')} <div><b>ALARMA: esta orden se pasa de la explosión de insumos.</b><br>Al enviarla solo la puede autorizar el <b>DIRECTOR</b>.</div></div>` : activos().length ? `<div class="alert ok" style="margin-top:10px">Dentro del presupuesto. La puede autorizar el gerente o el director.</div>` : '');
    $$('#ocLn [data-s]').forEach(i => i.onchange = () => { L[+i.dataset.s]._sel = i.checked; setTimeout(pintar); });
    $$('#ocLn [data-m]').forEach(i => i.onchange = () => { L[+i.dataset.m].marca = i.value; });
    $$('#ocLn [data-c]').forEach(i => i.onchange = () => { L[+i.dataset.c].cantidad = i.value; setTimeout(pintar); });
    $$('#ocLn [data-p]').forEach(i => i.onchange = () => { L[+i.dataset.p].precio_unitario = i.value; setTimeout(pintar); });
  };
  pintar(); pintarCot();
  $('#ocNP').onclick = () => editarProveedor(null, p => { S.d.proveedores = S.d.proveedores || []; if (!S.d.proveedores.some(x => x.id === p.id)) S.d.proveedores.push(p); $('#ocPr').value = p.nombre; $('#provs').insertAdjacentHTML('beforeend', `<option>${esc(p.nombre)}</option>`); if (p.condiciones && !$('#ocCo').value) $('#ocCo').value = p.condiciones; });
  $('#ocPr').onchange = () => { const p = (S.d.proveedores || []).find(x => x.nombre === $('#ocPr').value.trim().toUpperCase()); if (p && p.condiciones && !$('#ocCo').value) $('#ocCo').value = p.condiciones; };
  $('#ocCC').onclick = () => { const A = activos(); if (!A.length) return toast('No hay renglones'); compararCotizaciones(A, COT, (C, j, precio) => { COT = C; if (j >= 0) { A.forEach((l, k) => { const p = precio(k); if (p > 0) l.precio_unitario = p; }); $('#ocPr').value = C[j].proveedor; if (C[j].condiciones) $('#ocCo').value = C[j].condiciones; if (C[j].dias_entrega) { const d = new Date(); d.setDate(d.getDate() + num(C[j].dias_entrega)); $('#ocFE').value = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); } toast('Se usaron los precios de ' + C[j].proveedor); } pintar(); pintarCot(); }); };
  const guardar = async (btn, enviar) => {
    const A = activos(); if (!A.length) return toast('No hay renglones seleccionados');
    if (!$('#ocPr').value.trim()) return toast('Pon el proveedor');
    if (enviar && A.some(l => !(num(l.precio_unitario) > 0))) return toast('Falta el precio en algún renglón');
    const rv = revisarOC(A, oc && oc.id);
    const cab = { proveedor: $('#ocPr').value.trim().toUpperCase(), fecha: $('#ocFe').value || hoyISO(), fecha_entrega: $('#ocFE').value || null, condiciones: $('#ocCo').value.trim(), excede: rv.excede, nivel_requerido: rv.excede ? 'director' : 'gerente' };
    const res = await accion(btn, async () => {
      let o = oc;
      if (o) { await DB.remove('oc_items', 'oc_id', o.id); o = await DB.update('ordenes_compra', o.id, { ...cab, estado: 'borrador', motivo_rechazo: null }); }
      else { [o] = await DB.insert('ordenes_compra', [{ ...cab, obra_id: S.obra.id, folio: sigFolio('OC', S.d.ordenes_compra), req_id: req ? req.id : null, estado: 'borrador', creada_por: S.me.id }]); }
      await DB.insert('oc_items', A.map((l, k) => ({ oc_id: o.id, req_item_id: l.req_item_id || null, insumo_id: l.insumo_id || null, descripcion: l.descripcion, unidad: l.unidad, marca: (l.marca || '').toUpperCase(), cantidad: num(l.cantidad), precio_unitario: num(l.precio_unitario), excede_cant: rv.lineas[k].exC, excede_importe: rv.lineas[k].exI })));
      if (enviar) o = await DB.update('ordenes_compra', o.id, { estado: 'por_autorizar' });
      if (req && req.estado !== 'en_oc') await DB.update('requisiciones', req.id, { estado: 'en_oc' });
      const cs = COT.filter(c => c.proveedor && Object.keys(c.precios || {}).length);
      for (const c of cs) { const row = { obra_id: S.obra.id, req_id: req ? req.id : null, oc_id: o.id, proveedor: c.proveedor, dias_entrega: c.dias_entrega ? num(c.dias_entrega) : null, condiciones: c.condiciones || '', precios: c.precios, elegida: !!c.elegida }; if (c.id) await DB.update('cotizaciones', c.id, row); else await DB.insert('cotizaciones', [row]); }
      if (!oc) await log('ordenes_compra', o.id, 'crear', `OC ${o.folio} (${cab.proveedor}) creada por ${S.me.nombre}${rv.excede ? ' · SE PASA DEL PRESUPUESTO' : ''}`);
      if (enviar && MODO_DEMO) await log('ordenes_compra', o.id, 'estado', `OC ${o.folio} enviada a autorización${rv.excede ? ' del DIRECTOR (excede)' : ''}`);
      return o;
    });
    toast(`${res.folio || 'OC'} ` + (enviar ? (rv.excede ? 'enviada · la autoriza el director' : 'enviada a autorización') : 'guardada como borrador')); location.hash = 'oc/' + res.id;
  };
  $('#ocBo').onclick = e => guardar(e.target, false);
  $('#ocEn').onclick = e => guardar(e.target, true);
}
function detalleOC(V, id) {
  const o = byId('ordenes_compra', id); if (!o) { V.innerHTML = '<div class="card empty">No encontré la orden de compra.</div>'; return; }
  const items = ocItems(id); const rv = revisarOC(items, o.id); const req = byId('requisiciones', o.req_id);
  const recibido = it => S.d.mov_items.filter(m => m.oc_item_id === it.id).reduce((a, m) => a + num(m.cantidad), 0);
  let h = `<div class="row" style="margin-bottom:10px"><a class="btn sm" href="#oc">← Órdenes de compra</a><span class="sp"></span><button class="btn sm" id="ocPrn">Imprimir OC</button></div>
    <div class="card"><div class="row"><div style="font-size:20px;font-weight:700">${esc(o.folio)}</div>${tag(EST_OC, o.estado)}${o.excede ? '<span class="tag bad">Se pasa del presupuesto · autoriza Director</span>' : '<span class="tag ok">Dentro de presupuesto</span>'}</div>
    ${ocAtrasada(o) ? `<div class="alert bad" style="margin-top:10px">Atrasada: el proveedor debía entregar el ${fFecha(o.fecha_entrega)}.</div>` : ''}
    <div class="grid g4" style="margin-top:10px"><div><div class="xs">Proveedor</div><b>${esc(o.proveedor || '')}</b></div><div><div class="xs">Fecha / entrega</div>${fFecha(o.fecha)}${o.fecha_entrega ? ' → ' + fFecha(o.fecha_entrega) : ''}</div><div><div class="xs">Requisa</div>${req ? `<a href="#requisas/${req.id}">${esc(req.folio)}</a>` : '—'}</div><div><div class="xs">Total</div><b>${fMon(ocTotal(id))}</b></div></div>
    ${o.condiciones ? `<div class="sm" style="margin-top:8px">Condiciones: ${esc(o.condiciones)}</div>` : ''}
    <div class="xs" style="margin-top:8px">Hizo la OC: ${esc(perfilNombre(o.creada_por))}${o.autorizada_en ? ` · ${o.estado === 'rechazada' ? 'Rechazada' : 'Autorizada'} por ${esc(perfilNombre(o.autorizada_por))} el ${fFechaHora(o.autorizada_en)}` : ''}${o.motivo_rechazo ? ' · Motivo: ' + esc(o.motivo_rechazo) : ''}</div></div>`;
  h += `<div class="card"><h2>Renglones contra explosión de insumos</h2><div class="tw"><table class="t"><tr><th>Material</th><th>Marca</th><th class="n">Cant.</th><th class="n">P.U.</th><th class="n">Importe</th><th class="n">Explosión</th><th class="n">Comprado antes</th><th class="n">Con esta OC</th><th>Alarma</th><th class="n">Recibido</th></tr>
    ${items.map((i, k) => { const lr = rv.lineas[k]; const x = lr.exC || lr.exI; return `<tr class="${x ? 'xbad' : ''}"><td class="d">${esc(i.descripcion)}<div class="xs mono">${esc((insumo(i.insumo_id) || {}).clave || 'fuera de catálogo')}</div></td><td>${esc(i.marca || '')}</td><td class="n">${fCant(i.cantidad)} ${esc(i.unidad)}</td><td class="n">${fMon(i.precio_unitario)}</td><td class="n">${fMon(num(i.cantidad) * num(i.precio_unitario))}</td><td class="n">${fCant(lr.pres)}<div class="xs">${fMon(lr.impPres)}</div></td><td class="n">${fCant(lr.prevC)}<div class="xs">${fMon(lr.prevI)}</div></td><td class="n">${fCant(lr.totC)}<div class="xs">${fMon(lr.totI)}</div></td>
      <td>${lr.fuera ? '<span class="tag bad">Fuera de explosión</span>' : x ? `<span class="tag bad">${lr.exC ? '+' + fCant(lr.difC) + ' ' + esc(i.unidad) : ''}${lr.exC && lr.exI ? ' · ' : ''}${lr.exI ? '+' + fMon(lr.difI) : ''}</span>` : '<span class="tag ok">OK</span>'}</td><td class="n">${fCant(recibido(i))}</td></tr>`; }).join('')}</table></div></div>`;
  const cots = (S.d.cotizaciones || []).filter(c => c.oc_id === o.id);
  if (cots.length) h += `<div class="card"><h2>${ic('cart')} Cotizaciones comparadas</h2><div class="tw"><table class="t"><tr><th>Proveedor</th><th class="n">Total</th><th class="n">Días de entrega</th><th>Condiciones</th><th></th></tr>${cots.map(c => { const t = items.reduce((a, i) => a + num(i.cantidad) * num((c.precios || {})[i.req_item_id] || 0), 0); return `<tr><td><b>${esc(c.proveedor)}</b></td><td class="n">${fMon(t)}</td><td class="n">${c.dias_entrega || '—'}</td><td class="xs">${esc(c.condiciones || '')}</td><td>${c.elegida ? '<span class="tag ok">Elegida</span>' : ''}</td></tr>`; }).join('')}</table></div></div>`;
  h += `<div id="ocFac"></div><div id="ocAd"></div>`;
  const acc = [];
  if (o.estado === 'por_autorizar') {
    if (can.autorizarOC(o)) acc.push('<button class="btn bad" id="ocRe">Rechazar</button><button class="btn ok" id="ocAu">Autorizar OC</button>');
    else if (can.algunaAutOC()) acc.push('<div class="alert bad" style="flex:1">Esta OC se pasa del presupuesto: solo el <b>director</b> la puede autorizar.</div>');
    else acc.push(`<div class="alert warn" style="flex:1">Esperando autorización del ${o.excede ? 'director' : 'gerente o director'}.</div>`);
  }
  if (['borrador', 'rechazada'].includes(o.estado) && can.crearOC()) acc.push(`<a class="btn" href="#oc/editar:${o.id}">Editar</a><button class="btn p" id="ocEnv">Enviar a autorización</button>`);
  if (['borrador', 'por_autorizar', 'rechazada'].includes(o.estado) && can.crearOC()) acc.push('<button class="btn bad" id="ocCan">Cancelar OC</button>');
  if (['autorizada', 'recibida_parcial'].includes(o.estado) && can.almacen()) acc.push(`<a class="btn p" href="#almacen/recibir/${o.id}">Recibir material</a>`);
  if (o.estado === 'por_autorizar') acc.push(`<span class="sp"></span><span class="xs">Avisar para que la autoricen:</span>${botonesCompartir(`I2M · ${S.obra.nombre}\nOC ${o.folio} de ${o.proveedor || ''} por ${fMon(ocTotal(o.id))} está por autorizar${o.excede ? ' (SE PASA DEL PRESUPUESTO, la autoriza el director)' : ''}.\nRevísala en el sistema I2M Obra.`, `OC ${o.folio} por autorizar`)}`);
  if (acc.length) h += `<div class="row">${acc.join('')}</div>`;
  V.innerHTML = h;
  const movsOC = new Set(S.d.movimientos.filter(m => m.oc_id === o.id).map(m => m.id));
  pintarAdjuntos($('#ocAd'), a => a.oc_id === o.id || movsOC.has(a.mov_id)).then(() => { if ($('#ocAd') && $('#ocAd').innerHTML) $('#ocAd').classList.add('card'); });
  $('#ocPrn').onclick = () => imprimirOC(o);
  bloqueFacturaOC($('#ocFac'), o);
  const cambiar = async (btn, patch, msg) => {
    await accion(btn, async () => {
      if (patch.estado === 'autorizada' && !can.autorizarOC({ ...o, excede: revisarOC(items, o.id).excede })) throw new Error('Esta OC se pasa del presupuesto: solo el director la puede autorizar');
      if (MODO_DEMO && ['por_autorizar', 'autorizada'].includes(patch.estado)) { const ex = revisarOC(items, o.id).excede; patch.excede = ex; patch.nivel_requerido = ex ? 'director' : 'gerente'; }
      await DB.update('ordenes_compra', id, patch);
      if (MODO_DEMO) await log('ordenes_compra', id, 'estado', `OC ${o.folio} ${msg} por ${S.me.nombre}`);
    });
    toast('OC ' + msg); ir('oc/' + id);
  };
  if ($('#ocAu')) $('#ocAu').onclick = e => cambiar(e.target, { estado: 'autorizada', autorizada_por: S.me.id, autorizada_en: new Date().toISOString() }, 'autorizada');
  if ($('#ocRe')) $('#ocRe').onclick = async () => { const m = await confirmar('Rechazar orden de compra', 'Compras podrá corregirla y volver a enviarla.', { ok: 'Rechazar', peligro: true, pedir: 'Motivo' }); if (m === null) return; cambiar(null, { estado: 'rechazada', motivo_rechazo: m, autorizada_por: S.me.id, autorizada_en: new Date().toISOString() }, 'rechazada'); };
  if ($('#ocEnv')) $('#ocEnv').onclick = e => cambiar(e.target, { estado: 'por_autorizar', motivo_rechazo: null }, 'enviada a autorización');
  if ($('#ocCan')) $('#ocCan').onclick = async () => { if (await confirmar('Cancelar orden de compra', 'La OC queda cancelada y sus cantidades vuelven a quedar pendientes en la requisa.', { ok: 'Cancelar OC', peligro: true }) === null) return; cambiar(null, { estado: 'cancelada' }, 'cancelada'); };
}
function imprimirOC(o) {
  const items = ocItems(o.id); const req = byId('requisiciones', o.req_id);
  imprimir(`${encabezadoImp('ORDEN DE COMPRA', o.folio)}
    <table style="margin-bottom:8px"><tr><td><b>Proveedor:</b> ${esc(o.proveedor || '')}</td><td><b>Fecha:</b> ${fFecha(o.fecha)}</td><td><b>Requisa:</b> ${esc(req ? req.folio : '')}</td><td><b>Entrega:</b> ${fFecha(o.fecha_entrega)}</td><td><b>Estado:</b> ${esc((EST_OC[o.estado] || [o.estado])[0])}</td></tr>${o.condiciones ? `<tr><td colspan="4"><b>Condiciones:</b> ${esc(o.condiciones)}</td></tr>` : ''}</table>
    <table><tr><th>#</th><th>Clave</th><th>Descripción</th><th>Marca</th><th>Unidad</th><th>Cantidad</th><th>P. unitario</th><th>Importe</th></tr>
    ${items.map((i, k) => `<tr><td>${k + 1}</td><td>${esc((insumo(i.insumo_id) || {}).clave || '')}</td><td>${esc(i.descripcion)}</td><td>${esc(i.marca || '')}</td><td>${esc(i.unidad)}</td><td style="text-align:right">${fCant(i.cantidad)}</td><td style="text-align:right">${fMon(i.precio_unitario)}</td><td style="text-align:right">${fMon(num(i.cantidad) * num(i.precio_unitario))}</td></tr>`).join('')}
    <tr><td colspan="7" style="text-align:right"><b>TOTAL</b></td><td style="text-align:right"><b>${fMon(ocTotal(o.id))}</b></td></tr></table>
    <table style="margin-top:40px;border:0;table-layout:fixed"><tr><td style="border:0;text-align:center;padding-top:30px;width:50%"><div style="border-top:1px solid #000;margin:0 20px">Elaboró<br>${esc(perfilNombre(o.creada_por))}</div></td><td style="border:0;text-align:center;padding-top:30px"><div style="border-top:1px solid #000;margin:0 20px">Autorizó<br>${esc(perfilNombre(o.autorizada_por))} ${o.autorizada_en ? fFecha(o.autorizada_en) : ''}</div></td></tr></table>`);
}

// ===== ALMACÉN =====
const MOV = {
  entrada:           { n: 'Entrada de proveedor',        s: +1, c: 'ok',   pref: 'ENT' },
  salida:            { n: 'Salida a obra',               s: -1, c: 'br',   pref: 'SAL' },
  dev_obra:          { n: 'Devolución de obra',          s: +1, c: 'info', pref: 'DVO' },
  dev_proveedor:     { n: 'Devolución a proveedor',      s: -1, c: 'warn', pref: 'DVP', pase: true },
  prestamo_dado:     { n: 'Préstamo a otra empresa',     s: -1, c: 'warn', pref: 'PRE', pase: true },
  prestamo_regreso:  { n: 'Nos regresan préstamo',       s: +1, c: 'info', pref: 'PRR' },
  prestamo_recibido: { n: 'Nos prestan material',        s: +1, c: 'info', pref: 'PRN' },
  prestamo_devuelto: { n: 'Regresamos lo prestado',      s: -1, c: 'warn', pref: 'PRD', pase: true },
  traspaso_sal:      { n: 'Traspaso a otra obra',        s: -1, c: 'warn', pref: 'TRS', pase: true },
  traspaso_ent:      { n: 'Traspaso recibido',           s: +1, c: 'ok',   pref: 'TRE' },
  inicial:           { n: 'Inventario inicial',          s: +1, c: 'info', pref: 'INI' },
};
const EMPRESAS = ['I2M', 'INICA', 'YARYURA'];
const movTag = m => `<span class="tag ${(MOV[m.tipo] || {}).c || ''}">${esc((MOV[m.tipo] || { n: m.tipo }).n)}</span>`;
const movRef = m => { const r = m.oc_id ? byId('ordenes_compra', m.oc_id) : m.req_id ? byId('requisiciones', m.req_id) : null; return r ? r.folio : (m.empresa || m.proveedor || (m.obra_destino_id ? ((S.d.obras.find(o => o.id === m.obra_destino_id) || {}).nombre || '') : '')); };
const movItems = id => S.d.mov_items.filter(i => i.mov_id === id);

VIEWS.almacen = (V, sub) => {
  const k = (sub || 'recibir').indexOf('/'); const tab = k < 0 ? (sub || 'recibir') : sub.slice(0, k), ref = k < 0 ? '' : sub.slice(k + 1);
  const porRecibir = (S.d.traspasos_in || []).filter(m => m.estado === 'en_transito').length;
  const T = [['recibir', 'Recibir'], ['entregar', 'Entregar'], ['devoluciones', 'Devoluciones'], ['prestamos', 'Préstamos'], ['salidas', 'Salidas'], ['traspasos', 'Traspasos' + (porRecibir ? ` (${porRecibir})` : '')], ['pases', 'Pases de salida'], ['inventario', 'Inventario'], ['movimientos', 'Movimientos']];
  V.innerHTML = `<div class="tabs">${T.map(([k2, t]) => `<button onclick="location.hash='almacen/${k2}'" class="${k2 === tab ? 'on' : ''}">${t}</button>`).join('')}</div><div id="alV"></div>`;
  const W = $('#alV');
  if (tab === 'recibir') return ref ? formEntrada(W, ref) : listaRecibir(W);
  if (tab === 'entregar') return ref ? formSalida(W, ref) : listaEntregar(W);
  if (tab === 'devoluciones') return vistaDevoluciones(W, ref);
  if (tab === 'prestamos') return vistaPrestamos(W, ref);
  if (tab === 'traspasos') return vistaTraspasos(W, ref);
  if (tab === 'pases') return vistaPases(W);
  if (tab === 'inventario') return ref === 'inicial' ? formMovimiento(W, 'inicial', { volver: 'inventario' }) : vistaInventario(W);
  if (tab === 'salidas') return vistaSalidas(W, ref);
  return vistaMovimientos(W, ref);
};

// ----- Evidencias: fotos, firma, factura -----
function comprimirImagen(file, max = 1280, q = 0.7) {
  return new Promise((res, rej) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => { const r = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * r); c.height = Math.round(img.height * r); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); c.toBlob(b => b ? res(b) : rej(new Error('No se pudo leer la foto')), 'image/jpeg', q); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('No se pudo leer la foto')); };
    img.src = url;
  });
}
// Bloque de evidencias. opciones: {fotos, firma, factura}. Devuelve { obtener(): [{tipo, blob, nombre}] , vacioFirma() }
function bloqueEvidencias(el, { fotos = true, firma = false, factura = false, tituloFirma = 'Firma de quien recibe' } = {}) {
  const F = []; let fac = null; let firmado = false;
  el.innerHTML = `<div class="sec-t">Evidencias</div><div class="ev">
    ${fotos ? `<label class="ev-b">${ic('camera', 20)}<span>Agregar fotos</span><input type="file" accept="image/*" capture="environment" multiple hidden class="evF"></label>` : ''}
    ${factura ? `<label class="ev-b">${ic('file', 20)}<span class="evFacN">Adjuntar factura (PDF o foto)</span><input type="file" accept="application/pdf,image/*" hidden class="evP"></label>` : ''}
    </div><div class="ev-th"></div>
    ${firma ? `<div class="sig"><div class="row"><b class="sm">${esc(tituloFirma)}</b><span class="sp"></span><button class="btn sm" type="button" data-cl>Borrar</button></div><canvas></canvas><div class="xs">Firma con el dedo dentro del recuadro.</div></div>` : ''}`;
  const th = $('.ev-th', el);
  const pintar = () => { th.innerHTML = F.map((f, k) => `<div class="ev-i"><img src="${f.url}" alt="Foto ${k + 1}"><button type="button" data-x="${k}">✕</button></div>`).join(''); $$('[data-x]', th).forEach(b => b.onclick = () => { URL.revokeObjectURL(F[+b.dataset.x].url); F.splice(+b.dataset.x, 1); pintar(); }); };
  if (fotos) $('.evF', el).onchange = async e => { for (const f of e.target.files) { try { const b = await comprimirImagen(f); F.push({ blob: b, url: URL.createObjectURL(b), nombre: f.name }); } catch (er) { toast(er.message); } } e.target.value = ''; pintar(); };
  if (factura) $('.evP', el).onchange = e => { const f = e.target.files[0]; if (!f) return; if (f.size > 8 * 1024 * 1024) return toast('La factura pesa más de 8 MB'); fac = f; $('.evFacN', el).textContent = '✓ ' + f.name; };
  let cv = null;
  if (firma) {
    cv = $('canvas', el); const ctx = cv.getContext('2d');
    const ajustar = () => { const r = cv.getBoundingClientRect(); const d = window.devicePixelRatio || 1; cv.width = r.width * d; cv.height = r.height * d; ctx.scale(d, d); ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#15161a'; };
    setTimeout(ajustar, 30);
    let dib = false, last = null;
    const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('pointerdown', e => { dib = true; last = pos(e); cv.setPointerCapture(e.pointerId); e.preventDefault(); });
    cv.addEventListener('pointermove', e => { if (!dib) return; const p = pos(e); ctx.beginPath(); ctx.moveTo(last[0], last[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); last = p; firmado = true; e.preventDefault(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => cv.addEventListener(t, () => dib = false));
    $('[data-cl]', el).onclick = () => { ctx.clearRect(0, 0, cv.width, cv.height); firmado = false; };
  }
  return {
    firmado: () => firmado,
    async obtener() {
      const out = F.map(f => ({ tipo: 'foto', blob: f.blob, nombre: f.nombre || 'foto.jpg' }));
      if (fac) out.push({ tipo: 'factura', blob: fac, nombre: fac.name });
      if (cv && firmado) { const b = await new Promise(r => cv.toBlob(r, 'image/png')); if (b) out.push({ tipo: 'firma', blob: b, nombre: 'firma.png' }); }
      return out;
    }
  };
}
async function guardarEvidencias(lista, { mov_id = null, oc_id = null } = {}) {
  for (const a of lista) {
    try { const ruta = await DB.subirArchivo(a.blob, `${S.obra.id}/${mov_id || oc_id}/${a.tipo}-${Date.now()}-${a.nombre.replace(/[^\w.-]/g, '_')}`); await DB.insert('adjuntos', [{ obra_id: S.obra.id, mov_id, oc_id, tipo: a.tipo, nombre: a.nombre, ruta, usuario: S.me.id }]); }
    catch (e) { toast('No se pudo subir una evidencia: ' + e.message, 4000); }
  }
}
async function pintarAdjuntos(el, filtro) {
  const L = (S.d.adjuntos || []).filter(filtro); if (!L.length) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="sec-t">Evidencias</div><div class="ev-th">${L.map((a, k) => `<div class="ev-i ${a.tipo}" data-k="${k}">${a.tipo === 'factura' && !/\.(jpe?g|png|webp)$/i.test(a.nombre || '') ? `<div class="ev-doc">${ic('file', 26)}<small>${esc(a.nombre || 'Factura')}</small></div>` : '<div class="ev-ld"></div>'}<span class="ev-tg">${a.tipo === 'firma' ? 'Firma' : a.tipo === 'factura' ? 'Factura' : 'Foto'}</span></div>`).join('')}</div>`;
  for (const [k, a] of L.entries()) {
    try {
      const url = await DB.urlArchivo(a.ruta); const box = $(`[data-k="${k}"]`, el); if (!box) continue;
      if (a.tipo === 'factura' && !/\.(jpe?g|png|webp)$/i.test(a.nombre || '')) box.onclick = () => { const w = document.createElement('a'); w.href = url; w.target = '_blank'; w.rel = 'noopener'; w.click(); };
      else { const ld = $('.ev-ld', box); if (ld) ld.outerHTML = `<img src="${url}" alt="${esc(a.tipo)}">`; box.onclick = () => modal(`<img src="${url}" style="width:100%;border-radius:12px" alt=""><div class="row" style="margin-top:10px"><span class="xs">${esc(a.nombre || '')} · ${fFechaHora(a.creado)}</span><span class="sp"></span><button class="btn" id="vX">Cerrar</button></div>`, (b, c) => $('#vX', b).onclick = c); }
    } catch (e) { }
  }
}

// ----- Recibir de proveedor -----
function listaRecibir(W) {
  const ocs = S.d.ordenes_compra.filter(o => ['autorizada', 'recibida_parcial'].includes(o.estado));
  W.innerHTML = `<div class="card" style="padding:0">${ocs.length ? `<div class="list">${ocs.map(o => `<div class="it" onclick="location.hash='almacen/recibir/${o.id}'"><div class="grow"><div class="t1">${esc(o.folio)} · ${esc(o.proveedor || '')}</div><div class="xs">${fFecha(o.fecha)} · ${ocItems(o.id).length} renglones${o.fecha_entrega ? ' · entrega ' + fFecha(o.fecha_entrega) : ''}</div></div>${ocAtrasada(o) ? '<span class="tag bad">Atrasada</span>' : ''}${tag(EST_OC, o.estado)}<span class="btn sm p">Recibir</span></div>`).join('')}</div>` : '<div class="empty">No hay órdenes de compra autorizadas pendientes de recibir.</div>'}</div>`;
}
function formEntrada(W, ocId) {
  if (!can.almacen()) { W.innerHTML = '<div class="alert bad">Sin permiso.</div>'; return; }
  const o = byId('ordenes_compra', ocId); if (!o) { W.innerHTML = '<div class="card empty">OC no encontrada.</div>'; return; }
  const L = ocItems(o.id).map(i => { const rec = S.d.mov_items.filter(m => m.oc_item_id === i.id && (byId('movimientos', m.mov_id) || {}).tipo === 'entrada').reduce((a, m) => a + num(m.cantidad), 0); return { i, rec, pend: r4(num(i.cantidad) - rec), cant: Math.max(0, r4(num(i.cantidad) - rec)) }; });
  W.innerHTML = `<div class="card"><h2>Recibir material · ${esc(o.folio)} · ${esc(o.proveedor || '')}</h2>${ocAtrasada(o) ? `<div class="alert bad">Esta OC venía para el ${fFecha(o.fecha_entrega)} y llega con atraso.</div>` : ''}<div class="grid g3 st">
      <label class="f">Factura / remisión<input class="i" id="enR"></label><label class="f">Entrega (proveedor / chofer)<input class="i" id="enP"></label><label class="f">Fecha<input class="i" type="date" id="enF" value="${hoyISO()}"></label></div>
    <div style="margin-top:12px">${L.map((l, k) => `<div class="line"><div class="row"><div class="ld" style="flex:1;min-width:180px"><div style="font-weight:600">${esc(l.i.descripcion)}</div><div class="xs">${esc(l.i.marca || '')} · pedido ${fCant(l.i.cantidad)} · recibido ${fCant(l.rec)} · <b>pendiente ${fCant(l.pend)}</b></div></div><span class="xs">Recibo ahora</span><input class="i num" style="width:110px" inputmode="decimal" data-k="${k}" value="${l.cant}" ${l.pend <= EPS ? 'disabled' : ''}><span class="sm" style="width:40px">${esc(l.i.unidad)}</span></div></div>`).join('')}</div>
    <label class="f" style="margin-top:8px">Notas<input class="i" id="enN" placeholder="Material dañado, faltantes…"></label>
    <div id="enEv"></div>
    <div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn p" id="enOk">Registrar entrada</button></div></div>`;
  const EV = bloqueEvidencias($('#enEv'), { fotos: true, factura: true });
  $$('#alV [data-k]').forEach(i => i.onchange = () => { L[+i.dataset.k].cant = num(i.value); });
  $('#enOk').onclick = async e => {
    const A = L.filter(l => num(l.cant) > 0); if (!A.length) return toast('No hay cantidades a recibir');
    if (A.some(l => num(l.cant) > l.pend + EPS) && await confirmar('Cantidad mayor a lo pendiente', 'Estás recibiendo más de lo que falta en la OC. ¿Registrar de todos modos?', { ok: 'Sí, registrar' }) === null) return;
    const evid = await EV.obtener();
    const mv = await accion(e.target, async () => {
      const [m] = await DB.insert('movimientos', [{ obra_id: S.obra.id, tipo: 'entrada', folio: sigFolio('ENT', S.d.movimientos.filter(x => x.tipo === 'entrada')), fecha: $('#enF').value || hoyISO(), oc_id: o.id, proveedor: o.proveedor, persona: $('#enP').value.trim().toUpperCase(), remision: $('#enR').value.trim().toUpperCase(), notas: $('#enN').value.trim(), usuario: S.me.id, estado: 'cerrado' }]);
      await DB.insert('mov_items', A.map(l => ({ mov_id: m.id, insumo_id: l.i.insumo_id, oc_item_id: l.i.id, descripcion: l.i.descripcion, unidad: l.i.unidad, cantidad: num(l.cant) })));
      const completa = L.every(l => l.rec + (A.includes(l) ? num(l.cant) : 0) >= num(l.i.cantidad) - EPS);
      await DB.update('ordenes_compra', o.id, { estado: completa ? 'recibida' : 'recibida_parcial' });
      await guardarEvidencias(evid, { mov_id: m.id });
      await log('movimientos', m.id, 'entrada', `Entrada ${m.folio} de ${o.folio} (${o.proveedor}) registrada por ${S.me.nombre}`);
      return m;
    });
    toast('Entrada registrada'); location.hash = 'almacen/movimientos/' + mv.id;
  };
}

// ----- Entregar a obra (contra requisa) -----
function listaEntregar(W) {
  const reqs = S.d.requisiciones.filter(r => ['pendiente', 'aprobada', 'en_oc'].includes(r.estado));
  W.innerHTML = `<div class="alert info">Se entrega contra requisa. Las requisas que se pasan de la explosión no se pueden entregar hasta que las autoricen.</div><div class="card" style="padding:0">${reqs.length ? `<div class="list">${reqs.slice().reverse().map(r => `<div class="it" onclick="location.hash='almacen/entregar/${r.id}'"><div class="grow"><div class="t1">${esc(r.folio)} · ${esc(r.frente || '')}</div><div class="xs">${fFecha(r.fecha)} · ${esc(r.solicitante || '')} · ${reqItems(r.id).length} materiales</div></div>${tag(EST_REQ, r.estado)}<span class="btn sm p">Entregar</span></div>`).join('')}</div>` : '<div class="empty">No hay requisas por surtir.</div>'}</div>`;
}
function formSalida(W, reqId) {
  if (!can.almacen()) { W.innerHTML = '<div class="alert bad">Sin permiso.</div>'; return; }
  const r = byId('requisiciones', reqId); if (!r) { W.innerHTML = '<div class="card empty">Requisa no encontrada.</div>'; return; }
  if (!['pendiente', 'aprobada', 'en_oc'].includes(r.estado)) { W.innerHTML = `<div class="alert warn">La requisa ${esc(r.folio)} está "${esc((EST_REQ[r.estado] || [r.estado])[0])}" y no se puede entregar.</div>`; return; }
  const L = reqItems(r.id).map(i => { const ent = entregadoReq(r.id, i.insumo_id, i.descripcion); const ex = i.insumo_id ? bal(i.insumo_id).exist : 0; const pend = r4(num(i.cantidad) - ent); return { i, ent, ex, pend, cant: Math.max(0, Math.min(pend, ex)) }; });
  W.innerHTML = `<div class="card"><h2>Entregar material · ${esc(r.folio)} · ${esc(r.frente || '')}</h2>
    <div class="grid g2 st"><label class="f">Recibe (nombre)<input class="i" id="saP" value="${esc(r.solicitante || '')}"></label><label class="f">Fecha<input class="i" type="date" id="saF" value="${hoyISO()}"></label></div>
    <div style="margin-top:12px">${L.map((l, k) => `<div class="line ${l.pend > EPS && l.ex <= EPS ? 'xbad' : ''}"><div class="row"><div class="ld" style="flex:1;min-width:180px"><div style="font-weight:600">${esc(l.i.descripcion)}</div><div class="xs">pedido ${fCant(l.i.cantidad)} · entregado ${fCant(l.ent)} · pendiente ${fCant(l.pend)} · <b>existencia ${fCant(l.ex)}</b>${l.i.especificacion ? ' · ' + esc(l.i.especificacion) : ''}</div></div><span class="xs">Entrego ahora</span><input class="i num" style="width:110px" inputmode="decimal" data-k="${k}" value="${l.cant}" ${l.pend <= EPS || !l.i.insumo_id ? 'disabled' : ''}><span class="sm" style="width:40px">${esc(l.i.unidad)}</span></div></div>`).join('')}</div>
    <label class="f" style="margin-top:8px">Notas<input class="i" id="saN"></label>
    <div id="saEv"></div>
    <div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn p" id="saOk">Registrar salida</button></div></div>`;
  const EV = bloqueEvidencias($('#saEv'), { fotos: true, firma: true });
  $$('#alV [data-k]').forEach(i => i.onchange = () => { L[+i.dataset.k].cant = num(i.value); });
  $('#saOk').onclick = async e => {
    const A = L.filter(l => num(l.cant) > 0); if (!A.length) return toast('No hay cantidades a entregar');
    const sin = A.find(l => num(l.cant) > l.ex + EPS); if (sin) return toast(`No hay suficiente existencia de ${sin.i.descripcion}`, 4000);
    if (!EV.firmado() && await confirmar('Sin firma', 'No firmó quien recibe. ¿Registrar la salida sin firma?', { ok: 'Registrar sin firma' }) === null) return;
    const evid = await EV.obtener();
    const mv = await accion(e.target, async () => {
      const [m] = await DB.insert('movimientos', [{ obra_id: S.obra.id, tipo: 'salida', folio: sigFolio('SAL', S.d.movimientos.filter(x => x.tipo === 'salida')), fecha: $('#saF').value || hoyISO(), req_id: r.id, persona: $('#saP').value.trim().toUpperCase(), notas: $('#saN').value.trim(), usuario: S.me.id, estado: 'cerrado' }]);
      await DB.insert('mov_items', A.map(l => ({ mov_id: m.id, insumo_id: l.i.insumo_id, descripcion: l.i.descripcion, unidad: l.i.unidad, cantidad: num(l.cant) })));
      const completa = L.every(l => l.ent + (A.includes(l) ? num(l.cant) : 0) >= num(l.i.cantidad) - EPS);
      if (completa) await DB.update('requisiciones', r.id, { estado: 'surtida' });
      await guardarEvidencias(evid, { mov_id: m.id });
      await log('movimientos', m.id, 'salida', `Salida ${m.folio} de ${r.folio} entregada a ${$('#saP').value.trim().toUpperCase()} por ${S.me.nombre}`);
      return m;
    });
    toast('Salida registrada'); location.hash = 'almacen/movimientos/' + mv.id;
  };
}

// ----- Formulario genérico de movimientos (devoluciones, préstamos, traspasos) -----
function formMovimiento(W, tipo, pre = {}) {
  if (!can.almacen()) { W.innerHTML = '<div class="alert bad">Sin permiso.</div>'; return; }
  const M = MOV[tipo]; const L = (pre.items || []).map(x => ({ ...x }));
  const otrasObras = S.d.obras.filter(o => o.id !== S.obra.id);
  const sale = M.s < 0;
  W.innerHTML = `<div class="card"><h2>${movTagH(tipo)} ${esc(M.n)}</h2>
    <div class="grid g3 st">
      ${tipo.startsWith('prestamo') || tipo === 'salida' ? `<label class="f">Empresa<select class="i" id="fmE">${EMPRESAS.concat(['OTRA']).map(e => `<option ${pre.empresa === e ? 'selected' : ''}>${e}</option>`).join('')}</select></label>` : ''}
      ${tipo === 'dev_proveedor' ? `<label class="f">Orden de compra<select class="i" id="fmO"><option value="">—</option>${S.d.ordenes_compra.filter(o => ['recibida', 'recibida_parcial'].includes(o.estado)).map(o => `<option value="${o.id}" ${pre.oc_id === o.id ? 'selected' : ''}>${esc(o.folio)} · ${esc(o.proveedor || '')}</option>`).join('')}</select></label><label class="f">Proveedor<input class="i" id="fmPv" value="${esc(pre.proveedor || '')}" list="provL"></label><datalist id="provL">${(S.d.proveedores || []).map(p => `<option>${esc(p.nombre)}</option>`).join('')}</datalist>` : ''}
      ${tipo === 'dev_obra' ? `<label class="f">Requisa de donde regresa<select class="i" id="fmR"><option value="">—</option>${S.d.requisiciones.filter(r => ['en_oc', 'surtida', 'aprobada', 'pendiente'].includes(r.estado)).slice().reverse().map(r => `<option value="${r.id}" ${pre.req_id === r.id ? 'selected' : ''}>${esc(r.folio)} · ${esc(r.frente || '')}</option>`).join('')}</select></label>` : ''}
      ${tipo === 'traspaso_sal' ? `<label class="f">Obra / contrato destino<select class="i" id="fmD">${otrasObras.map(o => `<option value="${o.id}">${esc(o.contrato || o.clave)} · ${esc(o.nombre)}</option>`).join('')}</select></label>` : ''}
      <label class="f">${tipo === 'inicial' ? 'Responsable del conteo' : sale ? 'Recibe / se lleva' : 'Entrega'}<input class="i" id="fmP" value="${esc(pre.persona || '')}"></label>
      ${tipo === 'salida' ? `<label class="f">Frente / área / destino<input class="i" id="fmFr"></label>` : ''}
      <label class="f">Fecha<input class="i" type="date" id="fmF" value="${hoyISO()}"></label>
    </div>
    ${M.pase ? `<div class="sec-t">Pase de salida</div><div class="grid g3 st"><label class="f">Vehículo / placas<input class="i" id="fmV"></label><label class="f">Chofer<input class="i" id="fmC"></label><label class="f">Destino<input class="i" id="fmDe" value="${esc(pre.destino || '')}"></label></div>` : ''}
    <div class="sec-t">Materiales</div>
    ${tipo === 'inicial' ? `<div class="alert info fx">${ic('box', 18)}<div>Captura lo que ya hay físicamente en el almacén al arrancar la obra. Puedes buscar material por material o subir un Excel con columnas <b>CLAVE / DESCRIPCIÓN / UNIDAD / CANTIDAD</b>. <a href="javascript:void 0" id="fmFmt">Descargar formato</a></div></div><div class="row" style="margin-bottom:8px"><label class="btn">${ic('up', 16)} Subir Excel del conteo<input type="file" id="fmXl" accept=".xlsx" hidden></label><span class="xs" id="fmXr"></span></div>` : ''}
    <div class="rel"><input class="i" id="fmB" placeholder="Busca el material…"></div>
    <div id="fmL" style="margin-top:10px"></div>
    <label class="f" style="margin-top:8px">Notas / motivo<input class="i" id="fmN"></label>
    <div id="fmEv"></div>
    <div class="row" style="margin-top:12px"><a class="btn" href="#almacen/${pre.volver || 'movimientos'}">Cancelar</a><span class="sp"></span><button class="btn p" id="fmOk">Registrar${M.pase ? ' y generar pase' : ''}</button></div></div>`;
  if (tipo === 'traspaso_sal' && !otrasObras.length) { $('#fmOk').disabled = true; W.insertAdjacentHTML('afterbegin', '<div class="alert warn">No hay otra obra para traspasar.</div>'); }
  const EV = bloqueEvidencias($('#fmEv'), { fotos: true, firma: sale, tituloFirma: 'Firma de quien se lleva el material' });
  const pintar = () => {
    if (!$('#fmL')) return;
    $('#fmL').innerHTML = L.length ? L.map((l, k) => { const ex = bal(l.insumo_id).exist; const falta = sale && num(l.cantidad) > ex + EPS; return `<div class="line ${falta ? 'xbad' : ''}"><div class="row"><div class="ld" style="flex:1;min-width:180px"><div style="font-weight:600">${esc(l.descripcion)}</div><div class="xs">existencia ${fCant(ex)} ${esc(l.unidad)}${l.max != null ? ` · máximo ${fCant(l.max)}` : ''}${falta ? ' · <b>no alcanza la existencia</b>' : ''}</div></div><input class="i num" style="width:110px" inputmode="decimal" data-k="${k}" value="${esc(l.cantidad)}" placeholder="Cant."><span class="sm" style="width:40px">${esc(l.unidad)}</span><button class="btn sm bad" type="button" data-x="${k}">✕</button></div></div>`; }).join('') : '<div class="empty" style="padding:12px">Agrega materiales con el buscador.</div>';
    $$('#fmL [data-k]').forEach(i => i.onchange = () => { L[+i.dataset.k].cantidad = i.value; setTimeout(pintar); });
    $$('#fmL [data-x]').forEach(b => b.onclick = () => { L.splice(+b.dataset.x, 1); setTimeout(pintar); });
  };
  if ($('#fmFmt')) $('#fmFmt').onclick = formatoInventarioInicial;
  if ($('#fmXl')) $('#fmXl').onchange = async () => { const f = $('#fmXl').files[0]; if (!f) return; try { const r = await importarInventarioInicial(f, L); pintar();
    $('#fmXr').innerHTML = `${r.ok} renglones cargados${r.nuevos.length ? ` · <b style="color:var(--bad)">${r.nuevos.length} no están en el catálogo</b> (${esc(r.nuevos.slice(0, 4).map(x => x.descripcion).join(', '))}${r.nuevos.length > 4 ? '…' : ''}): agrégalos al catálogo y vuelve a subir` : ''}`; } catch (er) { toast(er.message, 4500); } $('#fmXl').value = ''; };
  buscadorInsumo($('#fmB'), i => { L.push({ insumo_id: i.id, descripcion: i.descripcion, unidad: i.unidad, cantidad: '' }); $('#fmB').value = ''; pintar(); }, { almacen: true });
  if ($('#fmO')) $('#fmO').onchange = () => { const o = byId('ordenes_compra', $('#fmO').value); if (!o) return; $('#fmPv').value = o.proveedor || ''; L.length = 0; ocItems(o.id).forEach(it => { const rec = S.d.mov_items.filter(m => m.oc_item_id === it.id).reduce((a, m) => a + ((byId('movimientos', m.mov_id) || {}).tipo === 'dev_proveedor' ? -num(m.cantidad) : num(m.cantidad)), 0); if (rec > EPS) L.push({ insumo_id: it.insumo_id, oc_item_id: it.id, descripcion: it.descripcion, unidad: it.unidad, cantidad: '', max: rec }); }); pintar(); };
  if ($('#fmR')) $('#fmR').onchange = () => { const r = byId('requisiciones', $('#fmR').value); if (!r) return; L.length = 0; reqItems(r.id).forEach(it => { const ent = entregadoReq(r.id, it.insumo_id, it.descripcion); if (ent > EPS && it.insumo_id) L.push({ insumo_id: it.insumo_id, descripcion: it.descripcion, unidad: it.unidad, cantidad: '', max: ent }); }); pintar(); };
  pintar();
  $('#fmOk').onclick = async e => {
    const A = L.filter(l => num(l.cantidad) > 0); if (!A.length) return toast('Agrega materiales con cantidad');
    if (sale) { const f = A.find(l => num(l.cantidad) > bal(l.insumo_id).exist + EPS); if (f) return toast(`No hay suficiente existencia de ${f.descripcion}`, 4000); }
    const mx = A.find(l => l.max != null && num(l.cantidad) > l.max + EPS); if (mx) return toast(`${mx.descripcion}: máximo ${fCant(mx.max)}`, 4000);
    if (sale && !EV.firmado() && await confirmar('Sin firma', 'No firmó quien se lleva el material. ¿Registrar sin firma?', { ok: 'Registrar sin firma' }) === null) return;
    const evid = await EV.obtener();
    const row = { obra_id: S.obra.id, tipo, folio: sigFolio(M.pref, S.d.movimientos.filter(x => x.tipo === tipo)), fecha: $('#fmF').value || hoyISO(), persona: $('#fmP').value.trim().toUpperCase(), notas: $('#fmN').value.trim(), usuario: S.me.id, estado: tipo === 'traspaso_sal' ? 'en_transito' : 'cerrado' };
    if ($('#fmE')) row.empresa = $('#fmE').value;
    if ($('#fmFr')) row.destino = $('#fmFr').value.trim().toUpperCase();
    if ($('#fmO')) { row.oc_id = $('#fmO').value || null; row.proveedor = $('#fmPv').value.trim().toUpperCase(); }
    if ($('#fmR')) row.req_id = $('#fmR').value || null;
    if ($('#fmD')) row.obra_destino_id = $('#fmD').value;
    if (M.pase) { row.pase_folio = sigFolio('PS', S.d.movimientos.filter(x => x.pase_folio), 'pase_folio'); row.vehiculo = $('#fmV').value.trim().toUpperCase(); row.chofer = $('#fmC').value.trim().toUpperCase(); row.destino = $('#fmDe').value.trim().toUpperCase() || (row.empresa || row.proveedor || ''); }
    if (tipo === 'traspaso_sal') row.destino = row.destino || ((S.d.obras.find(o => o.id === row.obra_destino_id) || {}).nombre || '');
    const mv = await accion(e.target, async () => {
      const [m] = await DB.insert('movimientos', [row]);
      await DB.insert('mov_items', A.map(l => ({ mov_id: m.id, insumo_id: l.insumo_id, oc_item_id: l.oc_item_id || null, descripcion: l.descripcion, unidad: l.unidad, cantidad: num(l.cantidad) })));
      if (tipo === 'dev_proveedor' && row.oc_id) await DB.update('ordenes_compra', row.oc_id, { estado: 'recibida_parcial' });
      await guardarEvidencias(evid, { mov_id: m.id });
      await log('movimientos', m.id, tipo, `${M.n} ${m.folio}${m.pase_folio ? ' · pase ' + m.pase_folio : ''} registrado por ${S.me.nombre}`);
      return m;
    });
    toast(M.pase ? 'Registrado · pase de salida listo para imprimir' : 'Registrado'); location.hash = 'almacen/movimientos/' + mv.id;
  };
}
const movTagH = t => `<span class="tag ${(MOV[t] || {}).c || ''}">${MOV[t].s > 0 ? '+' : '−'}</span>`;

// ----- Devoluciones -----
function vistaDevoluciones(W, ref) {
  if (ref === 'obra') return formMovimiento(W, 'dev_obra', { volver: 'devoluciones' });
  if (ref === 'proveedor') return formMovimiento(W, 'dev_proveedor', { volver: 'devoluciones' });
  const L = S.d.movimientos.filter(m => ['dev_obra', 'dev_proveedor'].includes(m.tipo)).slice().reverse();
  W.innerHTML = `<div class="grid g2 st" style="margin-bottom:14px">
    <a class="card act" href="#almacen/devoluciones/obra"><span class="ib">${ic('down')}</span><div><b>Devolución de obra</b><small>Material que sobró y regresa al almacén. Suma a la existencia.</small></div></a>
    <a class="card act" href="#almacen/devoluciones/proveedor"><span class="ib">${ic('up')}</span><div><b>Devolución a proveedor</b><small>Material defectuoso o de más que regresa al proveedor. Genera pase de salida.</small></div></a></div>
    <div class="card" style="padding:0">${L.length ? `<div class="list">${L.map(itemMov).join('')}</div>` : '<div class="empty">Sin devoluciones.</div>'}</div>`;
}
function itemMov(m) { return `<div class="it" onclick="location.hash='almacen/movimientos/${m.id}'"><div class="grow"><div class="t1">${esc(m.folio)}${m.pase_folio ? ' · ' + esc(m.pase_folio) : ''} · ${esc(movRef(m))}</div><div class="xs">${fFecha(m.fecha)} · ${esc(m.persona || '')} · ${movItems(m.id).length} renglones</div></div>${m.estado === 'en_transito' ? '<span class="tag warn">En tránsito</span>' : ''}${movTag(m)}</div>`; }

// ----- Préstamos entre empresas -----
function saldosPrestamo() {
  const S2 = {}; // empresa -> insumo -> {nosDeben, debemos}
  S.d.movimientos.filter(m => m.tipo.startsWith('prestamo')).forEach(m => movItems(m.id).forEach(i => {
    const e = S2[m.empresa || 'OTRA'] || (S2[m.empresa || 'OTRA'] = {}); const x = e[i.insumo_id || i.descripcion] || (e[i.insumo_id || i.descripcion] = { insumo_id: i.insumo_id, descripcion: i.descripcion, unidad: i.unidad, nosDeben: 0, debemos: 0 });
    const c = num(i.cantidad);
    if (m.tipo === 'prestamo_dado') x.nosDeben += c; if (m.tipo === 'prestamo_regreso') x.nosDeben -= c;
    if (m.tipo === 'prestamo_recibido') x.debemos += c; if (m.tipo === 'prestamo_devuelto') x.debemos -= c;
  }));
  return S2;
}
function vistaPrestamos(W, ref) {
  if (ref && MOV[ref]) return formMovimiento(W, ref, { volver: 'prestamos' });
  const SD = saldosPrestamo();
  const filas = Object.entries(SD).flatMap(([emp, m]) => Object.values(m).filter(x => Math.abs(x.nosDeben) > EPS || Math.abs(x.debemos) > EPS).map(x => ({ emp, ...x })));
  W.innerHTML = `<div class="grid g4 st" style="margin-bottom:14px">
    <a class="card act" href="#almacen/prestamos/prestamo_dado"><span class="ib">${ic('up')}</span><div><b>Prestamos material</b><small>Sale a otra empresa (INICA, YARYURA…). Genera pase.</small></div></a>
    <a class="card act" href="#almacen/prestamos/prestamo_regreso"><span class="ib">${ic('down')}</span><div><b>Nos regresan</b><small>La empresa devuelve lo que le prestamos.</small></div></a>
    <a class="card act" href="#almacen/prestamos/prestamo_recibido"><span class="ib">${ic('down')}</span><div><b>Nos prestan</b><small>Otra empresa nos presta material.</small></div></a>
    <a class="card act" href="#almacen/prestamos/prestamo_devuelto"><span class="ib">${ic('up')}</span><div><b>Regresamos</b><small>Devolvemos lo que nos prestaron. Genera pase.</small></div></a></div>
    <div class="card"><h2>Saldos de préstamos<span class="sp"></span><button class="btn sm" id="prX">${ic('down', 16)} Excel</button></h2>${filas.length ? `<div class="tw"><table class="t"><tr><th>Empresa</th><th>Material</th><th class="n">Nos deben</th><th class="n">Les debemos</th></tr>${filas.map(f => `<tr><td><b>${esc(f.emp)}</b></td><td class="d">${esc(f.descripcion)}</td><td class="n" style="color:${f.nosDeben > EPS ? 'var(--warn)' : ''}">${f.nosDeben > EPS ? fCant(f.nosDeben) + ' ' + esc(f.unidad) : '—'}</td><td class="n" style="color:${f.debemos > EPS ? 'var(--bad)' : ''}">${f.debemos > EPS ? fCant(f.debemos) + ' ' + esc(f.unidad) : '—'}</td></tr>`).join('')}</table></div>` : '<div class="empty">Sin préstamos pendientes.</div>'}</div>
    <div class="card" style="padding:0">${S.d.movimientos.filter(m => m.tipo.startsWith('prestamo')).length ? `<div class="list">${S.d.movimientos.filter(m => m.tipo.startsWith('prestamo')).slice().reverse().map(itemMov).join('')}</div>` : ''}</div>`;
  $('#prX').onclick = () => exportar(`Prestamos ${S.obra.clave} ${fFecha(hoyISO()).replace(/\//g, '-')}`, [{ name: 'Saldos', rows: [['Empresa', 'Material', 'Unidad', 'Nos deben', 'Les debemos']].concat(filas.map(f => [f.emp, f.descripcion, f.unidad, r4(f.nosDeben), r4(f.debemos)])), widths: [14, 60, 8, 12, 12], wrap: [1] }]);
}

// ----- Traspasos entre obras -----
function vistaTraspasos(W, ref) {
  if (ref === 'nuevo') return formMovimiento(W, 'traspaso_sal', { volver: 'traspasos' });
  if (ref && ref.startsWith('recibir:')) return formRecibirTraspaso(W, ref.slice(8));
  const inb = (S.d.traspasos_in || []).filter(m => m.estado === 'en_transito');
  const out = S.d.movimientos.filter(m => m.tipo.startsWith('traspaso')).slice().reverse();
  W.innerHTML = `<div class="row" style="margin-bottom:12px"><span class="sm">Pasa sobrantes de este contrato a otro sin volver a comprar.</span><span class="sp"></span><a class="btn p" href="#almacen/traspasos/nuevo">${ic('up', 18)} Enviar a otra obra</a></div>
    ${inb.length ? `<div class="card"><h2>${ic('down')} Por recibir de otras obras <span class="tag warn">${inb.length}</span></h2><div class="list">${inb.map(m => { const o = S.d.obras.find(x => x.id === m.obra_id) || {}; return `<div class="it" onclick="location.hash='almacen/traspasos/recibir:${m.id}'"><div class="grow"><div class="t1">${esc(m.folio)} · de ${esc(o.nombre || '')}</div><div class="xs">${fFecha(m.fecha)} · ${(S.d.traspasos_in_items || []).filter(i => i.mov_id === m.id).length} renglones · ${esc(m.chofer || '')}</div></div><span class="btn sm p">Recibir</span></div>`; }).join('')}</div></div>` : ''}
    <div class="card" style="padding:0">${out.length ? `<div class="list">${out.map(itemMov).join('')}</div>` : '<div class="empty">Sin traspasos.</div>'}</div>`;
}
function formRecibirTraspaso(W, id) {
  const m = (S.d.traspasos_in || []).find(x => x.id === id); if (!m) { W.innerHTML = '<div class="card empty">Traspaso no encontrado.</div>'; return; }
  const its = (S.d.traspasos_in_items || []).filter(i => i.mov_id === id); const o = S.d.obras.find(x => x.id === m.obra_id) || {};
  W.innerHTML = `<div class="card"><h2>Recibir traspaso ${esc(m.folio)} · de ${esc(o.nombre || '')}</h2>
    <div class="tw"><table class="t"><tr><th>Material</th><th class="n">Enviado</th><th class="n">Recibo</th></tr>${its.map((i, k) => `<tr><td class="d">${esc(i.descripcion)}</td><td class="n">${fCant(i.cantidad)} ${esc(i.unidad)}</td><td class="n"><input class="i num" style="width:100px" data-k="${k}" value="${i.cantidad}"></td></tr>`).join('')}</table></div>
    <div id="trEv"></div><div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn p" id="trOk">Registrar entrada del traspaso</button></div></div>`;
  const EV = bloqueEvidencias($('#trEv'), { fotos: true });
  $('#trOk').onclick = async e => {
    const cant = $$('#alV [data-k]').map(x => num(x.value)); const evid = await EV.obtener();
    const mv = await accion(e.target, async () => {
      const [n] = await DB.insert('movimientos', [{ obra_id: S.obra.id, tipo: 'traspaso_ent', folio: sigFolio('TRE', S.d.movimientos.filter(x => x.tipo === 'traspaso_ent')), fecha: hoyISO(), origen_mov_id: m.id, persona: m.chofer || '', notas: 'Traspaso ' + m.folio + ' de ' + (o.nombre || ''), usuario: S.me.id, estado: 'cerrado' }]);
      await DB.insert('mov_items', its.map((i, k) => ({ mov_id: n.id, insumo_id: i.insumo_id, descripcion: i.descripcion, unidad: i.unidad, cantidad: cant[k] })).filter(x => x.cantidad > 0));
      await DB.update('movimientos', m.id, { estado: 'recibido' });
      await guardarEvidencias(evid, { mov_id: n.id });
      await log('movimientos', n.id, 'traspaso_ent', `Traspaso ${m.folio} recibido de ${o.nombre || ''} por ${S.me.nombre}`);
      return n;
    });
    toast('Traspaso recibido'); location.hash = 'almacen/movimientos/' + mv.id;
  };
}

// ----- Pases de salida -----
function vistaPases(W) {
  const L = S.d.movimientos.filter(m => m.pase_folio).slice().reverse();
  W.innerHTML = `<div class="alert info">Cada material que <b>sale de la obra</b> (préstamos, devoluciones a proveedor, traspasos) genera su pase de salida con folio PS para vigilancia.</div>
    <div class="card" style="padding:0">${L.length ? `<div class="list">${L.map(m => `<div class="it"><div class="grow" onclick="location.hash='almacen/movimientos/${m.id}'"><div class="t1">${esc(m.pase_folio)} · ${esc(m.destino || movRef(m))}</div><div class="xs">${fFecha(m.fecha)} · ${esc((MOV[m.tipo] || {}).n || '')} · ${esc(m.vehiculo || '')} ${esc(m.chofer || '')}</div></div><button class="btn sm" data-p="${m.id}">${ic('file', 16)} Imprimir pase</button></div>`).join('')}</div>` : '<div class="empty">Todavía no hay pases de salida.</div>'}</div>`;
  $$('[data-p]', W).forEach(b => b.onclick = () => imprimirPase(byId('movimientos', b.dataset.p)));
}
async function firmaDe(movId) { const a = (S.d.adjuntos || []).find(x => x.mov_id === movId && x.tipo === 'firma'); if (!a) return ''; try { return `<img src="${await DB.urlArchivo(a.ruta)}" style="height:46px;display:block;margin:0 auto -4px" alt="firma">`; } catch (e) { return ''; } }
async function imprimirPase(m) {
  const its = movItems(m.id); const fir = await firmaDe(m.id);
  imprimir(`${encabezadoImp('PASE DE SALIDA DE MATERIALES', m.pase_folio)}
    <table style="margin-bottom:8px"><tr><td><b>Fecha:</b> ${fFecha(m.fecha)}</td><td><b>Motivo:</b> ${esc((MOV[m.tipo] || {}).n || '')}</td><td><b>Movimiento:</b> ${esc(m.folio)}</td></tr>
    <tr><td><b>Destino:</b> ${esc(m.destino || movRef(m))}</td><td><b>Vehículo / placas:</b> ${esc(m.vehiculo || '')}</td><td><b>Chofer:</b> ${esc(m.chofer || '')}</td></tr>
    ${m.empresa ? `<tr><td colspan="3"><b>Empresa:</b> ${esc(m.empresa)}</td></tr>` : ''}${m.proveedor ? `<tr><td colspan="3"><b>Proveedor:</b> ${esc(m.proveedor)}</td></tr>` : ''}</table>
    <table><tr><th>#</th><th>Material</th><th>Unidad</th><th>Cantidad</th></tr>${its.map((i, k) => `<tr><td>${k + 1}</td><td>${esc(i.descripcion)}</td><td>${esc(i.unidad)}</td><td style="text-align:right">${fCant(i.cantidad)}</td></tr>`).join('')}</table>
    ${m.notas ? `<p><b>Notas:</b> ${esc(m.notas)}</p>` : ''}
    <table style="margin-top:40px;border:0;table-layout:fixed"><tr>${[['Entrega (almacén)', perfilNombre(m.usuario), ''], ['Autoriza', '', ''], ['Vigilancia', '', ''], ['Recibe / se lleva', m.persona || '', fir]].map(([t, n, f]) => `<td style="border:0;text-align:center;vertical-align:bottom;width:25%;padding-top:${f ? 0 : 46}px">${f}<div style="border-top:1px solid #000;margin:0 10px">${t}<br>${esc(n)}</div></td>`).join('')}</tr></table>`);
}

// ----- Inventario con mínimos -----
const minimoDe = id => { const m = (S.d.minimos || []).find(x => x.insumo_id === id); return m ? num(m.minimo) : 0; };
function bajoMinimo() { return (S.d.minimos || []).filter(m => num(m.minimo) > 0 && bal(m.insumo_id).exist < num(m.minimo) - EPS); }
function vistaInventario(W) {
  const ids = new Set(Object.values(S.B).filter(b => b.ent > 0 || b.sal !== 0 || Math.abs(b.exist) > EPS).map(b => b.insumo_id)); (S.d.minimos || []).forEach(m => ids.add(m.insumo_id));
  const rows = [...ids].map(id => ({ b: bal(id), i: insumo(id) || {}, min: minimoDe(id) }));
  const editar = can.almacen() || can.crearOC();
  if (esPC()) return tablaInventario(W, rows);
  W.innerHTML = `<div class="row" style="margin-bottom:10px"><input class="i" id="inQ" placeholder="Buscar…" style="max-width:320px"><label class="sm row" style="gap:6px"><input type="checkbox" id="inM"> Solo los que hay que pedir</label><span class="sp"></span>${can.almacen() ? `<a class="btn" href="#almacen/inventario/inicial">${ic('box', 16)} Inventario inicial</a>` : ''}${editar ? `<button class="btn" id="inAdd">${ic('plus', 16)} Mínimo de otro insumo</button>` : ''}<button class="btn" id="inX">${ic('down', 16)} Excel</button></div><div id="inR"></div>`;
  const pintar = () => { const q = $('#inQ').value.trim().toUpperCase(), sm = $('#inM').checked; const f = rows.filter(x => (!q || (x.i.clave + ' ' + x.i.descripcion).toUpperCase().includes(q)) && (!sm || (x.min > 0 && x.b.exist < x.min - EPS)));
    $('#inR').innerHTML = f.length ? `<div class="tw"><table class="t"><tr><th>Clave</th><th>Insumo</th><th>Unidad</th><th class="n">Recibido</th><th class="n">Consumido</th><th class="n">Existencia</th><th class="n">Mínimo</th><th></th></tr>${f.map(x => { const pedir = x.min > 0 && x.b.exist < x.min - EPS; return `<tr class="${pedir ? 'xbad' : ''}"><td class="mono">${esc(x.i.clave)}</td><td class="d">${esc(x.i.descripcion)}</td><td>${esc(x.i.unidad)}</td><td class="n">${fCant(x.b.ent)}</td><td class="n">${fCant(x.b.sal)}</td><td class="n"><b>${fCant(x.b.exist)}</b></td><td class="n">${editar ? `<input class="i num" style="width:90px;padding:6px 8px" data-min="${x.i.id}" value="${x.min || ''}" placeholder="—">` : fCant(x.min)}</td><td>${pedir ? '<span class="tag bad">Hay que pedir</span>' : ''}</td></tr>`; }).join('')}</table></div>` : '<div class="card empty">Nada que mostrar.</div>';
    $$('[data-min]').forEach(inp => inp.onchange = () => guardarMinimo(inp.dataset.min, inp.value));
  };
  $('#inQ').oninput = pintar; $('#inM').onchange = pintar; pintar();
  if ($('#inAdd')) $('#inAdd').onclick = minimoOtroInsumo;
  $('#inX').onclick = () => exportar(`Inventario ${S.obra.clave} ${fFecha(hoyISO()).replace(/\//g, '-')}`, [{ name: 'Inventario', rows: [['Clave', 'Insumo', 'Unidad', 'Recibido', 'Consumido', 'Existencia', 'Mínimo', 'Pedir']].concat(rows.map(x => [x.i.clave, x.i.descripcion, x.i.unidad, x.b.ent, x.b.sal, x.b.exist, x.min || '', x.min > 0 && x.b.exist < x.min - EPS ? 'SÍ' : ''])), widths: [20, 60, 8, 12, 12, 12, 10, 8], wrap: [1] }]);
}
function minimoOtroInsumo() {
  modal(`<h3 class="mh">Existencia mínima</h3><div class="rel"><input class="i" id="mnB" placeholder="Busca el insumo…"></div><div id="mnS" class="sm" style="margin:10px 0"></div><label class="f">Mínimo<input class="i num" id="mnV" inputmode="decimal"></label><div class="row" style="margin-top:14px"><span class="sp"></span><button class="btn" id="mnX">Cancelar</button><button class="btn p" id="mnOk">Guardar</button></div>`, (box, close) => {
    let sel = null; buscadorInsumo($('#mnB', box), i => { sel = i; $('#mnS', box).textContent = i.descripcion + ' · ' + i.unidad; $('#mnB', box).value = ''; }, { almacen: true });
    $('#mnX', box).onclick = close; $('#mnOk', box).onclick = async () => { if (!sel) return toast('Elige el insumo'); await guardarMinimo(sel.id, $('#mnV', box).value); close(); ir('almacen/inventario'); };
  });
}
async function guardarMinimo(insumoId, v) {
  const val = num(v); const ex = (S.d.minimos || []).find(m => m.insumo_id === insumoId);
  try { if (ex) await DB.update('minimos', ex.id, { minimo: val }); else await DB.insert('minimos', [{ obra_id: S.obra.id, insumo_id: insumoId, minimo: val }]); await recargar(); toast('Mínimo guardado'); }
  catch (e) { toast('No se pudo: ' + e.message, 4000); }
}

// ----- Movimientos -----
function vistaMovimientos(W, id) {
  if (id) {
    const m = byId('movimientos', id); if (!m) { W.innerHTML = '<div class="card empty">No encontrado.</div>'; return; }
    const its = movItems(id); const M = MOV[m.tipo] || { n: m.tipo };
    const ref = m.oc_id ? byId('ordenes_compra', m.oc_id) : m.req_id ? byId('requisiciones', m.req_id) : null;
    const dest = m.obra_destino_id ? S.d.obras.find(o => o.id === m.obra_destino_id) : null;
    W.innerHTML = `<div class="card"><div class="row"><div style="font-size:20px;font-weight:800">${esc(m.folio)}</div>${movTag(m)}${m.estado === 'en_transito' ? '<span class="tag warn">En tránsito</span>' : ''}<span class="sp"></span>${m.pase_folio ? `<button class="btn sm p" id="mvPS">${ic('file', 16)} Pase ${esc(m.pase_folio)}</button>` : ''}<button class="btn sm" id="mvP">Imprimir vale</button></div>
      <div class="grid g4" style="margin-top:12px"><div><div class="xs">Fecha</div>${fFecha(m.fecha)}</div>
      <div><div class="xs">${m.oc_id ? 'Orden de compra' : m.req_id ? 'Requisa' : m.empresa ? 'Empresa' : dest ? 'Obra destino' : 'Referencia'}</div>${esc(ref ? ref.folio : m.empresa || (dest ? dest.nombre : '') || m.proveedor || '—')}</div>
      <div><div class="xs">${M.s > 0 ? 'Entregó' : 'Recibió / se llevó'}</div>${esc(m.persona || '—')}</div>
      <div><div class="xs">Registró</div>${esc(perfilNombre(m.usuario))}</div>
      ${m.remision ? `<div><div class="xs">Factura / remisión</div>${esc(m.remision)}</div>` : ''}${m.vehiculo || m.chofer ? `<div><div class="xs">Vehículo / chofer</div>${esc([m.vehiculo, m.chofer].filter(Boolean).join(' · '))}</div>` : ''}</div>
      <div class="tw" style="margin-top:12px"><table class="t"><tr><th>Material</th><th class="n">Cantidad</th><th>Unidad</th></tr>${its.map(i => `<tr><td>${esc(i.descripcion)}</td><td class="n">${M.s > 0 ? '+' : '−'}${fCant(i.cantidad)}</td><td>${esc(i.unidad)}</td></tr>`).join('')}</table></div>${m.notas ? `<div class="sm" style="margin-top:8px">Notas: ${esc(m.notas)}</div>` : ''}<div id="mvAd"></div></div>`;
    pintarAdjuntos($('#mvAd'), a => a.mov_id === m.id);
    if ($('#mvPS')) $('#mvPS').onclick = () => imprimirPase(m);
    $('#mvP').onclick = async () => { const fir = await firmaDe(m.id); imprimir(`${encabezadoImp(M.s > 0 ? 'ENTRADA DE ALMACÉN' : 'VALE DE SALIDA DE ALMACÉN', m.folio)}<table style="margin-bottom:8px"><tr><td><b>Fecha:</b> ${fFecha(m.fecha)}</td><td><b>Tipo:</b> ${esc(M.n)}</td><td><b>Referencia:</b> ${esc(ref ? ref.folio : movRef(m))}</td><td><b>${M.s > 0 ? 'Entregó' : 'Recibió'}:</b> ${esc(m.persona || '')}</td></tr></table><table><tr><th>#</th><th>Material</th><th>Unidad</th><th>Cantidad</th></tr>${its.map((i, k) => `<tr><td>${k + 1}</td><td>${esc(i.descripcion)}</td><td>${esc(i.unidad)}</td><td style="text-align:right">${fCant(i.cantidad)}</td></tr>`).join('')}</table><table style="margin-top:40px;border:0;table-layout:fixed"><tr><td style="border:0;text-align:center;vertical-align:bottom;width:50%;padding-top:46px"><div style="border-top:1px solid #000;margin:0 20px">Almacén<br>${esc(perfilNombre(m.usuario))}</div></td><td style="border:0;text-align:center;vertical-align:bottom;width:50%;padding-top:${fir ? 0 : 46}px">${fir}<div style="border-top:1px solid #000;margin:0 20px">${M.s > 0 ? 'Entregó' : 'Recibió'}<br>${esc(m.persona || '')}</div></td></tr></table>`); };
    return;
  }
  if (esPC()) return tablaMovimientos(W);
  const T = Object.keys(MOV); let f = '';
  W.innerHTML = `<div class="row" style="margin-bottom:10px"><select class="i" id="mvT" style="max-width:280px"><option value="">Todos los movimientos</option>${T.map(t => `<option value="${t}">${MOV[t].n}</option>`).join('')}</select></div><div class="card" style="padding:0" id="mvL"></div>`;
  const pintar = () => { const rows = S.d.movimientos.filter(m => !f || m.tipo === f).slice().reverse(); $('#mvL').innerHTML = rows.length ? `<div class="list">${rows.map(itemMov).join('')}</div>` : '<div class="empty">Sin movimientos.</div>'; };
  $('#mvT').onchange = e => { f = e.target.value; pintar(); }; pintar();
}


// ===== AVISOS =====
const ocAtrasada = o => !!(o && o.fecha_entrega && ['autorizada', 'recibida_parcial'].includes(o.estado) && o.fecha_entrega < hoyISO());
function avisos() {
  const A = [], d = S.d;
  if (can.autorizarReq()) d.requisiciones.filter(r => r.estado === 'por_autorizar').forEach(r => A.push({ n: 'warn', ic: 'clip', t: `Requisa ${r.folio} por autorizar (se pasa de la explosión)`, h: 'requisas/' + r.id }));
  d.ordenes_compra.filter(o => o.estado === 'por_autorizar' && can.autorizarOC(o)).forEach(o => A.push({ n: o.excede ? 'bad' : 'warn', ic: 'cart', t: `OC ${o.folio} por autorizar${o.excede ? ' · SE PASA DEL PRESUPUESTO' : ''}`, h: 'oc/' + o.id }));
  if (can.verOC() || can.almacen()) d.ordenes_compra.filter(ocAtrasada).forEach(o => A.push({ n: 'bad', ic: 'truck', t: `OC ${o.folio} atrasada: ${o.proveedor || ''} debía entregar el ${fFecha(o.fecha_entrega)}`, h: 'oc/' + o.id }));
  if (can.almacen() || can.crearOC()) bajoMinimo().forEach(m => { const i = insumo(m.insumo_id) || {}; A.push({ n: 'warn', ic: 'box', t: `Hay que pedir ${i.descripcion}: quedan ${fCant(bal(m.insumo_id).exist)} (mínimo ${fCant(m.minimo)})`, h: 'almacen/inventario' }); });
  if (can.almacen()) (d.traspasos_in || []).filter(m => m.estado === 'en_transito').forEach(m => A.push({ n: 'info', ic: 'truck', t: `Traspaso ${m.folio} en camino de ${(d.obras.find(o => o.id === m.obra_id) || {}).nombre || 'otra obra'}`, h: 'almacen/traspasos/recibir:' + m.id }));
  if (can.crearOC()) { const n = d.requisiciones.filter(r => ['pendiente', 'aprobada'].includes(r.estado) && reqItems(r.id).some(i => num(i.cantidad) - enOCporItem(i.id) > EPS)).length; if (n) A.push({ n: 'info', ic: 'cart', t: `${n} requisa${n > 1 ? 's' : ''} lista${n > 1 ? 's' : ''} para comprar`, h: 'oc' }); }
  if (can.money()) Object.values(S.B).filter(b => b.exc && b.comp > 0).slice(0, 5).forEach(b => A.push({ n: 'bad', ic: 'alert', t: `${(insumo(b.insumo_id) || {}).descripcion}: comprado más que la explosión`, h: 'balance/excedidos' }));
  if (perm('autorizar_he')) { const n = (d.horas_extras || []).filter(x => x.estado === 'capturada' && !x.sin_asistencia).length; if (n) A.push({ n: 'warn', ic: 'clock', t: `${n} registros de horas extras por autorizar`, h: 'horas/lista' }); }
  if (perm('importar_integra')) { const n = (d.trabajadores || []).filter(t => !t.obra_id && t.estatus !== 'baja').length; if (n) A.push({ n: 'info', ic: 'badge', t: `${n} trabajadores activos de Integra sin contrato asignado`, h: 'personal/lista' }); }
  if (can.crearReq() && !can.verTodasReq()) d.requisiciones.filter(r => r.solicitante_id === S.me.id && r.estado === 'rechazada' && r.motivo_rechazo).slice(-3).forEach(r => A.push({ n: 'warn', ic: 'clip', t: `Tu requisa ${r.folio} fue rechazada: ${r.motivo_rechazo}`, h: 'requisas/' + r.id }));
  return A;
}
function abrirAvisos() {
  const A = avisos();
  modal(`<h3 class="mh">${ic('bell')} Avisos <span class="tag">${A.length}</span></h3>${A.length ? `<div class="list av-l">${A.map(a => `<a class="it" href="#${a.h}"><span class="ib ${a.n}">${ic(a.ic)}</span><div class="grow sm">${esc(a.t)}</div>›</a>`).join('')}</div>` : '<div class="empty">Todo al día.</div>'}<div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn" id="avX">Cerrar</button></div>`, (box, close) => { $('#avX', box).onclick = close; $$('a', box).forEach(a => a.addEventListener('click', close)); });
}
// Compartir por WhatsApp o correo (abre la app del celular con el mensaje listo)
function botonesCompartir(texto, asunto) {
  const t = encodeURIComponent(texto);
  return `<a class="btn sm" href="https://wa.me/?text=${t}" target="_blank" rel="noopener">${ic('chat', 16)} WhatsApp</a><a class="btn sm" href="mailto:?subject=${encodeURIComponent(asunto)}&body=${t}">${ic('mail', 16)} Correo</a>`;
}

// ===== PROVEEDORES =====
function vistaProveedores(W) {
  const P = (S.d.proveedores || []).slice().sort((a, b) => a.nombre.localeCompare(b.nombre));
  const compras = nom => S.d.ordenes_compra.filter(o => o.proveedor === nom && OC_VIGENTE.includes(o.estado));
  W.innerHTML = `<div class="row" style="margin-bottom:12px"><input class="i" id="pvQ" placeholder="Buscar proveedor…" style="max-width:300px"><span class="sp"></span>${can.crearOC() ? `<button class="btn p" id="pvN">${ic('plus', 18)} Nuevo proveedor</button>` : ''}</div><div id="pvL" class="grid g3"></div>`;
  const pintar = () => { const q = $('#pvQ').value.trim().toUpperCase(); const L = P.filter(p => !q || (p.nombre + ' ' + (p.rfc || '') + ' ' + (p.contacto || '')).toUpperCase().includes(q));
    $('#pvL').innerHTML = L.length ? L.map(p => { const c = compras(p.nombre); const tot = c.reduce((a, o) => a + ocTotal(o.id), 0); const atr = S.d.ordenes_compra.filter(o => o.proveedor === p.nombre && ocAtrasada(o)).length;
      return `<div class="card pv"><div class="row"><b style="font-size:15px">${esc(p.nombre)}</b><span class="sp"></span><span class="stars" title="Calificación">${'★'.repeat(p.calificacion || 0)}<i>${'★'.repeat(5 - (p.calificacion || 0))}</i></span></div>
        <div class="xs">${esc(p.rfc || 'Sin RFC')}</div>
        ${p.contacto || p.telefono ? `<div class="ob-l">${ic('users', 16)} ${esc([p.contacto, p.telefono].filter(Boolean).join(' · '))}</div>` : ''}${p.correo ? `<div class="ob-l">${ic('mail', 16)} ${esc(p.correo)}</div>` : ''}${p.condiciones ? `<div class="ob-l">${ic('money', 16)} ${esc(p.condiciones)}</div>` : ''}
        <div class="row" style="margin-top:10px"><span class="tag">${c.length} OC</span>${can.money() ? `<span class="tag">${fMon(tot)}</span>` : ''}${atr ? `<span class="tag bad">${atr} atrasada${atr > 1 ? 's' : ''}</span>` : ''}<span class="sp"></span>${can.crearOC() ? `<button class="btn sm" data-p="${p.id}">${ic('edit', 16)}</button>` : ''}</div></div>`; }).join('') : '<div class="card empty">Sin proveedores. Agrega el primero.</div>';
    $$('[data-p]', W).forEach(b => b.onclick = () => editarProveedor(byId('proveedores', b.dataset.p)));
  };
  $('#pvQ').oninput = pintar; pintar();
  if ($('#pvN')) $('#pvN').onclick = () => editarProveedor(null);
}
function editarProveedor(p, alGuardar) {
  modal(`<h3 class="mh">${ic('truck')} ${p ? 'Editar proveedor' : 'Nuevo proveedor'}</h3><div class="grid g2 st">
    <label class="f">Nombre / razón social<input class="i" id="epN" value="${esc(p ? p.nombre : '')}"></label><label class="f">RFC<input class="i" id="epR" value="${esc(p ? p.rfc || '' : '')}"></label>
    <label class="f">Contacto<input class="i" id="epC" value="${esc(p ? p.contacto || '' : '')}"></label><label class="f">Teléfono<input class="i" id="epT" value="${esc(p ? p.telefono || '' : '')}" inputmode="tel"></label>
    <label class="f">Correo<input class="i" id="epE" value="${esc(p ? p.correo || '' : '')}" inputmode="email"></label><label class="f">Condiciones de pago<input class="i" id="epP" value="${esc(p ? p.condiciones || '' : '')}" placeholder="Crédito 30 días"></label>
    <label class="f">Calificación<select class="i" id="epS">${[0, 1, 2, 3, 4, 5].map(n => `<option value="${n}" ${p && (p.calificacion || 0) === n ? 'selected' : ''}>${n ? '★'.repeat(n) : 'Sin calificar'}</option>`).join('')}</select></label>
    <label class="f">Notas<input class="i" id="epO" value="${esc(p ? p.notas || '' : '')}"></label></div>
    <div class="row" style="margin-top:16px"><span class="sp"></span><button class="btn" id="epX">Cancelar</button><button class="btn p" id="epOk">Guardar</button></div>`, (box, close) => {
    $('#epX', box).onclick = close;
    $('#epOk', box).onclick = async e => {
      const row = { nombre: $('#epN', box).value.trim().toUpperCase(), rfc: $('#epR', box).value.trim().toUpperCase(), contacto: $('#epC', box).value.trim(), telefono: $('#epT', box).value.trim(), correo: $('#epE', box).value.trim(), condiciones: $('#epP', box).value.trim(), calificacion: +$('#epS', box).value || null, notas: $('#epO', box).value.trim(), activo: true };
      if (!row.nombre) return toast('Falta el nombre');
      if ((S.d.proveedores || []).some(x => x.nombre === row.nombre && (!p || x.id !== p.id))) return toast('Ese proveedor ya existe');
      let res; await accion(e.target, async () => { res = p ? await DB.update('proveedores', p.id, row) : (await DB.insert('proveedores', [row]))[0]; });
      close(); toast('Proveedor guardado'); if (alGuardar) alGuardar(res); else ir('oc/proveedores');
    };
  });
}

// ===== HISTORIAL DE PRECIOS =====
function historialPrecios(insumoId) {
  return S.d.oc_items.filter(i => i.insumo_id === insumoId).map(i => ({ i, o: byId('ordenes_compra', i.oc_id) })).filter(x => x.o && OC_VIGENTE.includes(x.o.estado))
    .map(x => ({ fecha: x.o.fecha, proveedor: x.o.proveedor, folio: x.o.folio, precio: num(x.i.precio_unitario), marca: x.i.marca })).sort((a, b) => a.fecha < b.fecha ? 1 : -1);
}

// ===== COTIZACIONES (comparar 2 o 3 proveedores) =====
function compararCotizaciones(L, cots, onElegir) {
  const C = cots.length ? cots.map(c => ({ ...c, precios: { ...c.precios } })) : [{ proveedor: '', dias_entrega: '', condiciones: '', precios: {} }, { proveedor: '', dias_entrega: '', condiciones: '', precios: {} }];
  const key = (l, k) => l.req_item_id || ('k' + k);
  const mc = modal(`<h3 class="mh">${ic('cart')} Comparar cotizaciones</h3><p class="sm">Escribe el precio unitario de cada proveedor. El más barato de cada material se marca en verde.</p><div id="ccT"></div>
    <div class="row" style="margin-top:12px"><button class="btn sm" id="ccAdd">${ic('plus', 16)} Otro proveedor</button><span class="sp"></span><button class="btn" id="ccX">Cerrar</button></div>`, (box, close) => {
    const pintar = () => {
      const tot = C.map(c => L.reduce((a, l, k) => a + num(l.cantidad) * num(c.precios[key(l, k)]), 0));
      const completos = C.map(c => L.every((l, k) => num(c.precios[key(l, k)]) > 0));
      const mejorTot = Math.min(...tot.filter((t, j) => completos[j] && t > 0));
      $('#ccT', box).innerHTML = `<div class="tw"><table class="t cc"><tr><th>Material</th><th class="n">Cant.</th>${C.map((c, j) => `<th><input class="i" data-pv="${j}" value="${esc(c.proveedor)}" placeholder="Proveedor ${j + 1}" list="ccPL"></th>`).join('')}</tr>
        ${L.map((l, k) => { const ps = C.map(c => num(c.precios[key(l, k)])).filter(x => x > 0); const min = ps.length ? Math.min(...ps) : 0; return `<tr><td class="d">${esc(l.descripcion)}${l.insumo_id ? `<div class="xs">presupuesto ${fMon(bal(l.insumo_id).pu_pres)}</div>` : ''}</td><td class="n">${fCant(l.cantidad)} ${esc(l.unidad)}</td>${C.map((c, j) => { const v = num(c.precios[key(l, k)]); return `<td><input class="i num ${v > 0 && v === min && ps.length > 1 ? 'best' : ''}" data-c="${j}" data-k="${k}" inputmode="decimal" value="${v || ''}" placeholder="$"></td>`; }).join('')}</tr>`; }).join('')}
        <tr><td><b>Días de entrega</b></td><td></td>${C.map((c, j) => `<td><input class="i num" data-d="${j}" inputmode="numeric" value="${esc(c.dias_entrega || '')}"></td>`).join('')}</tr>
        <tr><td><b>Condiciones</b></td><td></td>${C.map((c, j) => `<td><input class="i" data-cd="${j}" value="${esc(c.condiciones || '')}"></td>`).join('')}</tr>
        <tr><td><b>TOTAL</b></td><td></td>${C.map((c, j) => `<td class="n"><b class="${tot[j] === mejorTot ? 'okc' : ''}">${fMon(tot[j])}</b>${!completos[j] && tot[j] > 0 ? '<div class="xs">incompleta</div>' : ''}</td>`).join('')}</tr>
        <tr><td></td><td></td>${C.map((c, j) => `<td><button class="btn sm ${tot[j] === mejorTot ? 'p' : ''}" data-el="${j}" ${c.proveedor && tot[j] > 0 ? '' : 'disabled'}>Elegir</button></td>`).join('')}</tr></table></div>
        <datalist id="ccPL">${(S.d.proveedores || []).map(p => `<option>${esc(p.nombre)}</option>`).join('')}</datalist>`;
      $$('[data-pv]', box).forEach(i => i.onchange = () => { C[+i.dataset.pv].proveedor = i.value.trim().toUpperCase(); pintar(); });
      $$('[data-c]', box).forEach(i => i.onchange = () => { C[+i.dataset.c].precios[key(L[+i.dataset.k], +i.dataset.k)] = num(i.value); pintar(); });
      $$('[data-d]', box).forEach(i => i.onchange = () => { C[+i.dataset.d].dias_entrega = i.value; });
      $$('[data-cd]', box).forEach(i => i.onchange = () => { C[+i.dataset.cd].condiciones = i.value; });
      $$('[data-el]', box).forEach(b => b.onclick = () => { const j = +b.dataset.el; C.forEach((c, x) => c.elegida = x === j); onElegir(C, j, k => num(C[j].precios[key(L[k], k)])); close(); });
    };
    box.style.maxWidth = '1040px';
    $('#ccAdd', box).onclick = () => { if (C.length >= 4) return toast('Máximo 4 proveedores'); C.push({ proveedor: '', dias_entrega: '', condiciones: '', precios: {} }); pintar(); };
    $('#ccX', box).onclick = () => { onElegir(C, -1); close(); };
    pintar();
  });
}

// ===== REPORTES =====
VIEWS.reportes = (V, sub) => {
  const T = [['diario', 'Diario de almacén'], ['falta', 'Falta por llegar'], ['frente', 'Consumo por frente'], ['capitulo', 'Avance por capítulo'], ['prestamos', 'Préstamos'], ['cierre', 'Cierre de contrato']];
  const tab = T.some(t => t[0] === sub) ? sub : 'diario';
  V.innerHTML = `<div class="tabs">${T.map(([k, t]) => `<button onclick="location.hash='reportes/${k}'" class="${k === tab ? 'on' : ''}">${t}</button>`).join('')}</div><div id="rpV"></div>`;
  ({ diario: repDiario, falta: repFalta, frente: repFrente, capitulo: repCapitulo, prestamos: repPrestamos, cierre: repCierre })[tab]($('#rpV'));
};
const btnX = id => `<button class="btn" id="${id}">${ic('down', 16)} Descargar Excel</button>`;
function repDiario(W) {
  let f = S._fDia || hoyISO();
  W.innerHTML = `<div class="row" style="margin-bottom:12px"><label class="f" style="display:flex;gap:8px;align-items:center">Día<input class="i" type="date" id="rdF" value="${f}" style="width:auto;margin:0"></label><span class="sp"></span>${btnX('rdX')}</div><div id="rdR"></div>`;
  const filas = () => S.d.movimientos.filter(m => m.fecha === f).flatMap(m => movItems(m.id).map(i => ({ m, i })));
  const pintar = () => { const R = filas(); const ent = R.filter(x => MOV[x.m.tipo].s > 0), sal = R.filter(x => MOV[x.m.tipo].s < 0);
    const tabla = (L, t) => `<div class="card"><h2>${t} <span class="tag">${L.length}</span></h2>${L.length ? `<div class="tw"><table class="t"><tr><th>Folio</th><th>Tipo</th><th>Referencia</th><th>Material</th><th class="n">Cantidad</th><th>Persona</th></tr>${L.map(x => `<tr><td class="mono">${esc(x.m.folio)}</td><td>${movTag(x.m)}</td><td>${esc(movRef(x.m))}</td><td class="d">${esc(x.i.descripcion)}</td><td class="n">${fCant(x.i.cantidad)} ${esc(x.i.unidad)}</td><td class="xs">${esc(x.m.persona || '')}</td></tr>`).join('')}</table></div>` : '<div class="empty">Sin movimientos.</div>'}</div>`;
    $('#rdR').innerHTML = tabla(ent, 'Entradas del ' + fFecha(f)) + tabla(sal, 'Salidas del ' + fFecha(f)); };
  $('#rdF').onchange = e => { f = S._fDia = e.target.value || hoyISO(); pintar(); }; pintar();
  $('#rdX').onclick = () => { const R = filas(); const hd = ['Folio', 'Tipo', 'Referencia', 'Clave', 'Material', 'Unidad', 'Cantidad', 'Persona', 'Remisión', 'Pase'];
    const fila = x => [x.m.folio, MOV[x.m.tipo].n, movRef(x.m), (insumo(x.i.insumo_id) || {}).clave || '', x.i.descripcion, x.i.unidad, num(x.i.cantidad), x.m.persona || '', x.m.remision || '', x.m.pase_folio || ''];
    exportar(`Reporte diario almacen ${S.obra.clave} ${fFecha(f).replace(/\//g, '-')}`, [{ name: 'Entradas', rows: [hd, ...R.filter(x => MOV[x.m.tipo].s > 0).map(fila)], widths: [12, 22, 18, 16, 55, 8, 10, 24, 14, 10], wrap: [4] }, { name: 'Salidas', rows: [hd, ...R.filter(x => MOV[x.m.tipo].s < 0).map(fila)], widths: [12, 22, 18, 16, 55, 8, 10, 24, 14, 10], wrap: [4] }]); };
}
function faltaPorLlegar() {
  return S.d.ordenes_compra.filter(o => ['autorizada', 'recibida_parcial'].includes(o.estado)).flatMap(o => ocItems(o.id).map(i => { const rec = S.d.mov_items.filter(m => m.oc_item_id === i.id && (byId('movimientos', m.mov_id) || {}).tipo === 'entrada').reduce((a, m) => a + num(m.cantidad), 0); return { o, i, rec, falta: r4(num(i.cantidad) - rec) }; })).filter(x => x.falta > EPS);
}
function repFalta(W) {
  const R = faltaPorLlegar(); const porProv = {}; R.forEach(x => { const p = porProv[x.o.proveedor || 'SIN PROVEEDOR'] || (porProv[x.o.proveedor || 'SIN PROVEEDOR'] = { n: 0, imp: 0, atr: 0 }); p.n++; p.imp += x.falta * num(x.i.precio_unitario); if (ocAtrasada(x.o)) p.atr++; });
  W.innerHTML = `<div class="row" style="margin-bottom:12px"><span class="sm">Material de órdenes autorizadas que todavía no llega.</span><span class="sp"></span>${btnX('rfX')}</div>
    <div class="grid g3" style="margin-bottom:14px">${Object.entries(porProv).map(([p, v]) => `<div class="kpi ${v.atr ? 'bad' : ''}"><div class="l">${esc(p)}</div><div class="v">${v.n} renglones</div><div class="s">${can.money() ? fMon(v.imp) + ' · ' : ''}${v.atr ? v.atr + ' atrasados' : 'a tiempo'}</div></div>`).join('') || '<div class="card empty">Todo lo comprado ya llegó.</div>'}</div>
    ${R.length ? `<div class="tw"><table class="t"><tr><th>OC</th><th>Proveedor</th><th>Entrega</th><th>Material</th><th class="n">Pedido</th><th class="n">Llegó</th><th class="n">Falta</th></tr>${R.map(x => `<tr class="${ocAtrasada(x.o) ? 'xbad' : ''} click" onclick="location.hash='oc/${x.o.id}'"><td class="mono">${esc(x.o.folio)}</td><td>${esc(x.o.proveedor || '')}</td><td>${x.o.fecha_entrega ? fFecha(x.o.fecha_entrega) : '—'}${ocAtrasada(x.o) ? ' <span class="tag bad">Atrasada</span>' : ''}</td><td class="d">${esc(x.i.descripcion)}</td><td class="n">${fCant(x.i.cantidad)}</td><td class="n">${fCant(x.rec)}</td><td class="n"><b>${fCant(x.falta)} ${esc(x.i.unidad)}</b></td></tr>`).join('')}</table></div>` : ''}`;
  $('#rfX').onclick = () => exportar(`Falta por llegar ${S.obra.clave} ${fFecha(hoyISO()).replace(/\//g, '-')}`, [{ name: 'Falta por llegar', rows: [['OC', 'Proveedor', 'Fecha entrega', 'Atrasada', 'Material', 'Unidad', 'Pedido', 'Llegó', 'Falta']].concat(R.map(x => [x.o.folio, x.o.proveedor || '', fFecha(x.o.fecha_entrega), ocAtrasada(x.o) ? 'SÍ' : '', x.i.descripcion, x.i.unidad, num(x.i.cantidad), x.rec, x.falta])), widths: [12, 28, 12, 9, 55, 8, 10, 10, 10], wrap: [4] }]);
}
function repFrente(W) {
  const F = {};
  S.d.movimientos.filter(m => (m.tipo === 'salida' || m.tipo === 'dev_obra') && m.req_id).forEach(m => { const r = byId('requisiciones', m.req_id); const fr = (r && r.frente) || 'SIN FRENTE'; movItems(m.id).forEach(i => { const k = i.insumo_id || i.descripcion; const x = (F[fr] || (F[fr] = {}))[k] || (F[fr][k] = { d: i.descripcion, u: i.unidad, id: i.insumo_id, c: 0 }); x.c += (m.tipo === 'salida' ? 1 : -1) * num(i.cantidad); }); });
  const money = can.money();
  W.innerHTML = `<div class="row" style="margin-bottom:12px"><span class="sm">Lo que se llevó cada frente o zona (salidas menos devoluciones de obra).</span><span class="sp"></span>${btnX('rcX')}</div>${Object.keys(F).length ? Object.entries(F).map(([fr, m]) => { const L = Object.values(m).filter(x => Math.abs(x.c) > EPS); const imp = L.reduce((a, x) => a + x.c * (x.id ? bal(x.id).pu_pres : 0), 0);
    return `<div class="card"><h2>${ic('pin')} ${esc(fr)} <span class="tag">${L.length} materiales</span>${money ? `<span class="tag">${fMon(imp)} a precio de presupuesto</span>` : ''}</h2><div class="tw"><table class="t"><tr><th>Material</th><th class="n">Consumo</th><th class="n">Explosión total</th><th>% de la explosión</th></tr>${L.map(x => { const b = x.id ? bal(x.id) : null; return `<tr><td class="d">${esc(x.d)}</td><td class="n">${fCant(x.c)} ${esc(x.u)}</td><td class="n">${b ? fCant(b.pres) : '—'}</td><td>${b && b.pres ? barra(x.c, b.pres) : ''}</td></tr>`; }).join('')}</table></div></div>`; }).join('') : '<div class="card empty">Todavía no hay salidas a obra.</div>'}`;
  $('#rcX').onclick = () => exportar(`Consumo por frente ${S.obra.clave}`, [{ name: 'Consumo por frente', rows: [['Frente', 'Clave', 'Material', 'Unidad', 'Consumo', 'Explosión total'].concat(money ? ['Importe (precio presupuesto)'] : [])].concat(Object.entries(F).flatMap(([fr, m]) => Object.values(m).map(x => [fr, (insumo(x.id) || {}).clave || '', x.d, x.u, r4(x.c), x.id ? bal(x.id).pres : ''].concat(money ? [r4(x.c * (x.id ? bal(x.id).pu_pres : 0))] : [])))), widths: [30, 16, 55, 8, 10, 12, 16], money: money ? [6] : [], wrap: [0, 2] }]);
}
function avancePorCapitulo() {
  const C = {}; const presIns = {};
  S.d.presupuesto.forEach(p => { presIns[p.insumo_id] = (presIns[p.insumo_id] || 0) + num(p.cantidad); });
  S.d.presupuesto.forEach(p => { const k = (p.capitulo || 'SIN CAPÍTULO').split(' › ')[0]; const c = C[k] || (C[k] = { pres: 0, comp: 0, rec: 0 }); const b = bal(p.insumo_id); const part = presIns[p.insumo_id] ? num(p.cantidad) / presIns[p.insumo_id] : 0;
    c.pres += num(p.cantidad) * num(p.costo_unitario); c.comp += b.imp_comp * part; c.rec += (b.comp ? b.ent / b.comp : 0) * b.imp_comp * part; });
  return C;
}
function repCapitulo(W) {
  const C = avancePorCapitulo(); const money = can.money();
  W.innerHTML = `<div class="row" style="margin-bottom:12px"><span class="sm">Cuánto se ha comprado de cada capítulo contra su presupuesto. Si un insumo está en varios capítulos, lo comprado se reparte según su cantidad en cada uno.</span><span class="sp"></span>${btnX('rkX')}</div>
    <div class="card"><div class="cap-b">${Object.entries(C).map(([k, c]) => `<div class="cb"><div class="row"><b>${esc(k)}</b><span class="sp"></span><span class="sm">${fPct(c.comp, c.pres)} comprado</span></div><div class="bar big"><i class="${c.comp > c.pres + 0.01 ? 'b' : c.comp / (c.pres || 1) > 0.9 ? 'w' : ''}" style="width:${Math.min(100, c.pres ? c.comp / c.pres * 100 : 0)}%"></i></div>${money ? `<div class="xs">Presupuesto ${fMon(c.pres)} · comprado ${fMon(c.comp)} · recibido ${fMon(c.rec)} · por comprar ${fMon(Math.max(0, c.pres - c.comp))}</div>` : ''}</div>`).join('') || '<div class="empty">Sin presupuesto.</div>'}</div></div>`;
  $('#rkX').onclick = () => exportar(`Avance por capitulo ${S.obra.clave}`, [{ name: 'Avance', rows: [['Capítulo', 'Presupuesto', 'Comprado', 'Recibido', 'Por comprar', '% comprado']].concat(Object.entries(C).map(([k, c]) => [k, r4(c.pres), r4(c.comp), r4(c.rec), r4(Math.max(0, c.pres - c.comp)), c.pres ? Math.round(c.comp / c.pres * 1000) / 10 : 0])), widths: [40, 16, 16, 16, 16, 12], money: [1, 2, 3, 4] }]);
}
function repPrestamos(W) { vistaPrestamos(W); const a = $$('.card.act', W); a.forEach(x => x.closest('.grid') && x.closest('.grid').remove()); }
function repCierre(W) {
  const money = can.money();
  const R = Object.values(S.B).map(b => ({ b, i: insumo(b.insumo_id) || {} })).sort((a, b) => b.b.imp_pres - a.b.imp_pres);
  const t = R.reduce((a, x) => { a.pres += x.b.imp_pres; a.comp += x.b.imp_comp; a.sobr += Math.max(0, x.b.exist) * x.b.pu_pres; a.falt += Math.max(0, x.b.pres - x.b.ent) * x.b.pu_pres; return a; }, { pres: 0, comp: 0, sobr: 0, falt: 0 });
  const SD = saldosPrestamo(); const pend = Object.values(SD).flatMap(m => Object.values(m)).filter(x => x.nosDeben > EPS || x.debemos > EPS).length;
  W.innerHTML = `<div class="row" style="margin-bottom:12px"><span class="sm">Resumen para cerrar el contrato ${esc(S.obra.contrato || S.obra.clave)}: lo que sobra en almacén, lo que faltó por recibir y la diferencia contra presupuesto.</span><span class="sp"></span>${btnX('rzX')}</div>
    ${money ? `<div class="grid g4 kp" style="margin-bottom:14px"><div class="kpi hero"><div class="l">Presupuesto materiales</div><div class="v">${fMon(t.pres)}</div></div><div class="kpi"><div class="l">Comprado</div><div class="v">${fMon(t.comp)}</div><div class="s">diferencia ${fMon(t.pres - t.comp)}</div></div><div class="kpi warn"><div class="l">Sobrante en almacén</div><div class="v">${fMon(t.sobr)}</div><div class="s">a precio de presupuesto</div></div><div class="kpi ${pend ? 'bad' : ''}"><div class="l">Préstamos sin cerrar</div><div class="v">${pend}</div></div></div>` : ''}
    <div class="tw"><table class="t"><tr><th>Insumo</th><th class="n">Explosión</th><th class="n">Comprado</th><th class="n">Recibido</th><th class="n">Consumido</th><th class="n">Sobrante</th><th class="n">Faltó recibir</th>${money ? '<th class="n">Diferencia $</th>' : ''}</tr>${R.map(x => { const b = x.b; return `<tr><td class="d">${esc(x.i.descripcion)}<div class="xs mono">${esc(x.i.clave)}</div></td><td class="n">${fCant(b.pres)}</td><td class="n">${fCant(b.comp)}</td><td class="n">${fCant(b.ent)}</td><td class="n">${fCant(b.sal)}</td><td class="n">${b.exist > EPS ? '<b>' + fCant(b.exist) + '</b>' : '—'}</td><td class="n">${b.pres - b.ent > EPS ? fCant(b.pres - b.ent) : '—'}</td>${money ? `<td class="n" style="color:${b.imp_pres - b.imp_comp < -0.01 ? 'var(--bad)' : 'var(--ok)'}">${fMon(b.imp_pres - b.imp_comp)}</td>` : ''}</tr>`; }).join('')}</table></div>`;
  $('#rzX').onclick = () => {
    const resumen = [['CIERRE DE CONTRATO'], ['Obra', S.obra.nombre], ['Contrato', S.obra.contrato || S.obra.clave], ['Fecha', fFecha(hoyISO())]].concat(money ? [['Presupuesto materiales', r4(t.pres)], ['Comprado', r4(t.comp)], ['Diferencia', r4(t.pres - t.comp)], ['Sobrante en almacén (precio presupuesto)', r4(t.sobr)]] : []).concat([['Préstamos sin cerrar', pend]]);
    const det = [['Clave', 'Insumo', 'Unidad', 'Explosión', 'Comprado', 'Recibido', 'Consumido', 'Sobrante', 'Faltó recibir'].concat(money ? ['Importe presupuesto', 'Importe comprado', 'Diferencia'] : [])].concat(R.map(x => { const b = x.b; return [x.i.clave, x.i.descripcion, x.i.unidad, b.pres, b.comp, b.ent, b.sal, Math.max(0, b.exist), Math.max(0, r4(b.pres - b.ent))].concat(money ? [r4(b.imp_pres), r4(b.imp_comp), r4(b.imp_pres - b.imp_comp)] : []); }));
    exportar(`Cierre de contrato ${S.obra.contrato || S.obra.clave}`, [{ name: 'Resumen', rows: resumen, header: false, widths: [40, 30] }, { name: 'Detalle', rows: det, widths: [16, 55, 8, 11, 11, 11, 11, 11, 11, 16, 16, 16], money: money ? [9, 10, 11] : [], wrap: [1] }]);
  };
}


// ===== BALANCE =====
VIEWS.balance = (V, sub) => {
  const money = can.money();
  V.innerHTML = `<div class="row" style="margin-bottom:10px"><input class="i" id="baQ" placeholder="Buscar insumo…" style="max-width:300px">
    <div class="tabs" id="baT" style="margin:0"><button data-f="todos">Todos</button><button data-f="mov">Con compras</button><button data-f="excedidos">Excedidos</button><button data-f="fuera">Fuera de explosión</button></div><span class="sp"></span><button class="btn" id="baX">Descargar Excel</button></div><div id="baK"></div><div id="baR"></div>`;
  let f = sub || 'todos';
  const all = Object.values(S.B).map(b => ({ b, i: insumo(b.insumo_id) || {} }));
  const pintar = () => {
    $$('#baT button').forEach(x => x.classList.toggle('on', x.dataset.f === f));
    const q = $('#baQ').value.trim().toUpperCase();
    const rows = all.filter(x => (f === 'todos' || (f === 'mov' && (x.b.comp > 0 || x.b.req > 0)) || (f === 'excedidos' && x.b.exc && x.b.comp > 0) || (f === 'fuera' && x.b.pres <= 0)) && (!q || (x.i.clave + ' ' + x.i.descripcion).toUpperCase().includes(q)))
      .sort((a, b) => (b.b.exc - a.b.exc) || (b.b.imp_pres - a.b.imp_pres));
    const tp = all.reduce((a, x) => a + x.b.imp_pres, 0), tc = all.reduce((a, x) => a + x.b.imp_comp, 0), ne = all.filter(x => x.b.exc && x.b.comp > 0).length;
    $('#baK').innerHTML = money ? `<div class="grid g4" style="margin-bottom:12px"><div class="kpi"><div class="l">Presupuesto</div><div class="v">${fMon(tp)}</div></div><div class="kpi"><div class="l">Comprado</div><div class="v">${fMon(tc)}</div><div class="s">${fPct(tc, tp)}</div></div><div class="kpi"><div class="l">Por comprar</div><div class="v">${fMon(Math.max(0, tp - tc))}</div></div><div class="kpi ${ne ? 'bad' : ''}"><div class="l">Excedidos</div><div class="v">${ne}</div></div></div>` : '';
    $('#baR').innerHTML = rows.length ? `<div class="tw"><table class="t"><tr><th>Insumo</th><th class="n">Explosión</th><th class="n">Pedido</th><th class="n">Comprado</th><th class="n">Recibido</th><th class="n">Entregado</th><th class="n">Existencia</th><th class="n">Por comprar</th>${money ? '<th class="n">Importe pres.</th><th class="n">Importe comprado</th><th class="n">Diferencia</th>' : ''}<th>Avance</th></tr>
      ${rows.map(x => { const b = x.b; const dif = b.imp_pres - b.imp_comp; return `<tr class="click ${b.exc && b.comp > 0 ? 'xbad' : ''}" data-id="${x.i.id}"><td class="d">${esc(x.i.descripcion)}<div class="xs"><span class="mono">${esc(x.i.clave)}</span> · ${esc(x.i.unidad)}${b.exc_cant && b.comp > 0 ? ' · <b style="color:var(--bad)">cantidad excedida</b>' : ''}${b.exc_imp && b.comp > 0 ? ' · <b style="color:var(--bad)">importe excedido</b>' : ''}${b.pres <= 0 ? ' · <b style="color:var(--bad)">fuera de explosión</b>' : ''}</div></td>
        <td class="n">${fCant(b.pres)}</td><td class="n ${b.exc_req ? '" style="color:var(--bad)' : ''}">${fCant(b.req)}</td><td class="n">${fCant(b.comp)}</td><td class="n">${fCant(b.ent)}</td><td class="n">${fCant(b.sal)}</td><td class="n">${fCant(b.exist)}</td><td class="n">${fCant(Math.max(0, b.pres - b.comp))}</td>
        ${money ? `<td class="n">${fMon(b.imp_pres)}</td><td class="n">${fMon(b.imp_comp)}</td><td class="n" style="color:${dif < -0.01 ? 'var(--bad)' : 'var(--ok)'}">${fMon(dif)}</td>` : ''}<td>${barra(b.comp, b.pres)}</td></tr>`; }).join('')}</table></div>` : '<div class="card empty">Nada que mostrar con este filtro.</div>';
    $$('#baR tr.click').forEach(tr => tr.onclick = () => verInsumo(tr.dataset.id));
  };
  $$('#baT button').forEach(b => b.onclick = () => { f = b.dataset.f; pintar(); });
  $('#baQ').oninput = pintar; pintar();
  $('#baX').onclick = () => {
    const hd = ['Clave', 'Insumo', 'Unidad', 'Explosión', 'Pedido', 'Comprado', 'Recibido', 'Entregado', 'Existencia', 'Por comprar'].concat(money ? ['Importe presupuesto', 'Importe comprado', 'Diferencia'] : []).concat(['Alarma']);
    const rows = all.sort((a, b) => b.b.imp_pres - a.b.imp_pres).map(x => { const b = x.b; return [x.i.clave, x.i.descripcion, x.i.unidad, b.pres, b.req, b.comp, b.ent, b.sal, b.exist, Math.max(0, b.pres - b.comp)].concat(money ? [r4(b.imp_pres), r4(b.imp_comp), r4(b.imp_pres - b.imp_comp)] : []).concat([b.pres <= 0 ? 'FUERA DE EXPLOSIÓN' : (b.exc && b.comp > 0 ? 'EXCEDIDO' : '')]); });
    exportar(`Balance ${S.obra.clave} ${fFecha(hoyISO()).replace(/\//g, '-')}`, [{ name: 'Balance', rows: [hd, ...rows], widths: [20, 55, 8, 11, 11, 11, 11, 11, 11, 11, 16, 16, 16, 18], money: money ? [10, 11, 12] : [], wrap: [1] }]);
  };
};

// ===== USUARIOS Y PERMISOS =====
const PERM_TABLA = ['crear_requisa', 'ver_todas_requisas', 'autorizar_requisa', 'ver_oc', 'crear_oc', 'autorizar_oc', 'autorizar_oc_excedida', 'almacen', 'ver_explosion', 'ver_precios', 'ver_balance', 'ver_reportes', 'ver_personal', 'checar_asistencia', 'corregir_asistencia', 'capturar_he', 'autorizar_he', 'ver_nomina', 'cerrar_nomina', 'ver_sueldos', 'cerrar_semana', 'nomina_mex', 'ver_cuentas', 'ver_documentos', 'importar_integra', 'ver_estimaciones', 'hacer_estimaciones', 'autorizar_estimaciones', 'admin_usuarios'];
VIEWS.usuarios = (V, sub) => {
  if (!can.admin()) { V.innerHTML = '<div class="alert bad">Sin permiso.</div>'; return; }
  const tab = sub === 'obras' ? 'obras' : 'personas';
  V.innerHTML = `<div class="tabs"><button class="${tab === 'personas' ? 'on' : ''}" onclick="location.hash='usuarios'">Personas y permisos</button><button class="${tab === 'obras' ? 'on' : ''}" onclick="location.hash='usuarios/obras'">Obras</button></div><div id="usV"></div>`;
  if (tab === 'obras') return vistaObras($('#usV'));
  const W = $('#usV');
  W.innerHTML = `<div class="row" style="margin-bottom:12px"><input class="i" id="usQ" placeholder="Buscar persona o usuario…" style="max-width:300px">
    <select class="i" id="usO" style="max-width:240px"><option value="">Todas las obras</option>${S.d.obras.map(o => `<option value="${o.id}">${esc(o.nombre)}</option>`).join('')}</select>
    <select class="i" id="usR" style="max-width:220px"><option value="">Todos los puestos</option>${Object.entries(ROLES).map(([k, r]) => `<option value="${k}">${r.n}</option>`).join('')}</select>
    <span class="sp"></span><button class="btn p" id="usN">${ic('plus', 18)} Nuevo usuario</button></div>
    <div class="alert info">Toca un cuadro para <b>dar o quitar</b> ese permiso a la persona. Cada puesto trae sus permisos; los que cambiaste tú quedan marcados con un punto negro.</div>
    <div id="usT"></div>`;
  const pintar = () => {
    const q = $('#usQ').value.trim().toUpperCase(), ob = $('#usO').value, rr = $('#usR').value;
    const rows = S.d.perfiles.filter(p => (!q || (p.nombre + ' ' + (p.usuario || '')).toUpperCase().includes(q)) && (!rr || p.rol === rr) && (!ob || ['director', 'gerente'].includes(p.rol) || (p.obras || []).includes(ob)));
    if (window.innerWidth < 860) {
      $('#usT').innerHTML = rows.map(p => `<div class="card uc ${p.activo === false ? 'off' : ''}"><div class="row"><div class="av">${esc((p.nombre || '?').split(' ').map(x => x[0]).slice(0, 2).join(''))}</div><div style="flex:1"><b>${esc(p.nombre)}</b><div class="xs">${esc(ROLES[p.rol] ? ROLES[p.rol].n : p.rol)} · <span class="mono">${esc(p.usuario || '—')}</span></div><div class="xs">${['director', 'gerente'].includes(p.rol) ? 'Todas las obras' : ((p.obras || []).map(id => esc(((S.d.obras.find(o => o.id === id) || {}).contrato) || (S.d.obras.find(o => o.id === id) || {}).clave || '')).join(', ') || 'Sin obra')}</div></div><button class="btn sm" data-e="${p.id}">${ic('edit', 16)}</button></div>
        <div class="ucp">${PERM_TABLA.map(k => { const on = permDe(k, p); const ov = p.permisos && (k in p.permisos); return `<button class="chip ${on ? 'on' : ''} ${ov ? 'ov' : ''}" data-u="${p.id}" data-k="${k}">${on ? ic('check', 14) : ''}${esc(PERMS.find(x => x[0] === k)[2])}</button>`; }).join('')}</div></div>`).join('') || '<div class="card empty">Sin personas.</div>';
    } else
    $('#usT').innerHTML = `<div class="tw"><table class="t pm"><tr><th>Persona</th>${PERM_TABLA.map(k => `<th class="c"><span>${esc(PERMS.find(p => p[0] === k)[2])}</span></th>`).join('')}<th></th></tr>
      ${rows.map(p => `<tr class="${p.activo === false ? 'off' : ''}"><td class="who"><div class="av">${esc((p.nombre || '?').split(' ').map(x => x[0]).slice(0, 2).join(''))}</div><div><b>${esc(p.nombre)}</b><div class="xs">${esc(ROLES[p.rol] ? ROLES[p.rol].n : p.rol)} · <span class="mono">${esc(p.usuario || '—')}</span>${p.activo === false ? ' · <span class="tag">inactivo</span>' : ''}</div><div class="xs">${['director', 'gerente'].includes(p.rol) ? 'Todas las obras' : ((p.obras || []).map(id => { const o = S.d.obras.find(x => x.id === id) || {}; return esc(o.contrato || o.clave || ''); }).join(', ') || 'Sin obra')}</div></div></td>
        ${PERM_TABLA.map(k => { const on = permDe(k, p); const ov = p.permisos && (k in p.permisos); return `<td class="c"><button class="tg ${on ? 'on' : ''} ${ov ? 'ov' : ''}" data-u="${p.id}" data-k="${k}" title="${esc(PERMS.find(x => x[0] === k)[1])}" aria-pressed="${on}">${on ? ic('check', 16) : ''}</button></td>`; }).join('')}
        <td class="n"><button class="btn sm" data-e="${p.id}">${ic('edit', 16)} Editar</button></td></tr>`).join('')}</table></div>`;
    $$('#usT [data-k]').forEach(b => b.onclick = async () => {
      const p = byId('perfiles', b.dataset.u), k = b.dataset.k;
      if (p.id === S.me.id && k === 'admin_usuarios') return toast('No puedes quitarte a ti mismo el permiso de usuarios');
      const nuevo = !permDe(k, p); const ps = { ...(p.permisos || {}) };
      if (nuevo === (BASE[p.rol] || []).includes(k)) delete ps[k]; else ps[k] = nuevo;
      b.disabled = true;
      try { await DB.update('perfiles', p.id, { permisos: ps }); p.permisos = ps; await log('perfiles', p.id, 'permiso', `${nuevo ? 'Se dio' : 'Se quitó'} "${PERMS.find(x => x[0] === k)[1]}" a ${p.nombre}`); if (p.id === S.me.id) S.me.permisos = ps; pintar(); }
      catch (e) { toast('No se pudo: ' + e.message, 4000); b.disabled = false; }
    });
    $$('#usT [data-e]').forEach(b => b.onclick = () => editarUsuario(byId('perfiles', b.dataset.e)));
  };
  $('#usQ').oninput = pintar; $('#usO').onchange = pintar; $('#usR').onchange = pintar; pintar();
  $('#usN').onclick = () => editarUsuario(null);
};
function editarUsuario(p) {
  const nuevo = !p; const ps = { ...((p && p.permisos) || {}) };
  modal(`<h3 class="mh">${ic('users')} ${nuevo ? 'Nuevo usuario' : esc(p.nombre)}</h3>
    <div class="grid g2 st">
      <label class="f">Nombre completo<input class="i" id="euN" value="${esc(p ? p.nombre : '')}"></label>
      <label class="f">Usuario (para entrar)<input class="i" id="euU" value="${esc(p ? p.usuario || '' : '')}" ${nuevo ? '' : 'readonly'} autocapitalize="none" placeholder="pedro.lopez"></label>
      <label class="f">Puesto<select class="i" id="euR">${Object.entries(ROLES).map(([k, r]) => `<option value="${k}" ${p && p.rol === k ? 'selected' : (!p && k === 'supervisor' ? 'selected' : '')}>${r.n}</option>`).join('')}</select></label>
      ${nuevo ? `<label class="f">NIP (6 números)<div class="row" style="flex-wrap:nowrap;margin-top:5px"><input class="i nip" id="euP" value="${genNip()}" inputmode="numeric" maxlength="6"><button class="btn sm" type="button" id="euG">Otro</button></div></label>` : `<div class="f">NIP<div class="row" style="margin-top:5px"><button class="btn sm" type="button" id="euCN">${ic('key', 16)} Cambiar NIP</button></div></div>`}
    </div>
    <div class="sec-t">Obras que puede ver</div>
    <div class="pick">${S.d.obras.map(o => `<label class="pk"><input type="checkbox" class="euO" value="${o.id}" ${p ? ((p.obras || []).includes(o.id) ? 'checked' : '') : (S.obra && S.obra.id === o.id ? 'checked' : '')}><span><b>${esc(o.nombre)}</b><small>Contrato ${esc(o.contrato || o.clave)}${o.ubicacion ? ' · ' + esc(o.ubicacion) : ''}</small></span></label>`).join('')}</div>
    <div class="sec-t row">Permisos <span class="sp"></span><button class="btn sm" type="button" id="euRs">Usar los de su puesto</button></div>
    <div class="perms" id="euPs"></div>
    ${nuevo ? '' : `<label class="pk" style="margin-top:10px"><input type="checkbox" id="euA" ${p.activo !== false ? 'checked' : ''}><span><b>Activo</b><small>Si lo desactivas ya no puede entrar.</small></span></label>`}
    <div class="row" style="margin-top:16px"><span class="sp"></span><button class="btn" id="euX">Cancelar</button><button class="btn p" id="euOk">${nuevo ? 'Crear usuario' : 'Guardar'}</button></div>`, (box, close) => {
    const rolSel = () => $('#euR', box).value;
    const pintarP = () => { const r = rolSel(); $('#euPs', box).innerHTML = PERMS.map(([k, d]) => { const on = (k in ps) ? ps[k] : (BASE[r] || []).includes(k); return `<label class="pm-i ${k in ps ? 'ov' : ''}"><input type="checkbox" data-k="${k}" ${on ? 'checked' : ''}><span class="sw"></span>${esc(d)}</label>`; }).join('');
      $$('#euPs [data-k]', box).forEach(c => c.onchange = () => { const k = c.dataset.k; if (c.checked === (BASE[rolSel()] || []).includes(k)) delete ps[k]; else ps[k] = c.checked; pintarP(); }); };
    pintarP();
    $('#euR', box).onchange = pintarP;
    $('#euRs', box).onclick = () => { Object.keys(ps).forEach(k => delete ps[k]); pintarP(); };
    if ($('#euG', box)) $('#euG', box).onclick = () => $('#euP', box).value = genNip();
    if (nuevo) $('#euN', box).oninput = () => { if (!$('#euU', box)._t) $('#euU', box).value = sugUsuario($('#euN', box).value); };
    if (nuevo) $('#euU', box).oninput = () => $('#euU', box)._t = true;
    if ($('#euCN', box)) $('#euCN', box).onclick = () => cambiarNipModal(p);
    $('#euX', box).onclick = close;
    $('#euOk', box).onclick = async e => {
      const nombre = $('#euN', box).value.trim().toUpperCase(), r = rolSel(), obras = $$('.euO', box).filter(c => c.checked).map(c => c.value);
      if (!nombre) return toast('Falta el nombre');
      if (p && p.id === S.me.id && (ps.admin_usuarios === false || (!('admin_usuarios' in ps) && !(BASE[r] || []).includes('admin_usuarios')))) return toast('No puedes quitarte a ti mismo el permiso de usuarios');
      if (nuevo) {
        const usuario = $('#euU', box).value.trim().toLowerCase(), nip = $('#euP', box).value.trim();
        if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) return toast('Usuario: letras, números, punto o guion (3 a 30)');
        if (!/^[0-9]{6}$/.test(nip)) return toast('El NIP debe ser de 6 números');
        await accion(e.target, async () => {
          const id = await DB.crearUsuario(usuario, nip, nombre, r, obras);
          if (Object.keys(ps).length) await DB.update('perfiles', id, { permisos: ps });
          if (MODO_DEMO) await log('perfiles', id, 'crear', `Alta de usuario ${usuario} (${ROLES[r].n}) por ${S.me.nombre}`);
        });
        close(); mostrarAccesos([{ nombre, usuario, nip, rol: r }]); ir('usuarios');
      } else {
        await accion(e.target, async () => { await DB.update('perfiles', p.id, { nombre, rol: r, obras, permisos: ps, activo: $('#euA', box).checked }); await log('perfiles', p.id, 'editar', `Usuario ${p.usuario || p.nombre} actualizado por ${S.me.nombre}`); });
        if (p.id === S.me.id) S.me = { ...S.me, nombre, rol: r, obras, permisos: ps };
        close(); toast('Guardado'); ir('usuarios');
      }
    };
  });
}
function cambiarNipModal(p) {
  modal(`<h3 class="mh">${ic('key')} Nuevo NIP · ${esc(p.nombre)}</h3><label class="f">NIP (6 números)<div class="row" style="flex-wrap:nowrap;margin-top:5px"><input class="i nip" id="cnP" value="${genNip()}" inputmode="numeric" maxlength="6"><button class="btn sm" id="cnG" type="button">Otro</button></div></label>
    <div class="row" style="margin-top:16px"><span class="sp"></span><button class="btn" id="cnX">Cancelar</button><button class="btn p" id="cnOk">Cambiar NIP</button></div>`, (box, close) => {
    $('#cnG', box).onclick = () => $('#cnP', box).value = genNip(); $('#cnX', box).onclick = close;
    $('#cnOk', box).onclick = async e => { const nip = $('#cnP', box).value.trim(); if (!/^[0-9]{6}$/.test(nip)) return toast('El NIP debe ser de 6 números');
      await accion(e.target, () => DB.cambiarNip(p.id, nip)); close(); mostrarAccesos([{ nombre: p.nombre, usuario: p.usuario, nip, rol: p.rol }]); };
  });
}
function vistaObras(W) {
  W.innerHTML = `<div class="row" style="margin-bottom:12px"><span class="sp"></span><button class="btn p" id="obN">${ic('plus', 18)} Nueva obra</button></div>
    <div class="grid g3">${S.d.obras.map(o => { const eq = S.d.perfiles.filter(p => (p.obras || []).includes(o.id)); const dir = byId('perfiles', o.director_id);
      return `<div class="card obra"><div class="ob-top"><span class="tag br">Contrato ${esc(o.contrato || o.clave)}</span>${o.proyecto ? `<span class="tag">${esc(o.proyecto)}</span>` : ''}${S.obra && S.obra.id === o.id ? '<span class="tag ok">Abierta</span>' : ''}</div>
        <h3>${esc(o.nombre)}</h3>
        <div class="ob-l">${ic('pin', 16)} ${esc(o.ubicacion || 'Sin ubicación')}</div>
        ${o.cliente ? `<div class="ob-l">${ic('building', 16)} ${esc(o.cliente)}</div>` : ''}
        ${o.monto_contrato != null && o.monto_contrato !== '' ? `<div class="ob-l">${ic('money', 16)} ${fMon(o.monto_contrato)}</div>` : ''}
        <div class="ob-l">${ic('users', 16)} Director: <b>${esc(dir ? dir.nombre : '—')}</b></div>
        ${o.fecha_inicio || o.fecha_fin ? `<div class="ob-l xs">${fFecha(o.fecha_inicio) || '¿?'} → ${fFecha(o.fecha_fin) || '¿?'}</div>` : ''}
        <div class="ob-eq">${eq.length ? eq.map(p => `<span class="tag" title="${esc(ROLES[p.rol] ? ROLES[p.rol].n : '')}">${esc(p.nombre.split(' ').slice(0, 2).join(' '))}</span>`).join('') : '<span class="xs">Sin equipo asignado</span>'}</div>
        <div class="row" style="margin-top:10px"><button class="btn sm" data-o="${o.id}">${ic('edit', 16)} Editar obra y equipo</button></div></div>`; }).join('')}</div>`;
  $('#obN').onclick = nuevaObra;
  $$('[data-o]', W).forEach(b => b.onclick = () => formObra(byId('obras', b.dataset.o)));
}

// =====================================================================
// RECURSOS HUMANOS: trabajadores (Integra), asistencia, horas extras, nómina
// =====================================================================
const CFG_RH_DEF = { diurno: { entrada: '08:00', salida: '18:00' }, nocturno: { entrada: '18:00', salida: '08:00' }, corte: 13, tolerancia: 15, redondeo: 0.5, incompleto: 0, excluir: ['MEX'], periodo: { tipo: 'quincena', base: '' }, factor_he: 1, horas_jornada: 8, ubic: { modo: 'registrar', lat: null, lng: null, radio: 500, usb_libre: true } };
const cfgRH = () => { const c = (S.obra && S.obra.config_rh) || {}; return { ...CFG_RH_DEF, ...c, diurno: { ...CFG_RH_DEF.diurno, ...(c.diurno || {}) }, nocturno: { ...CFG_RH_DEF.nocturno, ...(c.nocturno || {}) }, periodo: { ...CFG_RH_DEF.periodo, ...(c.periodo || {}) }, ubic: { ...CFG_RH_DEF.ubic, ...(c.ubic || {}) } }; };
const trab = id => (S.d.trabajadores || []).find(t => t.id === id);
const trabObra = () => (S.d.trabajadores || []).filter(t => t.obra_id === S.obra.id);
const priv = id => (S.d.trab_priv || []).find(p => p.trabajador_id === id) || {};
const hhmm = v => { if (!v) return ''; const d = new Date(v); return isNaN(d) ? '' : d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false }); };
const isoLocal = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const sumDias = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoLocal(d); };
const diaSem = iso => ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'][new Date(iso + 'T12:00:00').getDay()];
const rangoDias = (a, b) => { const out = []; for (let d = a; d <= b; d = sumDias(d, 1)) out.push(d); return out; };
const asisDe = (tid, f) => (S.d.asistencias || []).find(a => a.trabajador_id === tid && a.fecha === f);
const normNo = s => String(s ?? '').trim().replace(/^0+(?=\d)/, '').toUpperCase();

// Periodos de pago: quincena (1-15 / 16-fin de mes) o catorcena (cada 14 días desde una fecha base)
function periodos(n = 8) {
  const c = cfgRH(), hoy = hoyISO(), out = [];
  if (c.periodo.tipo === 'catorcena' && c.periodo.base) {
    const base = new Date(c.periodo.base + 'T12:00:00'), h = new Date(hoy + 'T12:00:00');
    const k = Math.floor((h - base) / 86400000 / 14);
    for (let i = k; i > k - n; i--) { const ini = sumDias(c.periodo.base, i * 14); out.push({ inicio: ini, fin: sumDias(ini, 13) }); }
  } else {
    let [y, m] = hoy.split('-').map(Number); let mitad = +hoy.slice(8) <= 15 ? 1 : 2;
    for (let i = 0; i < n; i++) {
      const mm = String(m).padStart(2, '0'); const ult = new Date(y, m, 0).getDate();
      out.push(mitad === 1 ? { inicio: `${y}-${mm}-01`, fin: `${y}-${mm}-15` } : { inicio: `${y}-${mm}-16`, fin: `${y}-${mm}-${ult}` });
      if (mitad === 2) mitad = 1; else { mitad = 2; m--; if (!m) { m = 12; y--; } }
    }
  }
  return out;
}
async function asegurarRango(desde) {
  if (S.rhDesde && desde >= S.rhDesde) return;
  const r = await DB.rangoRH(S.obra.id, desde); S.d.asistencias = r.asistencias; S.d.horas_extras = r.horas_extras; S.rhDesde = desde;
}

// ----- Escáner / checador -----
function numeroDeQR(txt) {
  const s = String(txt || '').trim(); const m = /no[^a-z0-9]{0,2}(\d{1,6})/i.exec(s); if (m) return normNo(m[1]);
  const d = /^\s*(\d{1,8})\s*$/.exec(s); if (d) return normNo(d[1]);
  const e = /(\d{2,8})/.exec(s); return e ? normNo(e[1]) : '';
}
let _beepCtx = null;
function beep(ok) { try { _beepCtx = _beepCtx || new (window.AudioContext || window.webkitAudioContext)(); const o = _beepCtx.createOscillator(), g = _beepCtx.createGain(); o.frequency.value = ok ? 880 : 220; g.gain.value = 0.08; o.connect(g); g.connect(_beepCtx.destination); o.start(); o.stop(_beepCtx.currentTime + (ok ? 0.12 : 0.35)); } catch (e) { } }
async function marcar(no, origen) {
  const c = cfgRH(); const t = (S.d.trabajadores || []).find(x => normNo(x.no_empleado) === no);
  const ub = revisarUbic(origen); if (!ub.ok) return { ok: false, t, msg: ub.msg };
  if (!t) return { ok: false, msg: `No. ${no} no está en la lista de trabajadores` };
  if (t.estatus === 'baja') return { ok: false, t, msg: `${t.nombre} está dado de BAJA en Integra` };
  if (t.obra_id !== S.obra.id) { const o = S.d.obras.find(x => x.id === t.obra_id); return { ok: false, t, msg: `${t.nombre} pertenece a ${o ? 'contrato ' + (o.contrato || o.clave) : 'ningún contrato'}` }; }
  const ahora = new Date(), hoy = isoLocal(ahora), ayer = sumDias(hoy, -1), h = ahora.getHours();
  let fecha = hoy, tipo = 'entrada';
  if (t.horario === 'nocturno') {
    const a = asisDe(t.id, ayer);
    if (h < c.corte && a && a.entrada && !a.salida) { fecha = ayer; tipo = 'salida'; }
    else if (h < c.corte) { fecha = ayer; tipo = 'salida'; }
    else { const b = asisDe(t.id, hoy); tipo = b && b.entrada ? 'salida' : 'entrada'; }
  } else { const a = asisDe(t.id, hoy); tipo = a && a.entrada ? 'salida' : 'entrada'; if (!a && h >= c.corte) tipo = 'salida'; }
  const blq = bloqueoRH(fecha); if (blq) return { ok: false, t, msg: blq + ': avisa a RH' };
  const reg = asisDe(t.id, fecha);
  if (tipo === 'salida' && reg && reg.salida) return { ok: false, t, msg: `${t.nombre} ya tiene salida a las ${hhmm(reg.salida)}` };
  if (tipo === 'salida' && reg && reg.entrada && (ahora - new Date(reg.entrada)) < 20 * 60000) return { ok: false, t, msg: `${t.nombre} ya marcó entrada a las ${hhmm(reg.entrada)}` };
  const iso = ahora.toISOString();
  let row;
  const ubk = tipo === 'entrada' ? 'ubic_entrada' : 'ubic_salida';
  if (reg) row = await DB.update('asistencias', reg.id, { [tipo]: iso, [ubk]: ub.txt || null });
  else [row] = await DB.insert('asistencias', [{ obra_id: S.obra.id, trabajador_id: t.id, fecha, [tipo]: iso, [ubk]: ub.txt || null, origen, registrado_por: S.me.id }]);
  const L = S.d.asistencias || (S.d.asistencias = []); const k = L.findIndex(x => x.id === row.id); if (k >= 0) L[k] = row; else L.push(row);
  const tarde = tipo === 'entrada' ? retardoDe(t, fecha) : 0;
  return { ok: true, t, tipo, hora: hhmm(iso), fecha, tarde };
}
// Lee el QR de una foto (sirve en iPhone y Android). Usa el lector del navegador si existe; si no, jsQR.
let _jsqr = null;
function cargarJsQR() { if (window.jsQR) return Promise.resolve(window.jsQR); if (_jsqr) return _jsqr;
  _jsqr = new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js'; sc.onload = () => window.jsQR ? res(window.jsQR) : rej(new Error('No cargó el lector')); sc.onerror = () => { _jsqr = null; rej(new Error('Sin internet para cargar el lector de QR')); }; document.head.appendChild(sc); }); return _jsqr; }
async function leerQRdeFoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('No se pudo leer la foto')); i.src = url; });
    if ('BarcodeDetector' in window) { try { const c = await new BarcodeDetector({ formats: ['qr_code'] }).detect(img); if (c[0]) return c[0].rawValue; } catch (e) { } }
    const jsQR = await cargarJsQR();
    for (const max of [1000, 1600, 700]) { const r = Math.min(1, max / Math.max(img.width, img.height)); const cv = document.createElement('canvas'); cv.width = Math.round(img.width * r); cv.height = Math.round(img.height * r);
      const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0, cv.width, cv.height); const d = cx.getImageData(0, 0, cv.width, cv.height);
      const q = jsQR(d.data, d.width, d.height, { inversionAttempts: 'attemptBoth' }); if (q && q.data) return q.data; }
    return '';
  } finally { URL.revokeObjectURL(url); }
}
// ----- Retardos: hora de entrada contra su horario -----
function horaProg(t, fecha) { const c = cfgRH(), h = c[t.horario] || c.diurno; return new Date(fecha + 'T' + h.entrada + ':00'); }
function retardoDe(t, fecha) { // minutos tarde (0 si llegó a tiempo o dentro de la tolerancia)
  const a = asisDe(t.id, fecha); if (!a || !a.entrada) return 0;
  const min = Math.round((new Date(a.entrada) - horaProg(t, fecha)) / 60000); return min > cfgRH().tolerancia ? min : 0; }
function descuentoRetardo(min) { if (!(min > 0)) return 0; const red = cfgRH().redondeo || 0.5; return Math.max(red, Math.round(min / 60 / red) * red); }
const txtRet = min => min >= 60 ? `${Math.floor(min / 60)} h ${min % 60 ? (min % 60) + ' min' : ''}`.trim() : `${min} min`;
// HE de gente que llegó tarde y que todavía no tienen el descuento aplicado
function heConRetardo(desde, hasta, soloPend = true) {
  return (S.d.horas_extras || []).filter(h => h.obra_id === S.obra.id && h.fecha >= desde && h.fecha <= hasta && h.estado !== 'rechazada' && !h.sin_asistencia && num(h.horas) > 0)
    .map(h => { const t = trab(h.trabajador_id); if (!t) return null; const min = retardoDe(t, h.fecha); if (!min) return null; const a = asisDe(t.id, h.fecha);
      const desc = descuentoRetardo(min), aplicado = h.horas_capturadas != null && num(h.horas_capturadas) > num(h.horas);
      return { h, t, min, desc, aplicado, prog: hhmm(horaProg(t, h.fecha).toISOString()), entro: hhmm(a.entrada), salio: a.salida ? hhmm(a.salida) : '—', sug: Math.max(0, num(h.horas) - desc) }; })
    .filter(x => x && (!soloPend || !x.aplicado)).sort((a, b) => a.h.fecha < b.h.fecha ? -1 : 1);
}
async function aplicarDescuentos(L) {
  for (const x of L) { const nuevo = Math.max(0, num(x.h.horas) - x.desc); const r = await DB.update('horas_extras', x.h.id, { horas: nuevo, horas_capturadas: num(x.h.horas_capturadas ?? x.h.horas), retardo_min: x.min }); Object.assign(x.h, r || { horas: nuevo }); }
  await log('horas_extras', null, 'descuento', `Descuento por llegada tarde aplicado a ${L.length} registros por ${S.me.nombre}`);
}
function vistaRetardosHE(W) {
  const P = periodos(8); let p = S._rtP || 0;
  W.innerHTML = `<div class="row" style="margin-bottom:10px"><select class="i" id="rtP" style="max-width:260px">${P.map((x, k) => `<option value="${k}" ${k === p ? 'selected' : ''}>${fFecha(x.inicio)} – ${fFecha(x.fin)}</option>`).join('')}</select><select class="i" id="rtV" style="max-width:260px"><option value="he">Con horas extras sin descontar</option><option value="todo">Todas las llegadas tarde</option></select><span class="sp"></span>${perm('autorizar_he') ? '<button class="btn p" id="rtAll">Descontar a todos</button>' : ''}</div>
    <div class="xs" style="margin-bottom:8px">Llegada tarde = entró después de su horario (${esc(cfgRH().diurno.entrada)} diurno · ${esc(cfgRH().nocturno.entrada)} nocturno) más ${cfgRH().tolerancia} min de tolerancia. El descuento se redondea a ${cfgRH().redondeo} h (ej. 60 min tarde = 1 h menos de horas extras).</div><div id="rtR"></div>`;
  const pintar = async () => { p = S._rtP = +$('#rtP').value; const per = P[p]; await asegurarRango(per.inicio);
    if ($('#rtV').value === 'todo') {
      const L = []; rangoDias(per.inicio, per.fin).forEach(d => trabObra().forEach(t => { const m = retardoDe(t, d); if (m) { const a = asisDe(t.id, d); const he = (S.d.horas_extras || []).filter(h => h.trabajador_id === t.id && h.fecha === d && h.estado !== 'rechazada').reduce((s, h) => s + num(h.horas), 0); L.push({ d, t, m, prog: hhmm(horaProg(t, d).toISOString()), entro: hhmm(a.entrada), salio: a.salida ? hhmm(a.salida) : '—', he }); } }));
      $('#rtR').innerHTML = L.length ? `<div class="sm" style="margin-bottom:6px">${L.length} llegadas tarde</div><div class="tw"><table class="t"><tr><th>Fecha</th><th>No.</th><th>Trabajador</th><th class="c">Su entrada</th><th class="c">Ponchó entrada</th><th class="n">Tarde</th><th class="c">Ponchó salida</th><th class="n">HE ese día</th></tr>${L.map(x => `<tr><td>${fFecha(x.d)}</td><td class="mono">${esc(x.t.no_empleado)}</td><td><b>${esc(x.t.nombre)}</b><div class="xs">${esc(x.t.ajustero || '')}</div></td><td class="c">${x.prog}</td><td class="c"><b style="color:var(--bad)">${x.entro}</b></td><td class="n">${txtRet(x.m)}</td><td class="c">${x.salio}</td><td class="n">${x.he || ''}</td></tr>`).join('')}</table></div>` : '<div class="empty">Nadie llegó tarde en este periodo.</div>';
      return; }
    const L = heConRetardo(per.inicio, per.fin, false);
    $('#rtR').innerHTML = L.length ? `<div class="tw"><table class="t"><tr><th>Fecha</th><th>No.</th><th>Trabajador</th><th class="c">Su entrada</th><th class="c">Ponchó entrada</th><th class="n">Tarde</th><th class="c">Ponchó salida</th><th class="n">HE capturadas</th><th class="n">Descontar</th><th class="n">HE quedan</th><th></th></tr>${L.map(x => `<tr class="${x.aplicado ? '' : 'xwarn'}"><td>${fFecha(x.h.fecha)}</td><td class="mono">${esc(x.t.no_empleado)}</td><td><b>${esc(x.t.nombre)}</b><div class="xs">${esc(x.t.ajustero || '')} · ${x.h.estado}</div></td><td class="c">${x.prog}</td><td class="c"><b style="color:var(--bad)">${x.entro}</b></td><td class="n">${txtRet(x.min)}</td><td class="c">${x.salio}</td><td class="n">${x.aplicado ? `<s>${fCant(x.h.horas_capturadas)}</s>` : fCant(x.h.horas)}</td><td class="n">${x.aplicado ? '' : '−' + fCant(x.desc)}</td><td class="n"><b>${x.aplicado ? fCant(x.h.horas) : fCant(x.sug)}</b></td><td>${x.aplicado ? '<span class="tag ok">Descontado</span>' : perm('autorizar_he') ? `<button class="btn sm" data-ap="${x.h.id}">Descontar</button>` : ''}</td></tr>`).join('')}</table></div>` : '<div class="empty">No hay horas extras de gente que llegó tarde en este periodo.</div>';
    $$('[data-ap]', W).forEach(b => b.onclick = async () => { const x = L.find(y => y.h.id === b.dataset.ap); if (bloqueoRH(x.h.fecha)) return toast(bloqueoRH(x.h.fecha), 4500); try { await aplicarDescuentos([x]); toast('Descontado'); pintar(); } catch (er) { toast('No se pudo: ' + er.message, 4500); } });
  };
  $('#rtP').onchange = pintar; $('#rtV').onchange = pintar; pintar();
  if ($('#rtAll')) $('#rtAll').onclick = async e => { const per = P[p]; const L = heConRetardo(per.inicio, per.fin).filter(x => !bloqueoRH(x.h.fecha)); if (!L.length) return toast('No hay pendientes');
    if (await confirmar('Descontar por llegada tarde', `${L.length} registros: se restan ${fCant(L.reduce((s, x) => s + Math.min(x.desc, num(x.h.horas)), 0))} horas extras en total.`, { ok: 'Descontar' }) === null) return;
    await accion(e.target, () => aplicarDescuentos(L)); toast('Descuentos aplicados'); pintar(); };
}
// Elegir: descontar o no, al capturar horas de gente que llegó tarde
function preguntarRetardos(L) { // L: [{t, min, desc, horas}]
  return new Promise(res => modal(`<h3 class="mh">⏰ Llegaron tarde ese día</h3><div class="sm" style="margin-bottom:8px">Su entrada era antes. Lo normal es descontarles ese tiempo de las horas extras.</div><div class="tw" style="max-height:320px"><table class="t"><tr><th>Trabajador</th><th class="c">Entró</th><th class="n">Tarde</th><th class="n">Capturaste</th><th class="n">Quedan</th></tr>${L.map(x => `<tr><td><b>${esc(x.t.nombre)}</b></td><td class="c" style="color:var(--bad)"><b>${x.entro}</b> <span class="xs">(${x.prog})</span></td><td class="n">${txtRet(x.min)}</td><td class="n">${fCant(x.horas)}</td><td class="n"><b>${fCant(Math.max(0, x.horas - x.desc))}</b></td></tr>`).join('')}</table></div>
    <div class="row" style="margin-top:14px"><button class="btn" id="prX">Cancelar</button><span class="sp"></span><button class="btn" id="prN">Guardar sin descontar</button><button class="btn p" id="prS">Descontar y guardar</button></div>`, (box, close) => {
      $('#prX', box).onclick = () => { close(); res(null); }; $('#prN', box).onclick = () => { close(); res(false); }; $('#prS', box).onclick = () => { close(); res(true); }; }));
}
// ----- Ubicación de la obra al marcar -----
let POS = null, _posW = null;
function seguirUbicacion(cb) {
  if (!navigator.geolocation) { POS = { err: 'Este dispositivo no tiene GPS' }; cb && cb(); return; }
  if (_posW != null) { cb && cb(); return; }
  _posW = navigator.geolocation.watchPosition(p => { POS = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, t: Date.now() }; cb && cb(); },
    e => { POS = { err: e.code === 1 ? 'Permiso de ubicación negado: actívalo para este sitio' : 'No se pudo leer la ubicación' }; cb && cb(); }, { enableHighAccuracy: true, maximumAge: 30000, timeout: 20000 });
}
function pararUbicacion() { if (_posW != null) { navigator.geolocation.clearWatch(_posW); _posW = null; } }
function distM(a, b) { const R = 6371000, r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLn = (b.lng - a.lng) * r; const x = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLn / 2) ** 2; return Math.round(2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x))); }
function revisarUbic(origen) { // { ok, msg, txt }
  const u = cfgRH().ubic || {}; const modo = u.modo || 'registrar';
  if (modo === 'no') return { ok: true, txt: '' };
  if (origen === 'usb' && u.usb_libre !== false) return { ok: true, txt: 'kiosco / lector USB' };
  const fresco = POS && POS.lat != null && Date.now() - POS.t < 120000;
  if (!fresco) return modo === 'exigir' ? { ok: false, msg: (POS && POS.err) || 'Esperando la ubicación del celular… activa el GPS y vuelve a escanear' } : { ok: true, txt: 'sin ubicación' };
  if (u.lat == null || u.lng == null) return modo === 'exigir' ? { ok: false, msg: 'Falta guardar la ubicación de la obra (Nómina → Reglas)' } : { ok: true, txt: `${POS.lat.toFixed(5)},${POS.lng.toFixed(5)}` };
  const d = distM(u, POS), radio = num(u.radio) || 500;
  if (d > radio && modo === 'exigir') return { ok: false, msg: `Estás a ${d} m de la obra (máximo ${radio} m): no se puede marcar fuera de la obra` };
  return { ok: true, txt: `a ${d} m de la obra${d > radio ? ' (FUERA)' : ''}` };
}

function vistaEscaner(W) {
  if (!perm('checar_asistencia')) { W.innerHTML = '<div class="alert bad">Tu puesto no checa asistencia.</div>'; return; }
  const hayCam = 'BarcodeDetector' in window && navigator.mediaDevices;
  W.innerHTML = `<div class="grid g2 st">
    <div class="card"><h2>${ic('camera')} Escanear gafete</h2>
      <div id="scUb" class="alert fx" style="margin-bottom:10px">${ic('pin', 18)}<div>Revisando ubicación…</div></div>
      <label class="btn p" style="width:100%;justify-content:center;padding:16px;font-size:16px;margin-bottom:10px">${ic('camera', 22)} Tomar foto del QR<input type="file" accept="image/*" capture="environment" hidden id="scFoto"></label>
      <div class="scan-v"><video id="scV" playsinline muted></video><div class="scan-f"></div><div class="scan-off" id="scOff">${hayCam ? `<button class="btn" id="scCam">${ic('camera', 18)} O usar la cámara en vivo</button>` : 'Usa “Tomar foto del QR”, el lector USB o escribe el número.'}</div></div>
      <div class="sec-t">Lector USB o número a mano</div>
      <form id="scF" class="row" style="flex-wrap:nowrap"><input class="i scan-i" id="scI" inputmode="numeric" autocomplete="off" placeholder="Escanea o escribe el No."><button class="btn p">Marcar</button></form>
      <div class="xs" style="margin-top:6px">El lector USB escribe el número y da Enter solo. La app decide si es entrada o salida según el horario (diurno ${esc(cfgRH().diurno.entrada)}–${esc(cfgRH().diurno.salida)}, nocturno ${esc(cfgRH().nocturno.entrada)}–${esc(cfgRH().nocturno.salida)}).</div></div>
    <div><div id="scR" class="scan-r"><div class="xs">Esperando gafete…</div></div><div class="card"><h2>Últimas marcas</h2><div id="scU" class="list"></div></div></div></div>`;
  const ub = cfgRH().ubic || {};
  const pintarUb = () => { const el = $('#scUb'); if (!el) { pararUbicacion(); return; } const m = ub.modo || 'registrar';
    if (m === 'no') { el.style.display = 'none'; return; }
    const r = revisarUbic('qr'); const fresco = POS && POS.lat != null;
    el.className = 'alert fx ' + (!r.ok ? 'bad' : fresco && ub.lat != null ? 'ok' : 'warn');
    el.innerHTML = `${ic('pin', 18)}<div>${!r.ok ? esc(r.msg) : fresco ? (ub.lat != null ? 'En obra: ' + esc(r.txt) : 'Ubicación leída (la obra aún no tiene ubicación guardada)') : 'Buscando ubicación…'}${m === 'exigir' ? ' · <b>Solo se puede marcar en la obra</b>' : ''}</div>`; };
  if ((ub.modo || 'registrar') !== 'no') seguirUbicacion(pintarUb); pintarUb();
  const ult = [];
  const pintarUlt = () => { $('#scU').innerHTML = ult.length ? ult.map(u => `<div class="it" style="cursor:default"><span class="ib ${u.ok ? (u.tipo === 'entrada' ? 'info' : 'warn') : 'bad'}">${ic(u.ok ? 'check' : 'alert', 18)}</span><div class="grow"><div class="t1">${esc(u.t ? u.t.nombre : 'No. ' + u.no)}</div><div class="xs">${u.ok ? `${u.tipo.toUpperCase()} ${u.hora}` : esc(u.msg)}</div></div></div>`).join('') : '<div class="empty">Sin marcas en esta sesión.</div>'; };
  pintarUlt();
  let ocupado = false, ultimo = '', ultT = 0;
  const procesar = async (txt, origen) => {
    const no = numeroDeQR(txt); if (!no || ocupado) return; if (no === ultimo && Date.now() - ultT < 4000) return; ultimo = no; ultT = Date.now(); ocupado = true;
    let r; try { r = await marcar(no, origen); } catch (e) { r = { ok: false, msg: e.message }; }
    r.no = no; beep(r.ok); ult.unshift(r); ult.splice(12); pintarUlt();
    $('#scR').className = 'scan-r ' + (r.ok ? (r.tipo === 'entrada' ? 'in' : 'out') : 'err');
    $('#scR').innerHTML = r.ok ? `<div class="sr-t">${r.tipo === 'entrada' ? 'ENTRADA' : 'SALIDA'}</div><div class="sr-n">${esc(r.t.nombre)}</div><div class="sr-d">No. ${esc(r.t.no_empleado)} · ${esc(r.t.puesto || '')} ${esc(r.t.categoria || '')} · ${esc(r.t.ajustero || '')}</div><div class="sr-h">${r.hora}</div>${r.tarde ? `<div class="sr-d" style="color:var(--bad);font-weight:800">⏰ Llegó ${txtRet(r.tarde)} tarde</div>` : ''}` : `<div class="sr-t">NO SE MARCÓ</div><div class="sr-n">${esc(r.msg)}</div>`;
    ocupado = false;
  };
  $('#scF').onsubmit = e => { e.preventDefault(); const v = $('#scI').value; $('#scI').value = ''; procesar(v, 'usb'); };
  $('#scFoto').onchange = async () => { const f = $('#scFoto').files[0]; $('#scFoto').value = ''; if (!f) return;
    $('#scR').className = 'scan-r'; $('#scR').innerHTML = '<div class="xs">Leyendo el QR…</div>';
    try { const txt = await leerQRdeFoto(f); if (!txt) { beep(false); $('#scR').className = 'scan-r err'; $('#scR').innerHTML = '<div class="sr-t">NO SE LEYÓ</div><div class="sr-d">Toma la foto más cerca, derecha y con buena luz.</div>'; return; }
      ultimo = ''; await procesar(txt, 'qr'); } catch (e) { $('#scR').className = 'scan-r err'; $('#scR').innerHTML = `<div class="sr-t">ERROR</div><div class="sr-d">${esc(e.message)}</div>`; } };
  setTimeout(() => $('#scI') && $('#scI').focus(), 50);
  if ($('#scCam')) $('#scCam').onclick = async () => {
    try {
      const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); const v = $('#scV'); v.srcObject = st; await v.play(); $('#scOff').classList.add('hide');
      const det = new BarcodeDetector({ formats: ['qr_code'] });
      const loop = async () => { if (!document.body.contains(v)) { st.getTracks().forEach(t => t.stop()); return; } try { const c = await det.detect(v); if (c[0]) await procesar(c[0].rawValue, 'qr'); } catch (e) { } setTimeout(loop, 350); };
      loop();
    } catch (e) { $('#scOff').innerHTML = 'No se pudo abrir la cámara. Usa el lector USB o escribe el número.'; }
  };
}

// ----- Asistencia: hoy -----
function vistaHoy(W) {
  const hoy = hoyISO(), T = trabObra().filter(t => t.estatus !== 'baja');
  const c = cfgRH(), h = new Date().getHours();
  const fechaDe = t => t.horario === 'nocturno' && h < c.corte ? sumDias(hoy, -1) : hoy;
  const est = t => { const a = asisDe(t.id, fechaDe(t)); return !a || !a.entrada ? 'sin' : a.salida ? 'salio' : 'dentro'; };
  const G = { dentro: T.filter(t => est(t) === 'dentro'), salio: T.filter(t => est(t) === 'salio'), sin: T.filter(t => est(t) === 'sin') };
  const grp = t => t.ajustero || t.empresa || 'SIN CUADRILLA'; const emp = [...new Set(T.map(grp))].sort();
  let f = 'dentro';
  W.innerHTML = `<div class="grid g4 kp" style="margin-bottom:14px"><div class="kpi hero"><div class="l">Trabajadores del contrato</div><div class="v">${T.length}</div></div><div class="kpi"><div class="l">En obra ahora</div><div class="v" style="color:var(--ok)">${G.dentro.length}</div></div><div class="kpi"><div class="l">Ya salieron</div><div class="v">${G.salio.length}</div></div><div class="kpi ${G.sin.length ? 'warn' : ''}"><div class="l">Sin marcar</div><div class="v">${G.sin.length}</div></div></div>
    <div class="card"><h2>Por cuadrilla</h2><div class="tw" style="max-height:340px"><table class="t"><tr><th>Ajustero / cuadrilla</th><th class="n">En obra</th><th class="n">Salieron</th><th class="n">Sin marcar</th><th class="n">Total</th></tr>${emp.map(e => { const k = x => G[x].filter(t => grp(t) === e).length; return `<tr><td><b>${esc(e)}</b></td><td class="n">${k('dentro')}</td><td class="n">${k('salio')}</td><td class="n">${k('sin')}</td><td class="n">${T.filter(t => grp(t) === e).length}</td></tr>`; }).join('')}</table></div></div>
    <div class="tabs" id="hoT"><button data-f="dentro" class="on">En obra (${G.dentro.length})</button><button data-f="salio">Salieron (${G.salio.length})</button><button data-f="sin">Sin marcar (${G.sin.length})</button></div><div class="card" style="padding:0" id="hoL"></div>`;
  const pintar = () => { $('#hoL').innerHTML = G[f].length ? `<div class="list">${G[f].map(t => { const a = asisDe(t.id, fechaDe(t)); return `<div class="it" onclick="fichaTrabajador('${t.id}')"><div class="av sm2">${esc(t.nombre.split(' ').map(x => x[0]).slice(0, 2).join(''))}</div><div class="grow"><div class="t1">${esc(t.nombre)}</div><div class="xs">No. ${esc(t.no_empleado)} · ${esc(t.puesto || '')} ${esc(t.categoria || '')} · ${esc(t.ajustero || '')} · ${t.horario}</div></div><span class="sm">${a && a.entrada ? 'E ' + hhmm(a.entrada) : ''}${a && a.salida ? ' · S ' + hhmm(a.salida) : ''}</span></div>`; }).join('')}</div>` : '<div class="empty">Nadie aquí.</div>'; };
  $$('#hoT button').forEach(b => b.onclick = () => { f = b.dataset.f; $$('#hoT button').forEach(x => x.classList.toggle('on', x === b)); pintar(); }); pintar();
}

// ----- Asistencia: semana (con correcciones) -----
function vistaSemana(W) {
  const lunes = d => { const x = new Date(d + 'T12:00:00'); const k = (x.getDay() + 6) % 7; x.setDate(x.getDate() - k); return isoLocal(x); };
  let ini = S._semIni || lunes(hoyISO());
  W.innerHTML = `<div class="row" style="margin-bottom:10px"><button class="btn sm" id="smA">‹</button><b id="smT"></b><button class="btn sm" id="smS">›</button><input class="i" id="smQ" placeholder="Buscar trabajador…" style="max-width:240px"><select class="i" id="smE" style="max-width:180px"><option value="">Todas las empresas</option>${[...new Set(trabObra().map(t => t.empresa).filter(Boolean))].map(e => `<option>${esc(e)}</option>`).join('')}</select><span class="sp"></span><button class="btn" id="smX">${ic('down', 16)} Excel</button></div>
    <div class="xs" style="margin-bottom:8px">Verde: entrada y salida · Amarillo: solo una marca (incompleto) · <b style="color:var(--bad)">⏰ Rojo: llegó tarde</b> · Toca una celda para ${perm('corregir_asistencia') ? 'corregir' : 'ver'}.</div><div id="smR"></div>`;
  const pintar = async () => {
    await asegurarRango(ini);
    const dias = rangoDias(ini, sumDias(ini, 6)); $('#smT').textContent = `${fFecha(dias[0])} – ${fFecha(dias[6])}`;
    const q = $('#smQ').value.trim().toUpperCase(), e = $('#smE').value;
    const T = trabObra().filter(t => (t.estatus !== 'baja' || dias.some(d => asisDe(t.id, d))) && (!e || t.empresa === e) && (!q || (t.no_empleado + ' ' + t.nombre).toUpperCase().includes(q))).sort((a, b) => num(a.no_empleado) - num(b.no_empleado));
    $('#smR').innerHTML = `<div class="tw"><table class="t sem"><tr><th>No.</th><th>Trabajador</th>${dias.map(d => `<th class="c">${diaSem(d)}<br>${d.slice(8)}/${d.slice(5, 7)}</th>`).join('')}<th class="n">Días</th></tr>${T.map(t => { let n = 0; return `<tr><td class="mono">${esc(t.no_empleado)}</td><td class="nm"><b>${esc(t.nombre)}</b><div class="xs">${esc(t.empresa || '')} · ${t.horario}</div></td>${dias.map(d => { const a = asisDe(t.id, d); const comp = a && a.entrada && a.salida; if (comp) n++; else if (a && (a.entrada || a.salida) && d < hoyISO()) n += cfgRH().incompleto; return `<td class="c"><button class="ac ${comp ? 'ok' : a && (a.entrada || a.salida) ? 'inc' : ''} ${retardoDe(t, d) ? 'tarde' : ''}" title="${retardoDe(t, d) ? 'Llegó ' + txtRet(retardoDe(t, d)) + ' tarde' : ''}" data-t="${t.id}" data-d="${d}">${a ? `${a.entrada ? (retardoDe(t, d) ? '<b>⏰' + hhmm(a.entrada) + '</b>' : hhmm(a.entrada)) : '—'}<br>${a.salida ? hhmm(a.salida) : '—'}` : ''}</button></td>`; }).join('')}<td class="n"><b>${n}</b></td></tr>`; }).join('')}</table></div>`;
    $$('#smR .ac').forEach(b => b.onclick = () => editarAsistencia(b.dataset.t, b.dataset.d, pintar));
  };
  $('#smA').onclick = () => { ini = S._semIni = sumDias(ini, -7); pintar(); }; $('#smS').onclick = () => { ini = S._semIni = sumDias(ini, 7); pintar(); };
  $('#smQ').oninput = pintar; $('#smE').onchange = pintar; pintar();
  $('#smX').onclick = () => { const dias = rangoDias(ini, sumDias(ini, 6)); exportar(`Asistencia ${S.obra.contrato || S.obra.clave} ${fFecha(ini).replace(/\//g, '-')}`, [{ name: 'Asistencia', rows: [['No.', 'Nombre', 'Empresa', 'Puesto', 'Horario'].concat(dias.flatMap(d => [`${diaSem(d)} ${fFecha(d)} entrada`, 'salida']))].concat(trabObra().map(t => [t.no_empleado, t.nombre, t.empresa, t.puesto, t.horario].concat(dias.flatMap(d => { const a = asisDe(t.id, d); return [a ? hhmm(a.entrada) : '', a ? hhmm(a.salida) : '']; })))), widths: [8, 34, 12, 20, 10].concat(dias.flatMap(() => [10, 8])) }]); };
}
function editarAsistencia(tid, fecha, alGuardar) {
  const t = trab(tid), a = asisDe(tid, fecha), puede = perm('corregir_asistencia');
  const val = v => v ? hhmm(v) : '';
  modal(`<h3 class="mh">${ic('users')} ${esc(t.nombre)}</h3><div class="sm" style="margin-bottom:10px">No. ${esc(t.no_empleado)} · ${diaSem(fecha)} ${fFecha(fecha)} · ${t.horario}</div>
    <div class="grid g2"><label class="f">Entrada<input class="i" type="time" id="eaE" value="${val(a && a.entrada)}" ${puede ? '' : 'disabled'}></label><label class="f">Salida${t.horario === 'nocturno' ? ' (día siguiente)' : ''}<input class="i" type="time" id="eaS" value="${val(a && a.salida)}" ${puede ? '' : 'disabled'}></label></div>
    ${puede ? '<label class="f" style="margin-top:10px">Motivo de la corrección<input class="i" id="eaN" placeholder="Olvidó checar, falla del lector…"></label>' : '<div class="alert info">Solo quien tiene permiso de corregir asistencia puede cambiarla.</div>'}
    ${a ? `<div class="xs" style="margin-top:8px">Origen: ${esc(a.origen)}${a.corregido_por ? ' · corregida por ' + esc(perfilNombre(a.corregido_por)) : ''}${a.notas ? ' · ' + esc(a.notas) : ''}</div>` : ''}
    <div class="row" style="margin-top:14px">${puede && a ? '<button class="btn bad" id="eaD">Borrar</button>' : ''}<span class="sp"></span><button class="btn" id="eaX">Cerrar</button>${puede ? '<button class="btn p" id="eaOk">Guardar</button>' : ''}</div>`, (box, close) => {
    $('#eaX', box).onclick = close;
    const ts = (hm, sig) => { if (!hm) return null; const d = new Date((sig ? sumDias(fecha, 1) : fecha) + 'T' + hm + ':00'); return d.toISOString(); };
    if ($('#eaOk', box)) $('#eaOk', box).onclick = async e => {
      const en = $('#eaE', box).value, sa = $('#eaS', box).value; if (!en && !sa) return toast('Pon entrada o salida');
      const nota = $('#eaN', box).value.trim(); if (!nota) return toast('Escribe el motivo de la corrección');
      const blq = bloqueoRH(fecha); if (blq) return toast(blq, 4500);
      const row = { entrada: ts(en, false), salida: ts(sa, t.horario === 'nocturno' && sa && en && sa < en), origen: 'manual', notas: nota, corregido_por: S.me.id };
      try { if (a) await DB.update('asistencias', a.id, row); else await DB.insert('asistencias', [{ ...row, obra_id: S.obra.id, trabajador_id: t.id, fecha, registrado_por: S.me.id }]);
        await log('asistencias', a ? a.id : null, 'corregir', `Asistencia de ${t.nombre} del ${fFecha(fecha)} corregida por ${S.me.nombre}: ${nota}`); S.rhDesde = null; close(); toast('Asistencia guardada'); alGuardar && alGuardar(); }
      catch (er) { toast('No se pudo: ' + er.message, 4500); }
    };
    if ($('#eaD', box)) $('#eaD', box).onclick = async () => { if (bloqueoRH(fecha)) return toast(bloqueoRH(fecha), 4500); if (await confirmar('Borrar asistencia', `Se borra la marca de ${esc(t.nombre)} del ${fFecha(fecha)}.`, { ok: 'Borrar', peligro: true }) === null) return; try { await DB.remove('asistencias', 'id', a.id); S.rhDesde = null; close(); toast('Borrada'); alGuardar && alGuardar(); } catch (er) { toast('No se pudo: ' + er.message, 4500); } };
  });
}
VIEWS.asistencia = (V, sub) => {
  const T = [['escaner', 'Escáner'], ['hoy', 'Hoy'], ['semana', 'Semana'], ['cierre', 'Cierre de semana']].filter(([k]) => k === 'escaner' ? perm('checar_asistencia') : k === 'cierre' ? perm('cerrar_semana') || perm('ver_nomina') : perm('ver_personal'));
  const tab = T.some(t => t[0] === sub) ? sub : T[0][0];
  V.innerHTML = `<div class="tabs">${T.map(([k, t]) => `<button onclick="location.hash='asistencia/${k}'" class="${k === tab ? 'on' : ''}">${t}</button>`).join('')}</div><div id="asV"></div>`;
  ({ escaner: vistaEscaner, hoy: vistaHoy, semana: vistaSemana, cierre: vistaCierreSemana })[tab]($('#asV'));
};

// ----- Trabajadores -----
VIEWS.personal = (V, sub) => {
  const T = [['lista', 'Trabajadores']].concat(perm('importar_integra') ? [['integra', 'Importar de Integra'], ['historial', 'Historial de importaciones']] : []);
  const tab = T.some(t => t[0] === sub) ? sub : 'lista';
  V.innerHTML = `<div class="tabs">${T.map(([k, t]) => `<button onclick="location.hash='personal/${k}'" class="${k === tab ? 'on' : ''}">${t}</button>`).join('')}</div><div id="peV"></div>`;
  ({ lista: vistaTrabajadores, integra: vistaIntegra, historial: vistaHistInt })[tab]($('#peV'));
};
function vistaTrabajadores(W) {
  const todos = perm('importar_integra');
  let f = S._fTrab || 'obra';
  W.innerHTML = `<div class="row" style="margin-bottom:10px"><input class="i" id="trQ" placeholder="Buscar No. o nombre…" style="max-width:260px">
    <select class="i" id="trF" style="max-width:220px"><option value="obra">Este contrato</option>${todos ? '<option value="sin">Sin contrato asignado</option><option value="todos">Todos (todas las obras)</option>' : ''}</select>
    <select class="i" id="trE" style="max-width:220px"><option value="">Todos los ajusteros</option>${[...new Set((S.d.trabajadores || []).map(t => t.ajustero).filter(Boolean))].sort().map(e => `<option>${esc(e)}</option>`).join('')}</select>
    <select class="i" id="trS" style="max-width:140px"><option value="activo">Activos</option><option value="baja">Inactivos / bajas</option><option value="">Todos</option></select>
    <span class="sp"></span>${perm('editar_personal') ? `<button class="btn" id="trAs" disabled>Asignar seleccionados…</button>` : ''}<button class="btn" id="trX">${ic('down', 16)} Excel</button></div>
    <div class="alert info">Los datos de cada trabajador vienen de <b>Integra</b> y no se cambian aquí. Aquí solo se asigna contrato, horario y supervisor.</div><div id="trR"></div>`;
  $('#trF').value = f;
  const sel = new Set();
  const filtrados = () => { const q = $('#trQ').value.trim().toUpperCase(), e = $('#trE').value, s = $('#trS').value; f = S._fTrab = $('#trF').value;
    return (S.d.trabajadores || []).filter(t => (f === 'todos' || (f === 'sin' ? !t.obra_id : t.obra_id === S.obra.id)) && (!e || t.ajustero === e) && (!s || t.estatus === s) && (!q || (t.no_empleado + ' ' + t.nombre).toUpperCase().includes(q))).sort((a, b) => num(a.no_empleado) - num(b.no_empleado)); };
  if (esPC() && $('#trAs')) $('#trAs').style.display = 'none';
  const pintar = () => { if (esPC()) return tablaTrabajadores($('#trR'), filtrados()); const L = filtrados();
    $('#trR').innerHTML = `<div class="sm" style="margin-bottom:6px">${L.length} trabajadores</div><div class="tw"><table class="t"><tr>${perm('editar_personal') ? '<th><input type="checkbox" id="trAll"></th>' : ''}<th>No.</th><th>Nombre</th><th>Oficio</th><th>Categoría</th><th>Ajustero</th><th>Contrato</th><th>Horario</th><th>Supervisor</th><th>Estado</th></tr>${L.slice(0, 800).map(t => { const o = S.d.obras.find(x => x.id === t.obra_id); return `<tr class="click" data-id="${t.id}">${perm('editar_personal') ? `<td><input type="checkbox" class="trC" value="${t.id}" ${sel.has(t.id) ? 'checked' : ''}></td>` : ''}<td class="mono">${esc(t.no_empleado)}</td><td><b>${esc(t.nombre)}</b></td><td class="xs">${esc(t.puesto || '')}</td><td class="xs">${esc(t.categoria || '')}</td><td class="xs">${t.es_ajustero ? '<span class="tag br">Ajustero</span>' : esc(t.ajustero || '')}</td><td class="xs">${o ? esc(o.contrato || o.clave) : `<span class="tag warn">Sin asignar${t.obra_integra ? ' (' + esc(t.obra_integra) + ')' : ''}</span>`}</td><td>${t.horario}</td><td class="xs">${esc(perfilNombre(t.supervisor_id))}</td><td>${t.estatus === 'baja' ? '<span class="tag bad">Baja</span>' : '<span class="tag ok">Activo</span>'}</td></tr>`; }).join('')}</table></div>`;
    $$('#trR tr.click').forEach(tr => tr.onclick = e => { if (e.target.closest('input')) return; fichaTrabajador(tr.dataset.id); });
    $$('#trR .trC').forEach(c => c.onchange = () => { c.checked ? sel.add(c.value) : sel.delete(c.value); if ($('#trAs')) { $('#trAs').disabled = !sel.size; $('#trAs').textContent = sel.size ? `Asignar ${sel.size} seleccionados…` : 'Asignar seleccionados…'; } });
    if ($('#trAll')) $('#trAll').onchange = e => { L.forEach(t => e.target.checked ? sel.add(t.id) : sel.delete(t.id)); pintar(); if ($('#trAs')) { $('#trAs').disabled = !sel.size; $('#trAs').textContent = sel.size ? `Asignar ${sel.size} seleccionados…` : 'Asignar seleccionados…'; } };
  };
  ['trQ'].forEach(i => $('#' + i).oninput = pintar); ['trF', 'trE', 'trS'].forEach(i => $('#' + i).onchange = pintar); pintar();
  if ($('#trAs')) $('#trAs').onclick = () => asignarTrabajadores([...sel], () => { sel.clear(); ir('personal/lista'); });
  $('#trX').onclick = () => { const L = filtrados(); const sueldo = perm('ver_sueldos'); exportar(`Trabajadores ${S.obra.contrato || S.obra.clave}`, [{ name: 'Trabajadores', rows: [['No.', 'Nombre', 'Oficio', 'Categoría', 'Ajustero', 'Obra (Integra)', 'Contrato asignado', 'Horario', 'Supervisor', 'Estado'].concat(sueldo ? ['Tipo doc.', 'Documento', 'Salario diario', 'Complemento'] : [])].concat(L.map(t => { const o = S.d.obras.find(x => x.id === t.obra_id) || {}; const p = priv(t.id); return [t.no_empleado, t.nombre, t.puesto, t.categoria, t.ajustero, t.obra_integra, o.contrato || o.clave || '', t.horario, perfilNombre(t.supervisor_id), t.estatus === 'baja' ? 'INACTIVO' : 'ACTIVO'].concat(sueldo ? [p.doc_tipo || '', p.doc_numero || '', p.salario_diario != null ? num(p.salario_diario) : '', p.complemento != null ? num(p.complemento) : ''] : []); })), widths: [8, 34, 16, 14, 30, 12, 14, 10, 24, 10, 8, 16, 14, 14], money: sueldo ? [12, 13] : [] }]); };
}
function supervisoresObra() { return S.d.perfiles.filter(p => ['supervisor', 'residente', 'tecnico'].includes(p.rol) && p.activo !== false); }
function asignarTrabajadores(ids, fin) {
  modal(`<h3 class="mh">${ic('users')} Asignar ${ids.length} trabajador${ids.length > 1 ? 'es' : ''}</h3><div class="grid">
    <label class="f">Contrato<select class="i" id="atO"><option value="">— no cambiar —</option>${S.d.obras.map(o => `<option value="${o.id}">${esc(o.contrato || o.clave)} · ${esc(o.nombre)}</option>`).join('')}<option value="__sin">Quitar de contrato</option></select></label>
    <label class="f">Horario<select class="i" id="atH"><option value="">— no cambiar —</option><option value="diurno">Diurno</option><option value="nocturno">Nocturno</option></select></label>
    <label class="f">Supervisor<select class="i" id="atS"><option value="">— no cambiar —</option>${supervisoresObra().map(p => `<option value="${p.id}">${esc(p.nombre)} · ${esc(ROLES[p.rol].n)}</option>`).join('')}</select></label></div>
    <div class="row" style="margin-top:14px"><span class="sp"></span><button class="btn" id="atX">Cancelar</button><button class="btn p" id="atOk">Asignar</button></div>`, (box, close) => {
    $('#atX', box).onclick = close;
    $('#atOk', box).onclick = async e => { const p = {}; const o = $('#atO', box).value, h = $('#atH', box).value, s = $('#atS', box).value; if (o) p.obra_id = o === '__sin' ? null : o; if (h) p.horario = h; if (s) p.supervisor_id = s; if (!Object.keys(p).length) return close();
      await accion(e.target, async () => { for (const id of ids) await DB.update('trabajadores', id, p); await log('trabajadores', null, 'asignar', `${ids.length} trabajadores asignados por ${S.me.nombre}`); }); close(); toast('Asignados'); fin && fin(); };
  });
}
async function fichaTrabajador(id) {
  const t = trab(id); if (!t) return; const p = priv(id); const o = S.d.obras.find(x => x.id === t.obra_id); const ed = perm('editar_personal');
  const dias = rangoDias(sumDias(hoyISO(), -13), hoyISO()); const he = (S.d.horas_extras || []).filter(h => h.trabajador_id === id && h.fecha >= dias[0]);
  const lk = `<span class="lk" title="Viene de Integra">${ic('key', 13)}</span>`;
  modal(`<div class="row"><div class="av">${esc(t.nombre.split(' ').map(x => x[0]).slice(0, 2).join(''))}</div><div style="flex:1"><h3 class="mh" style="margin:0">${esc(t.nombre)}</h3><div class="sm">No. ${esc(t.no_empleado)} · ${t.estatus === 'baja' ? '<span class="tag bad">Baja</span>' : '<span class="tag ok">Activo</span>'}</div></div></div>
    <div class="sec-t">Datos de Integra ${lk}</div><div class="grid g3 fi">${[['Oficio', t.puesto], ['Categoría', t.categoria], ['Ajustero', t.es_ajustero ? 'ES AJUSTERO' : t.ajustero], ['Obra en Integra', t.obra_integra], ['Técnico de obra', t.tecnico_obra], ['Empresa', t.empresa], ['Nacionalidad', t.nacionalidad], ['Ingreso', fFecha(t.fecha_ingreso)], ['Baja', fFecha(t.fecha_baja)]].concat(perm('ver_sueldos') ? [['Documento', [p.doc_tipo, p.doc_numero].filter(Boolean).join(' ')], ['Vigencia', fFecha(p.doc_vigencia)], ['NSS', p.nss], ['Salario diario', p.salario_diario != null ? fMon(p.salario_diario) : ''], ['Complemento', p.complemento != null ? fMon(p.complemento) : '']] : []).concat(perm('ver_cuentas') ? (b => [['Banco', [b.banco, b.tipo_cuenta].filter(Boolean).join(' · ')], ['Cuenta', b.cuenta], ['Titular', [b.titular, b.cedula_titular].filter(Boolean).join(' · ')]])(banco(t.id)) : []).map(([l, v]) => `<div><div class="xs">${l}</div><div>${esc(v || '—')}</div></div>`).join('')}</div>
    <div class="xs" style="margin-top:6px">${t.actualizado_integra ? 'Actualizado desde Integra el ' + fFechaHora(t.actualizado_integra) : 'Sin importación de Integra'}</div>
    <div class="sec-t">En la obra</div><div class="grid g3 st">
      <label class="f">Contrato<select class="i" id="ftO" ${ed ? '' : 'disabled'}><option value="">Sin asignar</option>${S.d.obras.map(x => `<option value="${x.id}" ${x.id === t.obra_id ? 'selected' : ''}>${esc(x.contrato || x.clave)} · ${esc(x.nombre)}</option>`).join('')}</select></label>
      <label class="f">Horario<select class="i" id="ftH" ${ed ? '' : 'disabled'}><option value="diurno" ${t.horario === 'diurno' ? 'selected' : ''}>Diurno</option><option value="nocturno" ${t.horario === 'nocturno' ? 'selected' : ''}>Nocturno</option></select></label>
      <label class="f">Supervisor<select class="i" id="ftS" ${ed ? '' : 'disabled'}><option value="">—</option>${supervisoresObra().map(x => `<option value="${x.id}" ${x.id === t.supervisor_id ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}</select></label></div>
    <div id="ftDocs"></div>
    <div class="sec-t">Últimos 14 días</div><div class="d14">${dias.map(d => { const a = asisDe(id, d); const h = he.filter(x => x.fecha === d).reduce((s, x) => s + num(x.horas), 0); return `<div class="dd ${a && a.entrada && a.salida ? 'ok' : a ? 'inc' : ''}" title="${fFecha(d)}"><small>${diaSem(d)} ${d.slice(8)}</small><b>${a && a.entrada && a.salida ? '✓' : a ? '½' : '·'}</b>${h ? `<i>+${h}h</i>` : ''}</div>`; }).join('')}</div>
    <div class="row" style="margin-top:16px"><span class="sp"></span><button class="btn" id="ftX">Cerrar</button>${ed ? '<button class="btn p" id="ftOk">Guardar</button>' : ''}</div>`, (box, close) => {
    $('#ftX', box).onclick = close; bloqueDocsTrabajador($('#ftDocs', box), t);
    if ($('#ftOk', box)) $('#ftOk', box).onclick = async e => { const pch = { obra_id: $('#ftO', box).value || null, horario: $('#ftH', box).value, supervisor_id: $('#ftS', box).value || null }; await accion(e.target, () => DB.update('trabajadores', id, pch)); close(); toast('Guardado'); ir(S.ruta + (S.sub ? '/' + S.sub : '')); };
  });
}

// ----- Importar de Integra -----
const CAMPOS_INT = [
  ['no_empleado', 'No. de empleado (ID) *', ['id', 'noempleado', 'numempleado', 'numeroempleado', 'numerodeempleado', 'noemp', 'clave', 'claveempleado', 'idempleado', 'empleado', 'numero', 'no', 'nomina']],
  ['nombre', 'Nombre(s) *', ['nombre', 'nombrecompleto', 'nombreempleado', 'nombres', 'trabajador', 'colaborador', 'operario']],
  ['ap_paterno', 'Apellido paterno', ['apellidopaterno', 'paterno', 'appaterno', 'primerapellido']],
  ['ap_materno', 'Apellido materno', ['apellidomaterno', 'materno', 'apmaterno', 'segundoapellido']],
  ['obra', 'Obra / contrato', ['obra', 'contrato', 'proyecto', 'noobra', 'clavedeobra']],
  ['puesto', 'Oficio / puesto', ['oficio', 'puesto', 'cargo', 'especialidad']],
  ['categoria', 'Categoría', ['categoria', 'nivel', 'grado']],
  ['ajustero', 'Ajustero / cuadrilla', ['ajustero', 'capataz', 'cuadrilla', 'encargado', 'jefedecuadrilla']],
  ['tecnico_obra', 'Técnico de obra', ['tecnicoobra', 'tecnicodeobra', 'tecnico', 'residente']],
  ['empresa', 'Empresa / razón social', ['empresa', 'razonsocial', 'patron', 'compania', 'contratista']],
  ['nacionalidad', 'Nacionalidad', ['nacionalidad', 'pais', 'paisorigen']],
  ['departamento', 'Departamento', ['departamento', 'area', 'centrodecosto', 'centrocosto']],
  ['estatus', 'Estado (ACTIVO / INACTIVO)', ['estado', 'estatus', 'status', 'situacion', 'activo']],
  ['fecha_ingreso', 'Fecha de ingreso', ['fechaingreso', 'fechadeingreso', 'ingreso', 'fechaalta', 'fechadealta']],
  ['fecha_baja', 'Fecha de baja', ['fechabaja', 'fechadebaja']],
  ['salario_diario', 'Salario diario 🔒', ['salariodiario', 'sueldodiario', 'sd', 'salario', 'sueldo']],
  ['complemento', 'Complemento 🔒', ['complemento', 'bono', 'compensacion']],
  ['doc_tipo', 'Tipo de documento 🔒', ['documentoidentidad', 'tipodocumento', 'tipodoc', 'documento']],
  ['doc_numero', 'Número de documento 🔒', ['numdocumento', 'numerodocumento', 'nodocumento', 'cedula', 'pasaporte', 'curp']],
  ['doc_vigencia', 'Vigencia del documento 🔒', ['vigenciadocumento', 'vigencia', 'vencimiento']],
  ['nss', 'NSS / seguro social 🔒', ['nss', 'imss', 'numeroseguridadsocial', 'seguridadsocial', 'afiliacion']],
  ['tipo_cuenta', 'Tipo de cuenta 🏦', ['tipocuenta', 'tipodecuenta']],
  ['banco', 'Banco 🏦', ['banco', 'entidadbancaria']],
  ['cuenta', 'Número de cuenta 🏦', ['cuenta', 'numcuenta', 'numerocuenta', 'nocuenta', 'cuentabancaria', 'clabe']],
  ['titular', 'Nombre del titular 🏦', ['nombretitular', 'titular', 'titularcuenta']],
  ['cedula_titular', 'Cédula del titular 🏦', ['cedulatitular', 'documentotitular']],
];
const BAN = ['tipo_cuenta', 'banco', 'cuenta', 'titular', 'cedula_titular'];
// Columnas de Integra que NUNCA se copian a la ficha general (datos bancarios y delicados)
const NO_COPIAR = /cuenta|banco|titular|clabe|salario|sueldo|complemento|nss|imss|curp|rfc|cedula|pasaporte|numdoc|num_doc|numero_doc|documento_identidad|tipo_cuenta/i;
const normH = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
function leerCSV(texto) {
  const sep = (texto.split('\n')[0].match(/;/g) || []).length > (texto.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  const rows = []; let row = [], c = '', q = false;
  for (let i = 0; i < texto.length; i++) { const ch = texto[i];
    if (q) { if (ch === '"') { if (texto[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
    else if (ch === '"') q = true; else if (ch === sep) { row.push(c); c = ''; } else if (ch === '\n') { row.push(c.replace(/\r$/, '')); rows.push(row); row = []; c = ''; } else c += ch; }
  if (c || row.length) { row.push(c); rows.push(row); }
  return [{ name: 'CSV', rows }];
}
function fechaDe(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number' && v > 20000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 86400000)); return d.toISOString().slice(0, 10); }
  const s = String(v).trim(); let m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/); if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}
function vistaIntegra(W) {
  W.innerHTML = `<div class="card"><h2>${ic('up')} Importar trabajadores desde Integra</h2>
    <div class="sm">En Integra exporta la lista de empleados a <b>Excel (.xlsx) o CSV</b> y súbela aquí. El sistema compara contra lo que ya tiene y te muestra <b>altas, cambios y bajas</b> antes de guardar. Los trabajadores se reconocen por su <b>número de empleado</b> (el mismo del gafete QR).</div>
    <div class="row" style="margin-top:12px"><input type="file" id="inF" accept=".xlsx,.csv,.txt" class="i" style="max-width:420px"></div><div id="inR" style="margin-top:12px"></div></div>`;
  $('#inF').onchange = async e => {
    const f = e.target.files[0]; if (!f) return; $('#inR').innerHTML = '<div class="sm">Leyendo…</div>';
    try {
      let sheets;
      if (/\.xlsx$/i.test(f.name)) sheets = await XLSXLite.read(await f.arrayBuffer());
      else { const buf = await f.arrayBuffer(); let txt = new TextDecoder('utf-8').decode(buf); if (txt.includes('�')) txt = new TextDecoder('windows-1252').decode(buf); sheets = leerCSV(txt); }
      // encabezado: fila con nombre + número
      let hoja = null, hr = -1;
      for (const sh of sheets) { for (let r = 0; r < Math.min(30, sh.rows.length); r++) { const n = (sh.rows[r] || []).map(normH); if (n.some(x => x.includes('nombre')) && n.some(x => /^(no|num|numero|clave|id|nomina)/.test(x) || x.includes('empleado'))) { hoja = sh; hr = r; break; } } if (hoja) break; }
      if (!hoja) throw new Error('No encontré los encabezados. El archivo debe tener columnas como "No. Empleado" y "Nombre".');
      const head = hoja.rows[hr].map(h => String(h ?? '').trim());
      const ultimo = (S.d.importaciones || []).slice(-1)[0];
      // (sin cambios en este bloque)
      const prev = (ultimo && ultimo.mapeo) || (() => { try { return JSON.parse(localStorage.getItem('i2m_map_integra') || 'null'); } catch (e) { return null; } })() || {};
      const M = {}; const usadas = new Set();
      CAMPOS_INT.forEach(([k, , alias]) => { if (prev[k] && head.includes(prev[k])) { M[k] = prev[k]; usadas.add(prev[k]); return; } const nh = head.map(normH); let j = nh.findIndex((h, i) => !usadas.has(head[i]) && alias.includes(h)); if (j < 0) j = nh.findIndex((h, i) => !usadas.has(head[i]) && h && alias.some(a => a.length > 3 && h.includes(a))); if (j >= 0) { M[k] = head[j]; usadas.add(head[j]); } });
      const datos = hoja.rows.slice(hr + 1).filter(r => r && r.some(v => v !== null && v !== undefined && String(v).trim() !== ''));
      const pintarMapa = () => {
        $('#inR').innerHTML = `<div class="alert ok">Hoja <b>${esc(hoja.name)}</b> · ${datos.length} renglones · ${head.length} columnas. Revisa qué columna de Integra es cada dato:</div>
          <div class="grid g3 st map">${CAMPOS_INT.map(([k, t]) => `<label class="f">${esc(t)}<select class="i" data-m="${k}"><option value="">— no viene —</option>${head.map(h => `<option ${M[k] === h ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></label>`).join('')}</div>
          <div class="row" style="margin-top:12px"><label class="sm row" style="gap:6px"><input type="checkbox" id="inA" checked> Si no viene la columna de obra, asignar las altas a <b>${esc(S.obra.contrato || S.obra.clave)}</b></label><label class="sm row" style="gap:6px"><input type="checkbox" id="inB"> Dar de baja a los que ya no vienen en el archivo</label><span class="sp"></span><button class="btn p" id="inP">Revisar cambios</button></div><div id="inD"></div>`;
        $$('[data-m]').forEach(s => s.onchange = () => { M[s.dataset.m] = s.value || undefined; });
        $('#inP').onclick = () => compararIntegra(head, datos, M, f.name, $('#inA').checked, $('#inB').checked);
      };
      pintarMapa();
    } catch (er) { $('#inR').innerHTML = `<div class="alert bad">${esc(er.message)}</div>`; }
  };
}
function compararIntegra(head, datos, M, archivo, asignar, bajaFaltantes) {
  if (!M.no_empleado || !M.nombre) return toast('Elige al menos las columnas de No. de empleado y Nombre');
  const col = k => M[k] ? head.indexOf(M[k]) : -1; const v = (r, k) => { const j = col(k); return j < 0 ? undefined : r[j]; };
  const txt = x => x == null ? '' : String(x).replace(/\s+/g, ' ').trim();
  const reg = [], vistos = new Set(), dup = [];
  datos.forEach(r => {
    const no = normNo(v(r, 'no_empleado')); if (!no) return; if (vistos.has(no)) { dup.push(no); return; } vistos.add(no);
    const nombre = [txt(v(r, 'nombre')), txt(v(r, 'ap_paterno')), txt(v(r, 'ap_materno'))].filter(Boolean).join(' ').toUpperCase();
    const est = txt(v(r, 'estatus')).toUpperCase(); const fb = fechaDe(v(r, 'fecha_baja'));
    const extra = {}; head.forEach((h, j) => { if (h && r[j] != null && r[j] !== '' && !NO_COPIAR.test(h) || /vigencia/i.test(h) && r[j] != null && r[j] !== '') extra[h] = r[j]; });
    const aj = txt(v(r, 'ajustero')).toUpperCase(); const ob = txt(v(r, 'obra')).toUpperCase();
    const nm = x => v(r, x) != null && v(r, x) !== '' ? num(v(r, x)) : null;
    reg.push({ no, pub: { nombre, empresa: txt(v(r, 'empresa')).toUpperCase() || null, nacionalidad: txt(v(r, 'nacionalidad')).toUpperCase() || null, puesto: txt(v(r, 'puesto')).toUpperCase() || null, categoria: txt(v(r, 'categoria')).toUpperCase() || null, departamento: txt(v(r, 'departamento')).toUpperCase() || null,
        ajustero: aj === 'SI' ? nombre : (aj && aj !== 'NO' ? aj : null), es_ajustero: aj === 'SI', tecnico_obra: txt(v(r, 'tecnico_obra')).toUpperCase() || null, obra_integra: ob || null,
        fecha_ingreso: fechaDe(v(r, 'fecha_ingreso')), estatus: est ? (/BAJA|INACT|^B$|^0$|^NO$/.test(est) ? 'baja' : 'activo') : (fb ? 'baja' : 'activo'), fecha_baja: fb },
      pri: { doc_tipo: txt(v(r, 'doc_tipo')).toUpperCase() || null, doc_numero: txt(v(r, 'doc_numero')).toUpperCase() || null, doc_vigencia: fechaDe(v(r, 'doc_vigencia')), nss: txt(v(r, 'nss')) || null, salario_diario: nm('salario_diario'), complemento: nm('complemento') },
      ban: Object.fromEntries(BAN.map(k => { const x = v(r, k); return [k, x == null || x === '' ? null : (typeof x === 'number' ? String(Math.round(x)) : txt(x).toUpperCase())]; })), extra });
  });
  const porNo = {}; (S.d.trabajadores || []).forEach(t => porNo[normNo(t.no_empleado)] = t);
  const altas = [], cambios = [], iguales = [];
  const CMP = ['nombre', 'empresa', 'nacionalidad', 'puesto', 'categoria', 'departamento', 'ajustero', 'tecnico_obra', 'obra_integra', 'fecha_ingreso', 'estatus', 'fecha_baja'];
  const fuente = { obra_integra: 'obra', estatus: 'estatus' };
  const PRI = ['doc_tipo', 'doc_numero', 'doc_vigencia', 'nss', 'salario_diario', 'complemento'];
  const conBanco = BAN.some(k => M[k]) && perm('ver_cuentas');
  reg.forEach(x => { const t = porNo[x.no]; if (!t) return altas.push(x); const difB = conBanco ? BAN.filter(k => M[k] && String(x.ban[k] ?? '') !== String(banco(t.id)[k] ?? '')) : []; const dif = CMP.filter(k => (k === 'nombre' || M[fuente[k] || k]) && !(k === 'estatus' && !M.estatus && !M.fecha_baja)).filter(k => (x.pub[k] || null) !== (t[k] || null)); const p = priv(t.id); const difP = PRI.filter(k => M[k] && String(x.pri[k] ?? '') !== String(p[k] ?? '')); (dif.length || difP.length || difB.length) ? cambios.push({ x, t, dif, difP, difB }) : iguales.push(x); });
  const obraPorClave = c => { if (!c) return null; const o = S.d.obras.find(o => [o.contrato, o.clave].map(z => String(z || '').toUpperCase()).includes(String(c).toUpperCase())); return o ? o.id : null; };
  const bajas = bajaFaltantes ? (S.d.trabajadores || []).filter(t => t.estatus !== 'baja' && !vistos.has(normNo(t.no_empleado))) : [];
  const lbl = { nombre: 'Nombre', empresa: 'Empresa', nacionalidad: 'Nacionalidad', puesto: 'Oficio', categoria: 'Categoría', departamento: 'Departamento', ajustero: 'Ajustero', tecnico_obra: 'Técnico', obra_integra: 'Obra', fecha_ingreso: 'Ingreso', estatus: 'Estado', fecha_baja: 'Baja', doc_tipo: 'Tipo doc.', doc_numero: 'Documento', doc_vigencia: 'Vigencia', nss: 'NSS', salario_diario: 'Salario', complemento: 'Complemento', tipo_cuenta: 'Tipo de cuenta', banco: 'Banco', cuenta: 'Cuenta', titular: 'Titular', cedula_titular: 'Cédula titular' };
  const sinObra = M.obra ? [...new Set(reg.map(x => x.pub.obra_integra).filter(c => c && !obraPorClave(c)))] : [];
  $('#inD').innerHTML = `<div class="grid g4 kp" style="margin:14px 0"><div class="kpi"><div class="l">Altas</div><div class="v" style="color:var(--ok)">${altas.length}</div></div><div class="kpi"><div class="l">Con cambios</div><div class="v" style="color:var(--info)">${cambios.length}</div></div><div class="kpi ${bajas.length || reg.filter(r => r.pub.estatus === 'baja').length ? 'warn' : ''}"><div class="l">Bajas</div><div class="v">${bajas.length + cambios.filter(c => c.dif.includes('estatus') && c.x.pub.estatus === 'baja').length}</div></div><div class="kpi"><div class="l">Sin cambios</div><div class="v">${iguales.length}</div></div></div>
    ${M.obra ? `<div class="alert info">Cada trabajador se asigna al contrato según la columna <b>${esc(M.obra)}</b> de Integra. ${sinObra.length ? `Obras de Integra que todavía no están dadas de alta aquí (sus trabajadores quedan sin contrato hasta que la crees con ese número): <b>${esc(sinObra.slice(0, 20).join(', '))}</b>${sinObra.length > 20 ? '…' : ''}` : ''}</div>` : ''}
    ${BAN.some(k => M[k]) ? (perm('ver_cuentas') ? `<div class="alert info">Las cuentas bancarias se guardan en una tabla aparte que solo ve quien tiene el permiso <b>Ver cuentas bancarias</b>.</div>` : `<div class="alert warn">El archivo trae cuentas bancarias, pero tú no tienes permiso de <b>Ver cuentas bancarias</b>: no se importan.</div>`) : ''}
    ${dup.length ? `<div class="alert warn">Números repetidos en el archivo (se tomó el primero): ${esc(dup.slice(0, 15).join(', '))}</div>` : ''}
    ${altas.length ? `<div class="card"><h2>Altas <span class="tag ok">${altas.length}</span></h2><div class="tw" style="max-height:260px"><table class="t"><tr><th>No.</th><th>Nombre</th><th>Oficio</th><th>Categoría</th><th>Obra</th><th>Estado</th></tr>${altas.slice(0, 300).map(x => `<tr><td class="mono">${esc(x.no)}</td><td>${esc(x.pub.nombre)}</td><td class="xs">${esc(x.pub.puesto || '')}</td><td class="xs">${esc(x.pub.categoria || '')}</td><td>${esc(x.pub.obra_integra || '')}</td><td>${x.pub.estatus === 'baja' ? '<span class="tag">Inactivo</span>' : '<span class="tag ok">Activo</span>'}</td></tr>`).join('')}</table></div></div>` : ''}
    ${cambios.length ? `<div class="card"><h2>Cambios <span class="tag info">${cambios.length}</span></h2><div class="tw" style="max-height:300px"><table class="t"><tr><th>No.</th><th>Nombre</th><th>Qué cambia</th></tr>${cambios.slice(0, 300).map(c => `<tr><td class="mono">${esc(c.x.no)}</td><td>${esc(c.t.nombre)}</td><td class="xs">${c.dif.map(k => `<b>${lbl[k]}:</b> ${esc(c.t[k] || '—')} → ${esc(c.x.pub[k] || '—')}`).concat(c.difP.map(k => `<b>${lbl[k]}</b> ${perm('ver_sueldos') ? 'actualizado' : 'actualizado (dato reservado)'}`)).concat((c.difB || []).map(k => `<b>${lbl[k]}:</b> ${esc(banco(c.t.id)[k] || '—')} → ${esc(c.x.ban[k] || '—')}`)).join(' · ')}</td></tr>`).join('')}</table></div></div>` : ''}
    ${bajas.length ? `<div class="card"><h2>Bajas (ya no vienen en el archivo) <span class="tag warn">${bajas.length}</span></h2><div class="xs">${bajas.slice(0, 60).map(t => esc(t.no_empleado + ' ' + t.nombre)).join(' · ')}</div></div>` : ''}
    <div class="row"><span class="sp"></span><button class="btn p" id="inOk" ${altas.length + cambios.length + bajas.length ? '' : 'disabled'}>Aplicar: ${altas.length} altas, ${cambios.length} cambios, ${bajas.length} bajas</button></div>`;
  $('#inOk').onclick = async e => {
    const ahora = new Date().toISOString();
    await accion(e.target, async () => {
      const obraDe = x => M.obra ? obraPorClave(x.pub.obra_integra) : (asignar ? S.obra.id : null);
      for (let i = 0; i < altas.length; i += 400) { const lote = altas.slice(i, i + 400); const ins = await DB.insert('trabajadores', lote.map(x => ({ no_empleado: x.no, ...x.pub, datos_integra: x.extra, actualizado_integra: ahora, obra_id: obraDe(x), horario: 'diurno' })));
        const pri = ins.map((t, k) => ({ trabajador_id: t.id, ...lote[k].pri })).filter(p => Object.entries(p).some(([k, v]) => k !== 'trabajador_id' && v != null)); if (pri.length) await DB.insert('trabajadores_priv', pri);
          if (conBanco) { const ban = ins.map((t, k) => ({ trabajador_id: t.id, ...lote[k].ban })).filter(b => b.cuenta || b.banco); if (ban.length) await DB.insert('trabajadores_banco', ban); } }
      for (const c of cambios) { const pch = { ...c.x.pub, datos_integra: c.x.extra, actualizado_integra: ahora }; if (M.obra && c.dif.includes('obra_integra')) pch.obra_id = obraPorClave(c.x.pub.obra_integra); await DB.update('trabajadores', c.t.id, pch); if (c.difP.length) { const ex = (S.d.trab_priv || []).find(p => p.trabajador_id === c.t.id); if (ex) await DB.updatePriv(c.t.id, c.x.pri); else await DB.insert('trabajadores_priv', [{ trabajador_id: c.t.id, ...c.x.pri }]); }
        if (c.difB && c.difB.length) { const nb = Object.fromEntries(c.difB.map(k => [k, c.x.ban[k]])); if ((S.d.trab_banco || []).some(b => b.trabajador_id === c.t.id)) await DB.updateBanco(c.t.id, nb); else await DB.insert('trabajadores_banco', [{ trabajador_id: c.t.id, ...c.x.ban }]); } }
      for (const t of bajas) await DB.update('trabajadores', t.id, { estatus: 'baja', fecha_baja: hoyISO(), actualizado_integra: ahora });
      const map = {}; Object.entries(M).forEach(([k, val]) => { if (val) map[k] = val; }); try { localStorage.setItem('i2m_map_integra', JSON.stringify(map)); } catch (er) { }
      await DB.insert('importaciones_integra', [{ archivo, altas: altas.length, cambios: cambios.length, bajas: bajas.length, mapeo: map, usuario: S.me.id, fecha: ahora }]);
      await log('trabajadores', null, 'integra', `Importación de Integra (${archivo}): ${altas.length} altas, ${cambios.length} cambios, ${bajas.length} bajas`);
    });
    toast('Trabajadores actualizados desde Integra'); location.hash = 'personal/lista';
  };
}
function vistaHistInt(W) {
  const L = (S.d.importaciones || []).slice().reverse();
  W.innerHTML = `<div class="card" style="padding:0">${L.length ? `<div class="list">${L.map(i => `<div class="it" style="cursor:default"><span class="ib">${ic('up')}</span><div class="grow"><div class="t1">${esc(i.archivo || 'Archivo')}</div><div class="xs">${fFechaHora(i.fecha)} · ${esc(perfilNombre(i.usuario))}</div></div><span class="tag ok">${i.altas} altas</span><span class="tag info">${i.cambios} cambios</span><span class="tag warn">${i.bajas} bajas</span></div>`).join('')}</div>` : '<div class="empty">Todavía no se ha importado nada de Integra.</div>'}</div>`;
}

// ----- Horas extras -----
VIEWS.horas = (V, sub) => {
  const T = [['lista', 'Horas extras']].concat(perm('capturar_he') ? [['capturar', 'Capturar']] : []).concat([['retardos', 'Llegadas tarde']]);
  const tab = T.some(t => t[0] === sub) ? sub : (perm('capturar_he') && !perm('autorizar_he') ? 'capturar' : 'lista');
  V.innerHTML = `<div class="tabs">${T.map(([k, t]) => `<button onclick="location.hash='horas/${k}'" class="${k === tab ? 'on' : ''}">${t}</button>`).join('')}</div><div id="heV"></div>`;
  ({ capturar: capturarHE, lista: listaHE, retardos: vistaRetardosHE })[tab]($('#heV'));
};
function sugerenciaHE(t, fecha) {
  const c = cfgRH(), a = asisDe(t.id, fecha); if (!a || !a.entrada || !a.salida) return 0;
  const h = c[t.horario] || c.diurno; const fin = new Date((t.horario === 'nocturno' ? sumDias(fecha, 1) : fecha) + 'T' + h.salida + ':00');
  const min = (new Date(a.salida) - fin) / 60000 - c.tolerancia; if (min <= 0) return 0;
  return Math.max(0, Math.floor(min / 60 / c.redondeo) * c.redondeo - descuentoRetardo(retardoDe(t, fecha)));
}
function capturarHE(W) {
  let fecha = S._heF || sumDias(hoyISO(), 0);
  const mios = () => trabObra().filter(t => t.estatus !== 'baja' && (perm('autorizar_he') || !t.supervisor_id || t.supervisor_id === S.me.id || es('residente')));
  const L = {};
  W.innerHTML = `<div class="card"><div class="row"><label class="f" style="display:flex;gap:8px;align-items:center">Fecha<input class="i" type="date" id="hcF" value="${fecha}" style="width:auto;margin:0"></label><input class="i" id="hcQ" placeholder="Buscar trabajador…" style="max-width:240px"><select class="i" id="hcA" style="max-width:220px"><option value="">Todas las cuadrillas</option>${[...new Set(trabObra().map(t => t.ajustero).filter(Boolean))].sort().map(a => `<option>${esc(a)}</option>`).join('')}</select><span class="sp"></span><button class="btn" id="hcSug">${ic('check', 16)} Sugerir por ponche</button></div>
    <div class="alert warn" style="margin-top:10px">Si el trabajador <b>no tiene asistencia completa</b> ese día, las horas extras quedan registradas pero <b>no se pagan</b> y salen en el reporte de "HE sin asistencia".</div><div id="hcL"></div>
    <div class="row" style="margin-top:12px"><label class="f" style="flex:1">Motivo (para todos)<input class="i" id="hcM" placeholder="Colado de losa, entrega urgente…"></label><button class="btn p" id="hcOk" style="align-self:flex-end">Guardar horas extras</button></div></div>`;
  const pintar = async () => { fecha = S._heF = $('#hcF').value || hoyISO(); await asegurarRango(sumDias(fecha, -1)); const q = $('#hcQ').value.trim().toUpperCase(), aj = $('#hcA').value;
    const T = mios().filter(t => (!aj || t.ajustero === aj) && (!q || (t.no_empleado + ' ' + t.nombre).toUpperCase().includes(q))).sort((a, b) => num(a.no_empleado) - num(b.no_empleado));
    $('#hcL').innerHTML = `<div class="tw" style="margin-top:10px;max-height:520px"><table class="t"><tr><th>No.</th><th>Trabajador</th><th>Asistencia</th><th class="c">Entró</th><th class="n">Ya capturadas</th><th class="n">Horas</th></tr>${T.map(t => { const a = asisDe(t.id, fecha); const ya = (S.d.horas_extras || []).filter(h => h.trabajador_id === t.id && h.fecha === fecha).reduce((s, h) => s + num(h.horas), 0); const comp = a && a.entrada && a.salida; return `<tr class="${L[t.id] && !comp ? 'xbad' : ''}"><td class="mono">${esc(t.no_empleado)}</td><td><b>${esc(t.nombre)}</b><div class="xs">${esc(t.empresa || '')} · ${t.horario}</div></td><td>${comp ? `<span class="tag ok">${hhmm(a.entrada)}–${hhmm(a.salida)}</span>` : a ? `<span class="tag warn">Incompleta</span>` : '<span class="tag bad">Sin asistencia</span>'}</td><td class="c">${retardoDe(t, fecha) ? `<b style="color:var(--bad)">⏰ ${hhmm(a.entrada)}</b><div class="xs" style="color:var(--bad)">${txtRet(retardoDe(t, fecha))} tarde · −${fCant(descuentoRetardo(retardoDe(t, fecha)))} h</div>` : ''}</td><td class="n">${ya ? ya + ' h' : ''}</td><td class="n"><input class="i num" style="width:80px;padding:7px 9px" inputmode="decimal" data-t="${t.id}" value="${L[t.id] || ''}" placeholder="0"></td></tr>`; }).join('')}</table></div>`;
    $$('#hcL [data-t]').forEach(i => i.onchange = () => { const n = num(i.value); if (n > 0) L[i.dataset.t] = n; else delete L[i.dataset.t]; setTimeout(pintar); });
  };
  $('#hcF').onchange = () => { Object.keys(L).forEach(k => delete L[k]); pintar(); }; $('#hcQ').oninput = pintar; $('#hcA').onchange = pintar; pintar();
  $('#hcSug').onclick = () => { let n = 0; mios().forEach(t => { const s = sugerenciaHE(t, fecha); if (s > 0) { L[t.id] = s; n++; } }); pintar(); toast(n ? `${n} trabajadores con horas extras según su salida (tolerancia ${cfgRH().tolerancia} min, redondeo ${cfgRH().redondeo} h)` : 'Nadie salió después de su horario ese día', 4000); if (n) toast(`Sugeridas según su salida, ya con el descuento de quien llegó tarde (tolerancia ${cfgRH().tolerancia} min, redondeo ${cfgRH().redondeo} h)`, 4500); };
  $('#hcOk').onclick = async e => { const ids = Object.keys(L); if (!ids.length) return toast('Pon horas a algún trabajador');
    if (bloqueoRH(fecha)) return toast(bloqueoRH(fecha), 4500);
    const sin = ids.filter(id => { const a = asisDe(id, fecha); return !(a && a.entrada && a.salida); });
    if (sin.length && await confirmar('Hay trabajadores sin asistencia', `${sin.length} no tienen asistencia completa el ${fFecha(fecha)}. Sus horas extras se guardan pero <b>no se pagarán</b>.`, { ok: 'Guardar de todos modos' }) === null) return;
    const tard = ids.map(id => { const t = trab(id), min = retardoDe(t, fecha); return min ? { id, t, min, desc: descuentoRetardo(min), horas: L[id], entro: hhmm(asisDe(id, fecha).entrada), prog: hhmm(horaProg(t, fecha).toISOString()) } : null; }).filter(Boolean);
    let desc = false; if (tard.length) { desc = await preguntarRetardos(tard); if (desc === null) return; }
    const RT = Object.fromEntries(tard.map(x => [x.id, x]));
    await accion(e.target, async () => { await DB.insert('horas_extras', ids.map(id => { const a = asisDe(id, fecha); const x = RT[id]; return { obra_id: S.obra.id, trabajador_id: id, fecha, horas: x && desc ? Math.max(0, L[id] - x.desc) : L[id], horas_capturadas: x && desc ? L[id] : null, retardo_min: x ? x.min : null, motivo: $('#hcM').value.trim(), estado: 'capturada', capturo: S.me.id, sin_asistencia: !(a && a.entrada && a.salida) }; })); await log('horas_extras', null, 'capturar', `${ids.length} registros de horas extras del ${fFecha(fecha)} capturados por ${S.me.nombre}`); S.rhDesde = null; });
    toast('Horas extras guardadas'); location.hash = 'horas/lista'; };
}
function listaHE(W) {
  const P = periodos(8); let p = S._heP || 0;
  W.innerHTML = `<div class="row" style="margin-bottom:10px"><select class="i" id="hlP" style="max-width:260px">${P.map((x, k) => `<option value="${k}" ${k === p ? 'selected' : ''}>${fFecha(x.inicio)} – ${fFecha(x.fin)}</option>`).join('')}</select><select class="i" id="hlE" style="max-width:200px"><option value="">Todas</option><option value="capturada">Por autorizar</option><option value="autorizada">Autorizadas</option><option value="rechazada">Rechazadas</option><option value="sin">Sin asistencia (no se pagan)</option></select><span class="sp"></span>${perm('autorizar_he') ? '<button class="btn ok" id="hlAll">Autorizar todas las capturadas con asistencia</button>' : ''}</div><div id="hlR"></div>`;
  const filas = () => { const x = P[p], e = $('#hlE').value; return (S.d.horas_extras || []).filter(h => h.obra_id === S.obra.id && h.fecha >= x.inicio && h.fecha <= x.fin && (!e || (e === 'sin' ? h.sin_asistencia : h.estado === e))).sort((a, b) => a.fecha < b.fecha ? 1 : -1); };
  const pintar = async () => { p = S._heP = +$('#hlP').value; await asegurarRango(P[p].inicio); const L = filas(); const tot = L.filter(h => h.estado !== 'rechazada' && !h.sin_asistencia).reduce((s, h) => s + num(h.horas), 0);
    $('#hlR').innerHTML = `<div class="sm" style="margin-bottom:6px">${L.length} registros · ${tot} horas pagables</div><div class="tw"><table class="t"><tr><th>Fecha</th><th>No.</th><th>Trabajador</th><th class="n">Horas</th><th>Motivo</th><th>Capturó</th><th>Estado</th><th></th></tr>${L.map(h => { const t = trab(h.trabajador_id) || {}; return `<tr class="${h.sin_asistencia ? 'xbad' : ''}"><td>${fFecha(h.fecha)}</td><td class="mono">${esc(t.no_empleado || '')}</td><td><b>${esc(t.nombre || '')}</b></td><td class="n">${h.horas_capturadas != null && num(h.horas_capturadas) > num(h.horas) ? `<s class="xs">${fCant(h.horas_capturadas)}</s> ` : ''}${fCant(h.horas)}${(() => { const m = t.id ? retardoDe(t, h.fecha) : 0; return m ? `<div class="xs" style="color:var(--bad)">⏰ ${txtRet(m)} tarde${h.horas_capturadas != null && num(h.horas_capturadas) > num(h.horas) ? ' · descontado' : ' · sin descontar'}</div>` : ''; })()}</td><td class="xs">${esc(h.motivo || '')}</td><td class="xs">${esc(perfilNombre(h.capturo))}</td><td>${h.sin_asistencia ? '<span class="tag bad">Sin asistencia · no se paga</span> ' : ''}${h.estado === 'autorizada' ? '<span class="tag ok">Autorizada</span>' : h.estado === 'rechazada' ? '<span class="tag">Rechazada</span>' : '<span class="tag warn">Por autorizar</span>'}</td><td class="n">${perm('autorizar_he') && h.estado === 'capturada' ? `<button class="btn sm ok" data-a="${h.id}">Autorizar</button><button class="btn sm bad" data-r="${h.id}">✕</button>` : ''}${(perm('autorizar_he') || (h.capturo === S.me.id && h.estado === 'capturada')) ? ` <button class="btn sm" data-d="${h.id}" title="Borrar">🗑</button>` : ''}</td></tr>`; }).join('')}</table></div>`;
    const upd = async (id, patch) => { const h0 = (S.d.horas_extras || []).find(x => x.id === id); if (h0 && bloqueoRH(h0.fecha)) return toast(bloqueoRH(h0.fecha), 4500); try { await DB.update('horas_extras', id, patch); S.rhDesde = null; await asegurarRango(P[p].inicio); pintar(); } catch (er) { toast('No se pudo: ' + er.message, 4500); } };
    $$('[data-a]', W).forEach(b => b.onclick = () => upd(b.dataset.a, { estado: 'autorizada', autorizo: S.me.id }));
    $$('[data-r]', W).forEach(b => b.onclick = () => upd(b.dataset.r, { estado: 'rechazada', autorizo: S.me.id }));
    $$('[data-d]', W).forEach(b => b.onclick = async () => { const h0 = (S.d.horas_extras || []).find(x => x.id === b.dataset.d); if (h0 && bloqueoRH(h0.fecha)) return toast(bloqueoRH(h0.fecha), 4500); if (await confirmar('Borrar horas extras', 'Se borra este registro.', { ok: 'Borrar', peligro: true }) === null) return; try { await DB.remove('horas_extras', 'id', b.dataset.d); S.rhDesde = null; await asegurarRango(P[p].inicio); pintar(); } catch (er) { toast('No se pudo: ' + er.message, 4500); } });
  };
  $('#hlP').onchange = pintar; $('#hlE').onchange = pintar; pintar();
  if ($('#hlAll')) $('#hlAll').onclick = async e => { const L = filas().filter(h => h.estado === 'capturada' && !h.sin_asistencia); if (!L.length) return toast('No hay pendientes con asistencia'); await accion(e.target, async () => { for (const h of L) await DB.update('horas_extras', h.id, { estado: 'autorizada', autorizo: S.me.id }); S.rhDesde = null; }); toast(`${L.length} autorizadas`); ir('horas/lista'); };
}

// ----- Nómina -----
function calcularNomina(per) {
  const c = cfgRH(), dias = rangoDias(per.inicio, per.fin), hoy = hoyISO();
  const excl = (c.excluir || []).map(x => String(x).toUpperCase());
  const T = (S.d.trabajadores || []).filter(t => t.obra_id === S.obra.id || (S.d.asistencias || []).some(a => a.trabajador_id === t.id && a.fecha >= per.inicio && a.fecha <= per.fin));
  const excluidos = T.filter(t => excl.includes(String(t.nacionalidad || '').toUpperCase()));
  const filas = T.filter(t => !excluidos.includes(t)).map(t => {
    const p = priv(t.id); let dT = 0, inc = 0, faltas = 0; const porDia = {};
    dias.forEach(d => { const a = asisDe(t.id, d); const he = (S.d.horas_extras || []).filter(h => h.trabajador_id === t.id && h.fecha === d && h.estado === 'autorizada' && !h.sin_asistencia).reduce((s, h) => s + num(h.horas), 0);
      let v = 0; if (a && a.entrada && a.salida) v = 1; else if (a && (a.entrada || a.salida)) { if (d < hoy) { v = c.incompleto; inc++; } } else if (d < hoy && t.estatus !== 'baja') faltas++;
      dT += v; porDia[d] = { v, he, inc: !!(a && !(a.entrada && a.salida)) }; });
    const heT = Object.values(porDia).reduce((s, x) => s + x.he, 0);
    const heSin = (S.d.horas_extras || []).filter(h => h.trabajador_id === t.id && h.fecha >= per.inicio && h.fecha <= per.fin && h.sin_asistencia).reduce((s, h) => s + num(h.horas), 0);
    const sd = p.salario_diario != null ? num(p.salario_diario) : null;
    return { t, porDia, dias: dT, inc, faltas, he: heT, heSin, sd, impDias: sd != null ? dT * sd : null, impHE: sd != null ? heT * sd / c.horas_jornada * c.factor_he : null };
  }).filter(f => f.dias > 0 || f.he > 0 || f.heSin > 0 || f.t.estatus !== 'baja').sort((a, b) => num(a.t.no_empleado) - num(b.t.no_empleado));
  const heSinAsis = (S.d.horas_extras || []).filter(h => h.fecha >= per.inicio && h.fecha <= per.fin && h.sin_asistencia && h.estado !== 'rechazada').map(h => ({ h, t: trab(h.trabajador_id) || {} }));
  return { dias, filas, excluidos, heSinAsis };
}
VIEWS.nomina = (V, sub) => {
  const T = (perm('ver_nomina') ? [['periodo', 'Quincena']] : []).concat(perm('nomina_mex') ? [['mex', 'Mexicanos']] : []).concat([['cerradas', 'Cerradas']]).concat(perm('cerrar_nomina') ? [['reglas', 'Reglas']] : []);
  const tab = T.some(t => t[0] === sub) ? sub : T[0][0];
  V.innerHTML = `<div class="tabs">${T.map(([k, t]) => `<button onclick="location.hash='nomina/${k}'" class="${k === tab ? 'on' : ''}">${t}</button>`).join('')}</div><div id="noV"></div>`;
  ({ periodo: vistaPeriodo, mex: vistaMex, cerradas: vistaCerradas, reglas: vistaReglas })[tab]($('#noV'));
};
function vistaPeriodo(W) {
  const P = periodos(10); let p = S._noP ?? (P[0].fin >= hoyISO() && P.length > 1 && hoyISO() <= sumDias(P[0].inicio, 2) ? 1 : 0);
  const sueldo = perm('ver_sueldos');
  W.innerHTML = `<div class="row" style="margin-bottom:10px"><select class="i" id="npP" style="max-width:280px">${P.map((x, k) => { const c = (S.d.nominas || []).find(n => (n.tipo || 'obra') === 'obra' && n.inicio === x.inicio && n.fin === x.fin); return `<option value="${k}" ${k === p ? 'selected' : ''}>${fFecha(x.inicio)} – ${fFecha(x.fin)}${c ? ' · CERRADA' : ''}</option>`; }).join('')}</select><span class="sp"></span><button class="btn" id="npX">${ic('down', 16)} Excel</button><button class="btn" id="npE">${ic('send', 16)} Enviar</button>${perm('cerrar_nomina') ? '<button class="btn p" id="npC">Cerrar quincena</button>' : ''}</div><div id="npR"></div>`;
  const pintar = async () => {
    p = S._noP = +$('#npP').value; const per = P[p]; await asegurarRango(per.inicio);
    const cer = (S.d.nominas || []).find(n => (n.tipo || 'obra') === 'obra' && n.inicio === per.inicio && n.fin === per.fin);
    if ($('#npC')) { $('#npC').disabled = !!cer || per.fin >= hoyISO(); $('#npC').title = cer ? 'Ya está cerrada' : per.fin >= hoyISO() ? 'La quincena todavía no termina' : ''; }
    if (cer) { $('#npR').innerHTML = `<div class="alert ok">Quincena <b>cerrada</b> el ${fFechaHora(cer.cerrada_en)} por ${esc(perfilNombre(cer.cerrada_por))}. Lo que se muestra es la copia congelada.</div>` + tablaNomina(cer.datos, sueldo); return; }
    const N = calcularNomina(per); const snap = snapshotNomina(N, per);
    const totD = N.filas.reduce((s, f) => s + f.dias, 0), totH = N.filas.reduce((s, f) => s + f.he, 0);
    $('#npR').innerHTML = `<div class="grid g4 kp" style="margin-bottom:12px"><div class="kpi hero"><div class="l">Trabajadores en nómina</div><div class="v">${N.filas.length}</div><div class="s">${N.excluidos.length} excluidos por nacionalidad (${esc(cfgRH().excluir.join(', ') || '—')})</div></div><div class="kpi"><div class="l">Días a pagar</div><div class="v">${fCant(totD)}</div></div><div class="kpi"><div class="l">Horas extras a pagar</div><div class="v">${fCant(totH)}</div></div><div class="kpi ${N.heSinAsis.length ? 'bad' : ''}"><div class="l">HE sin asistencia</div><div class="v">${N.heSinAsis.length}</div><div class="s">no se pagan</div></div></div>` + tablaNomina(snap, sueldo) +
      (N.heSinAsis.length ? `<div class="card" style="margin-top:14px"><h2 style="color:var(--bad)">${ic('alert')} Horas extras sin asistencia (no se pagan)</h2><div class="tw"><table class="t"><tr><th>Fecha</th><th>No.</th><th>Trabajador</th><th class="n">Horas</th><th>Capturó</th></tr>${N.heSinAsis.map(x => `<tr><td>${fFecha(x.h.fecha)}</td><td class="mono">${esc(x.t.no_empleado || '')}</td><td>${esc(x.t.nombre || '')}</td><td class="n">${fCant(x.h.horas)}</td><td class="xs">${esc(perfilNombre(x.h.capturo))}</td></tr>`).join('')}</table></div></div>` : '');
  };
  $('#npP').onchange = pintar; pintar();
  const snapP = () => { const per = P[p]; const cer = (S.d.nominas || []).find(n => (n.tipo || 'obra') === 'obra' && n.inicio === per.inicio && n.fin === per.fin); return [cer ? cer.datos : snapshotNomina(calcularNomina(per), per), per]; };
  $('#npX').onclick = () => { const [d, per] = snapP(); exportarNomina(d, per); };
  $('#npE').onclick = () => { const [d, per] = snapP(); exportarNomina(d, per, true); };
  if ($('#npC')) $('#npC').onclick = async e => { const per = P[p]; const N = calcularNomina(per); const RT = heConRetardo(per.inicio, per.fin);
    if (RT.length) { const r = await new Promise(res => modal(`<h3 class="mh">⏰ Antes de cerrar: llegadas tarde con horas extras</h3><div class="sm">${RT.length} registros de horas extras son de gente que llegó tarde y <b>no tienen descuento</b> (${fCant(RT.reduce((s, x) => s + Math.min(x.desc, num(x.h.horas)), 0))} h en total).</div><div class="tw" style="max-height:300px;margin-top:8px"><table class="t"><tr><th>Fecha</th><th>Trabajador</th><th class="c">Entró</th><th class="n">HE</th><th class="n">Descontar</th></tr>${RT.map(x => `<tr><td>${fFecha(x.h.fecha)}</td><td>${esc(x.t.nombre)}</td><td class="c" style="color:var(--bad)">${x.entro} <span class="xs">(${x.prog})</span></td><td class="n">${fCant(x.h.horas)}</td><td class="n">−${fCant(x.desc)}</td></tr>`).join('')}</table></div><div class="row" style="margin-top:14px"><button class="btn" id="rqX">Revisar primero</button><span class="sp"></span><button class="btn" id="rqN">Cerrar sin descontar</button><button class="btn p" id="rqS">Descontar y cerrar</button></div>`, (box, close) => { $('#rqX', box).onclick = () => { close(); res(null); }; $('#rqN', box).onclick = () => { close(); res(false); }; $('#rqS', box).onclick = () => { close(); res(true); }; }));
      if (r === null) return ir('horas/retardos'); if (r) { await aplicarDescuentos(RT); Object.assign(N, calcularNomina(per)); } }
    if (await confirmar('Cerrar quincena', `Se congela la nómina del ${fFecha(per.inicio)} al ${fFecha(per.fin)} con ${N.filas.length} trabajadores. Después ya no se podrá cambiar asistencia ni horas extras de esas fechas.${N.heSinAsis.length ? `<br><br><b>${N.heSinAsis.length} registros de horas extras sin asistencia</b> quedan fuera del pago.` : ''}`, { ok: 'Cerrar quincena' }) === null) return;
    await accion(e.target, async () => { await DB.insert('nominas', [{ obra_id: S.obra.id, tipo: 'obra', inicio: per.inicio, fin: per.fin, estado: 'cerrada', cerrada_por: S.me.id, cerrada_en: new Date().toISOString(), datos: snapshotNomina(N, per) }]); await log('nominas', null, 'cerrar', `Quincena ${fFecha(per.inicio)} – ${fFecha(per.fin)} cerrada por ${S.me.nombre}`); });
    toast('Quincena cerrada y congelada'); ir('nomina/periodo'); };
}
function snapshotNomina(N, per) {
  return { inicio: per.inicio, fin: per.fin, dias: N.dias, excluidos: N.excluidos.length, generado: new Date().toISOString(),
    filas: N.filas.map(f => ({ no: f.t.no_empleado, nombre: f.t.nombre, supervisor: f.t.supervisor_id ? perfilNombre(f.t.supervisor_id) : '', contrato: ((S.d.obras.find(o => o.id === f.t.obra_id) || S.obra).contrato) || S.obra.clave || '', forma_pago: ((f.t.datos_integra || {}).TIPO_PAGO || (f.t.datos_integra || {})['TIPO DE PAGO'] || 'DIAS'), di: N.dias.map(d => f.porDia[d].inc && f.porDia[d].v < 1), rt: N.dias.map(d => retardoDe(f.t, d)), empresa: f.t.empresa || '', puesto: f.t.puesto || '', categoria: f.t.categoria || '', ajustero: f.t.ajustero || '', nacionalidad: f.t.nacionalidad || '', estatus: f.t.estatus, d: N.dias.map(d => f.porDia[d].v), he: N.dias.map(d => f.porDia[d].he), dias: f.dias, inc: f.inc, faltas: f.faltas, heT: f.he, heSin: f.heSin, sd: f.sd, impDias: f.impDias, impHE: f.impHE })),
    heSinAsis: N.heSinAsis.map(x => ({ fecha: x.h.fecha, no: x.t.no_empleado, nombre: x.t.nombre, horas: num(x.h.horas), capturo: perfilNombre(x.h.capturo) })) };
}
function tablaNomina(D, sueldo) {
  if (esPC()) { setTimeout(() => { const el = $('#nomG'); if (el) gridNomina(el, D, sueldo); }); return '<div id="nomG"></div>'; }
  const v = x => x === 1 ? '1' : x === 0 ? '' : String(x);
  return `<div class="tw"><table class="t nom"><tr><th>No.</th><th>Nombre</th><th>Ajustero</th>${D.dias.map(d => `<th class="c">${diaSem(d).slice(0, 2)}<br>${d.slice(8)}</th>`).join('')}<th class="n">Días</th><th class="n">HE</th><th class="n">Faltas</th>${sueldo ? '<th class="n">Salario</th><th class="n">Importe días</th><th class="n">Importe HE</th>' : ''}</tr>
    ${D.filas.map(f => `<tr><td class="mono">${esc(f.no)}</td><td class="nm"><b>${esc(f.nombre)}</b><div class="xs">${esc([f.puesto, f.categoria].filter(Boolean).join(' · '))}${f.estatus === 'baja' ? ' · <span style="color:var(--bad)">BAJA</span>' : ''}</div></td><td class="xs">${esc(f.ajustero || f.empresa || '')}</td>${f.d.map((x, k) => `<td class="c ${x === 1 ? 'd1' : x > 0 ? 'dh' : ''} ${f.rt && f.rt[k] ? 'dt' : ''}" title="${f.rt && f.rt[k] ? 'Llegó ' + txtRet(f.rt[k]) + ' tarde' : ''}">${v(x)}${f.rt && f.rt[k] ? '<i>⏰</i>' : ''}${f.he[k] ? `<sup>+${f.he[k]}</sup>` : ''}</td>`).join('')}<td class="n"><b>${fCant(f.dias)}</b></td><td class="n">${f.heT ? fCant(f.heT) : ''}</td><td class="n">${f.faltas || ''}</td>${sueldo ? `<td class="n">${f.sd != null ? fMon(f.sd) : '—'}</td><td class="n">${f.impDias != null ? fMon(f.impDias) : '—'}</td><td class="n">${f.impHE != null ? fMon(f.impHE) : '—'}</td>` : ''}</tr>`).join('')}</table></div>`;
}
function vistaCerradas(W) {
  const L = (S.d.nominas || []).filter(n => n.tipo === 'mex' ? perm('nomina_mex') : perm('ver_nomina')).sort((a, b) => a.inicio < b.inicio ? 1 : a.inicio > b.inicio ? -1 : (a.tipo || '') < (b.tipo || '') ? 1 : -1);
  W.innerHTML = `<div class="card" style="padding:0">${L.length ? `<div class="list">${L.map(n => `<div class="it" data-n="${n.id}"><span class="ib">${ic('check')}</span><div class="grow"><div class="t1">${fFecha(n.inicio)} – ${fFecha(n.fin)} ${n.tipo === 'mex' ? '<span class="tag info">Mexicanos</span>' : '<span class="tag">Obra</span>'}</div><div class="xs">Cerrada el ${fFechaHora(n.cerrada_en)} por ${esc(perfilNombre(n.cerrada_por))} · ${(n.datos.filas || []).length} trabajadores</div></div><button class="btn sm">${ic('down', 16)} Excel</button></div>`).join('')}</div>` : '<div class="empty">Todavía no hay quincenas cerradas.</div>'}</div>`;
  $$('[data-n]', W).forEach(b => b.onclick = () => { const n = (S.d.nominas || []).find(x => x.id === b.dataset.n); n.tipo === 'mex' ? exportarMex(n.datos.filas, n) : exportarNomina(n.datos, n); });
}
function vistaReglas(W) {
  const c = cfgRH();
  W.innerHTML = `<div class="card"><h2>Reglas de asistencia y nómina · ${esc(S.obra.contrato || S.obra.clave)}</h2><div class="grid g3 st">
    <label class="f">Diurno entra<input class="i" type="time" id="rgDE" value="${c.diurno.entrada}"></label><label class="f">Diurno sale<input class="i" type="time" id="rgDS" value="${c.diurno.salida}"></label><label class="f">Hora de corte (nocturno)<input class="i num" id="rgC" inputmode="numeric" value="${c.corte}"></label>
    <label class="f">Nocturno entra<input class="i" type="time" id="rgNE" value="${c.nocturno.entrada}"></label><label class="f">Nocturno sale (día siguiente)<input class="i" type="time" id="rgNS" value="${c.nocturno.salida}"></label><label class="f">Tolerancia (min) para llegada tarde y horas extras<input class="i num" id="rgT" inputmode="numeric" value="${c.tolerancia}"></label>
    <label class="f">Redondeo de horas extras<select class="i" id="rgR"><option value="0.5" ${c.redondeo == 0.5 ? 'selected' : ''}>Cada media hora</option><option value="1" ${c.redondeo == 1 ? 'selected' : ''}>Cada hora</option></select></label>
    <label class="f">Si solo tiene entrada o solo salida, el día vale<select class="i" id="rgI"><option value="0" ${c.incompleto == 0 ? 'selected' : ''}>0 (no se paga)</option><option value="0.5" ${c.incompleto == 0.5 ? 'selected' : ''}>0.5 (medio día)</option></select></label>
    <label class="f">No incluir en esta nómina (nacionalidades)<input class="i" id="rgX" value="${esc((c.excluir || []).join(', '))}" placeholder="MEX"></label>
    <label class="f">Periodo de pago<select class="i" id="rgP"><option value="quincena" ${c.periodo.tipo === 'quincena' ? 'selected' : ''}>Quincena (1-15 y 16-fin de mes)</option><option value="catorcena" ${c.periodo.tipo === 'catorcena' ? 'selected' : ''}>Cada 14 días</option></select></label>
    <label class="f">Inicio de un periodo de 14 días<input class="i" type="date" id="rgB" value="${esc(c.periodo.base || '')}"></label>
    <label class="f">Horas de la jornada<input class="i num" id="rgH" value="${c.horas_jornada}"></label>
    <label class="f">Factor de pago de horas extras<input class="i num" id="rgF" value="${c.factor_he}"></label></div>
    <div class="xs" style="margin-top:8px">Hora de corte: el nocturno que checa antes de esa hora se toma como SALIDA de la jornada del día anterior. Importe de HE = horas × (salario diario ÷ horas de jornada) × factor.</div>
    <div class="sec-t" style="margin-top:16px">📍 Ubicación para marcar asistencia</div>
    <div class="grid g3 st"><label class="f">Al escanear<select class="i" id="rgUm"><option value="exigir" ${c.ubic.modo === 'exigir' ? 'selected' : ''}>Exigir: solo se puede marcar dentro de la obra</option><option value="registrar" ${c.ubic.modo === 'registrar' ? 'selected' : ''}>Solo anotar dónde estaba</option><option value="no" ${c.ubic.modo === 'no' ? 'selected' : ''}>No pedir ubicación</option></select></label>
    <label class="f">Radio permitido (metros)<input class="i num" id="rgUr" value="${num(c.ubic.radio) || 500}"></label>
    <label class="f">Lector USB del kiosco<select class="i" id="rgUu"><option value="1" ${c.ubic.usb_libre !== false ? 'selected' : ''}>No pide ubicación (la compu está en la obra)</option><option value="0" ${c.ubic.usb_libre === false ? 'selected' : ''}>También pide ubicación</option></select></label></div>
    <div class="row" style="margin-top:8px"><span class="xs" id="rgUt">${c.ubic.lat != null ? `Ubicación de la obra: ${Number(c.ubic.lat).toFixed(5)}, ${Number(c.ubic.lng).toFixed(5)}` : '<b style="color:var(--bad)">La obra todavía no tiene ubicación guardada.</b>'}</span><span class="sp"></span><button class="btn" id="rgUg" type="button">${ic('pin', 16)} Guardar mi ubicación como la obra</button></div>
    <div class="xs">Párate en el centro de la obra (o en la entrada) y toca el botón. Con "Exigir", nadie puede registrar entrada ni salida si su celular está fuera del radio o sin GPS.</div>
    <div class="row" style="margin-top:14px"><span class="sp"></span><button class="btn p" id="rgOk">Guardar reglas</button></div></div>`;
  let UB = { ...c.ubic };
  $('#rgUg').onclick = () => { if (!navigator.geolocation) return toast('Este dispositivo no tiene GPS'); $('#rgUt').textContent = 'Leyendo ubicación…';
    navigator.geolocation.getCurrentPosition(p => { UB.lat = p.coords.latitude; UB.lng = p.coords.longitude; $('#rgUt').innerHTML = `Nueva ubicación: ${UB.lat.toFixed(5)}, ${UB.lng.toFixed(5)} (±${Math.round(p.coords.accuracy)} m) · <b>toca Guardar reglas</b>`; if ($('#rgUm').value === 'registrar') $('#rgUm').value = 'exigir'; },
      er => { $('#rgUt').textContent = er.code === 1 ? 'Permiso de ubicación negado' : 'No se pudo leer la ubicación'; }, { enableHighAccuracy: true, timeout: 20000 }); };
  $('#rgOk').onclick = async e => { const cfg = { diurno: { entrada: $('#rgDE').value, salida: $('#rgDS').value }, nocturno: { entrada: $('#rgNE').value, salida: $('#rgNS').value }, corte: num($('#rgC').value) || 13, tolerancia: num($('#rgT').value), redondeo: num($('#rgR').value), incompleto: num($('#rgI').value), excluir: $('#rgX').value.split(/[,\s]+/).map(x => x.trim().toUpperCase()).filter(Boolean), periodo: { tipo: $('#rgP').value, base: $('#rgB').value }, horas_jornada: num($('#rgH').value) || 8, factor_he: num($('#rgF').value) || 1 };
    cfg.ubic = { ...UB, modo: $('#rgUm').value, radio: num($('#rgUr').value) || 500, usb_libre: $('#rgUu').value === '1' };
    if (cfg.ubic.modo === 'exigir' && cfg.ubic.lat == null) return toast('Primero guarda la ubicación de la obra (botón 📍) o elige "Solo anotar"', 4500);
    if (cfg.periodo.tipo === 'catorcena' && !cfg.periodo.base) return toast('Pon la fecha de inicio de un periodo de 14 días');
    await accion(e.target, () => DB.update('obras', S.obra.id, { config_rh: cfg })); S.obra = S.d.obras.find(o => o.id === S.obra.id) || S.obra; toast('Reglas guardadas'); ir('nomina/reglas'); };
}


// ----- Bloqueo por semana / quincena cerrada -----
const semanaCerrada = f => (S.d.cierres || []).find(c => f >= c.inicio && f <= c.fin);
const quincenaCerrada = f => (S.d.nominas || []).find(n => (n.tipo || 'obra') === 'obra' && f >= n.inicio && f <= n.fin);
function bloqueoRH(f) {
  const s = semanaCerrada(f); if (s) return `La semana ${s.semana} (${fFecha(s.inicio)} – ${fFecha(s.fin)}) ya está cerrada`;
  const q = quincenaCerrada(f); if (q) return `La quincena del ${fFecha(q.inicio)} al ${fFecha(q.fin)} ya está cerrada`;
  return '';
}
const banco = id => (S.d.trab_banco || []).find(b => b.trabajador_id === id) || {};
function semanaISO(f) { const d = new Date(f + 'T12:00:00'); d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7); const y = d.getFullYear(); const w1 = new Date(y, 0, 4, 12); return { semana: 1 + Math.round(((d - w1) / 86400000 - 3 + (w1.getDay() + 6) % 7) / 7), anio: y }; }
const lunesDe = f => { const x = new Date(f + 'T12:00:00'); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return isoLocal(x); };

// ----- Cierre de semana -----
function calcSemana(ini) {
  const c = cfgRH(), dias = rangoDias(ini, sumDias(ini, 6)), hoy = hoyISO();
  const HE = (S.d.horas_extras || []).filter(h => h.fecha >= ini && h.fecha <= dias[6] && h.estado !== 'rechazada');
  const T = (S.d.trabajadores || []).filter(t => (t.obra_id === S.obra.id && t.estatus !== 'baja') || dias.some(d => asisDe(t.id, d)) || HE.some(h => h.trabajador_id === t.id));
  const filas = T.map(t => {
    let n = 0, inc = 0; const d = dias.map(f => { const a = asisDe(t.id, f); if (a && a.entrada && a.salida) { n++; return 1; } if (a && (a.entrada || a.salida)) { if (f < hoy) { inc++; n += c.incompleto; } return 'i'; } return 0; });
    const mis = HE.filter(h => h.trabajador_id === t.id);
    const he = dias.map(f => mis.filter(h => h.fecha === f && h.estado === 'autorizada' && !h.sin_asistencia).reduce((s, h) => s + num(h.horas), 0));
    return { id: t.id, no: t.no_empleado, nombre: t.nombre, ajustero: t.ajustero || '', puesto: t.puesto || '', categoria: t.categoria || '', nacionalidad: t.nacionalidad || '', horario: t.horario, d, dias: n, inc, he, heT: he.reduce((s, x) => s + x, 0),
      hePend: mis.filter(h => h.estado === 'capturada' && !h.sin_asistencia).reduce((s, h) => s + num(h.horas), 0), heSin: mis.filter(h => h.sin_asistencia).reduce((s, h) => s + num(h.horas), 0) };
  }).sort((a, b) => num(a.no) - num(b.no));
  const w = semanaISO(ini);
  return { inicio: ini, fin: dias[6], dias, semana: w.semana, anio: w.anio, filas, generado: new Date().toISOString() };
}
function tablaSemana(D) {
  const v = x => x === 1 ? '1' : x === 'i' ? '<small style="font-size:9.5px">1 marca</small>' : '';
  return `<div class="tw"><table class="t nom"><tr><th>No.</th><th>Nombre</th><th>Ajustero</th>${D.dias.map(d => `<th class="c">${diaSem(d).slice(0, 2)}<br>${d.slice(8)}</th>`).join('')}<th class="n">Días</th><th class="n">Incomp.</th><th class="n">HE aut.</th><th class="n">HE por aut.</th><th class="n">HE sin asist.</th></tr>
    ${D.filas.map(f => `<tr><td class="mono">${esc(f.no)}</td><td class="nm"><b>${esc(f.nombre)}</b><div class="xs">${esc([f.puesto, f.categoria, f.horario].filter(Boolean).join(' · '))}</div></td><td class="xs">${esc(f.ajustero)}</td>${f.d.map((x, k) => `<td class="c ${x === 1 ? 'd1' : x === 'i' ? 'dh' : ''}">${v(x)}${f.he[k] ? `<sup>+${f.he[k]}</sup>` : ''}</td>`).join('')}<td class="n"><b>${fCant(f.dias)}</b></td><td class="n">${f.inc || ''}</td><td class="n">${f.heT || ''}</td><td class="n" style="${f.hePend ? 'color:var(--warn);font-weight:800' : ''}">${f.hePend || ''}</td><td class="n" style="${f.heSin ? 'color:var(--bad);font-weight:800' : ''}">${f.heSin || ''}</td></tr>`).join('')}</table></div>`;
}
function exportarSemana(D) {
  const hd = ['No.', 'Nombre', 'Oficio', 'Categoría', 'Ajustero', 'Horario'].concat(D.dias.map(d => `${diaSem(d)} ${fFecha(d)}`)).concat(['Días', 'Incompletos']).concat(D.dias.map(d => `HE ${fFecha(d)}`)).concat(['Total HE autorizadas', 'HE por autorizar', 'HE sin asistencia']);
  const rows = D.filas.map(f => [f.no, f.nombre, f.puesto, f.categoria, f.ajustero, f.horario].concat(f.d.map(x => x === 1 ? 1 : x === 'i' ? 'INC' : 0)).concat([f.dias, f.inc]).concat(f.he.map(x => x || '')).concat([f.heT, f.hePend, f.heSin]));
  exportar(`SEMANA ${D.semana} ${D.anio} ${S.obra.contrato || S.obra.clave} (${fFecha(D.inicio).replace(/\//g, '-')} al ${fFecha(D.fin).replace(/\//g, '-')})`, [{ name: `SEMANA ${D.semana}`, rows: [hd, ...rows], widths: [8, 34, 16, 13, 28, 10].concat(D.dias.map(() => 11)).concat([8, 11]).concat(D.dias.map(() => 10)).concat([12, 12, 12]) }]);
}
function vistaCierreSemana(W) {
  const hoy = hoyISO(), actual = lunesDe(hoy); const S8 = Array.from({ length: 10 }, (_, k) => sumDias(actual, -7 * k));
  let ini = S._ciIni || (semanaCerrada(sumDias(actual, -7)) ? actual : sumDias(actual, -7));
  const opt = () => S8.map(x => { const w = semanaISO(x), c = semanaCerrada(x); return `<option value="${x}" ${x === ini ? 'selected' : ''}>Semana ${w.semana} · ${fFecha(x)} – ${fFecha(sumDias(x, 6))}${c ? ' · CERRADA' : x === actual ? ' · en curso' : ''}</option>`; }).join('');
  W.innerHTML = `<div class="row" style="margin-bottom:10px"><select class="i" id="ciS" style="max-width:360px">${opt()}</select><span class="sp"></span><button class="btn" id="ciX">${ic('down', 16)} Excel de la semana</button>${perm('cerrar_semana') ? '<button class="btn p" id="ciC">Cerrar semana</button>' : ''}</div><div id="ciR"></div><div id="ciL" style="margin-top:16px"></div>`;
  const lista = () => { const L = (S.d.cierres || []).slice().sort((a, b) => a.inicio < b.inicio ? 1 : -1);
    $('#ciL').innerHTML = `<div class="card" style="padding:0"><div style="padding:14px 16px 0"><h2>Semanas cerradas</h2></div>${L.length ? `<div class="list">${L.map(c => `<div class="it" style="cursor:default"><span class="ib">${ic('check')}</span><div class="grow"><div class="t1">Semana ${c.semana} · ${fFecha(c.inicio)} – ${fFecha(c.fin)}</div><div class="xs">Cerrada el ${fFechaHora(c.cerrada_en)} por ${esc(perfilNombre(c.cerrada_por))} · ${(c.datos.filas || []).length} personas</div></div><button class="btn sm" data-x="${c.id}">${ic('down', 16)} Excel</button></div>`).join('')}</div>` : '<div class="empty">Todavía no hay semanas cerradas.</div>'}</div>`;
    $$('[data-x]', W).forEach(b => b.onclick = () => exportarSemana((S.d.cierres || []).find(c => c.id === b.dataset.x).datos)); };
  const pintar = async () => {
    ini = S._ciIni = $('#ciS').value; await asegurarRango(ini); const cer = semanaCerrada(ini);
    if ($('#ciC')) { const b = $('#ciC'); b.textContent = cer ? 'Reabrir semana' : 'Cerrar semana'; b.className = cer ? 'btn bad' : 'btn p'; b.disabled = !cer && sumDias(ini, 6) >= hoy; b.title = !cer && sumDias(ini, 6) >= hoy ? 'La semana todavía no termina' : ''; }
    if (cer) { $('#ciR').innerHTML = `<div class="alert ok">Semana ${cer.semana} <b>cerrada</b> el ${fFechaHora(cer.cerrada_en)} por ${esc(perfilNombre(cer.cerrada_por))}. Ya no se puede mover asistencia ni horas extras de esos días. Lo que ves es la copia congelada.</div>` + tablaSemana(cer.datos); return; }
    const D = calcSemana(ini); const pend = D.filas.filter(f => f.hePend).length, sin = D.filas.filter(f => f.heSin).length, inc = D.filas.reduce((s, f) => s + f.inc, 0);
    $('#ciR').innerHTML = `<div class="grid g4 kp" style="margin-bottom:12px"><div class="kpi hero"><div class="l">Semana ${D.semana}</div><div class="v">${D.filas.filter(f => f.dias > 0).length}</div><div class="s">personas con asistencia</div></div><div class="kpi"><div class="l">Días trabajados</div><div class="v">${fCant(D.filas.reduce((s, f) => s + f.dias, 0))}</div></div><div class="kpi ${inc ? 'warn' : ''}"><div class="l">Días con una sola marca</div><div class="v">${inc}</div><div class="s">cuentan ${cfgRH().incompleto}</div></div><div class="kpi ${pend ? 'warn' : ''}"><div class="l">HE por autorizar</div><div class="v">${pend}</div><div class="s">${sin} con HE sin asistencia</div></div></div>
      ${pend ? `<div class="alert warn">Hay ${pend} personas con horas extras <b>por autorizar</b>. Autorízalas o recházalas en Horas extras antes de cerrar; si cierras así, no se pagan.</div>` : ''}` + tablaSemana(D);
  };
  $('#ciS').onchange = pintar; pintar(); lista();
  $('#ciX').onclick = () => { const c = semanaCerrada(ini); exportarSemana(c ? c.datos : calcSemana(ini)); };
  if ($('#ciC')) $('#ciC').onclick = async e => {
    const cer = semanaCerrada(ini);
    if (cer) {
      modal(`<h3 class="mh">Reabrir semana ${cer.semana}</h3><div class="sm">Se podrá volver a mover asistencia y horas extras del ${fFecha(cer.inicio)} al ${fFecha(cer.fin)}. Queda anotado en la bitácora.</div><label class="f" style="margin-top:10px">Motivo<input class="i" id="raM" placeholder="Faltó capturar el viernes…"></label><div class="row" style="margin-top:14px"><span class="sp"></span><button class="btn" id="raX">Cancelar</button><button class="btn bad" id="raOk">Reabrir</button></div>`, (box, close) => {
        $('#raX', box).onclick = close;
        $('#raOk', box).onclick = async ev => { const m = $('#raM', box).value.trim(); if (!m) return toast('Escribe el motivo');
          if (quincenaCerrada(cer.inicio) || quincenaCerrada(cer.fin)) return toast('La quincena de esas fechas ya está cerrada; no se puede reabrir la semana', 4500);
          await accion(ev.target, async () => { await DB.remove('cierres_semana', 'id', cer.id); await log('cierres_semana', cer.id, 'reabrir', `Semana ${cer.semana} (${fFecha(cer.inicio)} – ${fFecha(cer.fin)}) reabierta por ${S.me.nombre}: ${m}`); });
          close(); toast('Semana reabierta'); ir('asistencia/cierre'); };
      }); return;
    }
    const D = calcSemana(ini); const pend = D.filas.filter(f => f.hePend).length;
    if (await confirmar(`Cerrar semana ${D.semana}`, `Se congela la asistencia del ${fFecha(D.inicio)} al ${fFecha(D.fin)} (${D.filas.length} personas). Después nadie puede cambiar asistencia ni horas extras de esos días, a menos que se reabra.${pend ? `<br><br><b>${pend} personas tienen horas extras por autorizar</b>: quedan sin pagar.` : ''}`, { ok: 'Cerrar semana' }) === null) return;
    await accion(e.target, async () => { await DB.insert('cierres_semana', [{ obra_id: S.obra.id, semana: D.semana, anio: D.anio, inicio: D.inicio, fin: D.fin, cerrada_por: S.me.id, cerrada_en: new Date().toISOString(), datos: D }]); await log('cierres_semana', null, 'cerrar', `Semana ${D.semana} (${fFecha(D.inicio)} – ${fFecha(D.fin)}) cerrada por ${S.me.nombre}`); });
    toast(`Semana ${D.semana} cerrada`); exportarSemana(D); ir('asistencia/cierre');
  };
}

// ----- Nómina de mexicanos (otra nómina: sueldo por periodo, con cuentas) -----
const esMex = t => (cfgRH().excluir || []).map(x => String(x).toUpperCase()).includes(String(t.nacionalidad || '').toUpperCase());
function calcMex(per) {
  const A = (S.d.ajustes || []).filter(a => a.inicio === per.inicio && a.fin === per.fin);
  const T = (S.d.trabajadores || []).filter(t => esMex(t) && (t.obra_id === S.obra.id || A.some(a => a.trabajador_id === t.id)) && (t.estatus !== 'baja' || (t.fecha_baja && t.fecha_baja >= per.inicio)));
  const nDias = rangoDias(per.inicio, per.fin).length;
  return T.map(t => {
    const p = priv(t.id), b = banco(t.id), a = A.find(x => x.trabajador_id === t.id) || {};
    const desde = t.fecha_ingreso && t.fecha_ingreso > per.inicio ? t.fecha_ingreso : per.inicio, hasta = t.estatus === 'baja' && t.fecha_baja && t.fecha_baja < per.fin ? t.fecha_baja : per.fin;
    const dDef = desde > hasta ? 0 : rangoDias(desde, hasta).length;
    const dias = a.dias != null ? num(a.dias) : dDef, sd = p.salario_diario != null ? num(p.salario_diario) : 0;
    const comp = a.complemento != null ? num(a.complemento) : num(p.complemento || 0), otros = num(a.otros || 0), desc = num(a.descuentos || 0);
    const asis = rangoDias(per.inicio, per.fin).filter(d => { const x = asisDe(t.id, d); return x && x.entrada && x.salida; }).length;
    return { id: t.id, aj: a.id, no: t.no_empleado, nombre: t.nombre, puesto: t.puesto || '', categoria: t.categoria || '', estatus: t.estatus, sd, dias, dDef, nDias, comp, otros, desc, nota: a.nota || '', asis,
      sueldo: r4(sd * dias), total: r4(sd * dias + comp + otros - desc), banco: b.banco || '', tipo_cuenta: b.tipo_cuenta || '', cuenta: b.cuenta || '', titular: b.titular || '', cedula_titular: b.cedula_titular || '' };
  }).sort((x, y) => num(x.no) - num(y.no));
}
function tablaMex(F, editable, cuentas) {
  const inp = (f, k, v, w = 80) => editable ? `<input class="i num" style="width:${w}px;padding:6px 8px" data-aj="${f.id}" data-k="${k}" value="${v}">` : fCant(v);
  return `<div class="tw"><table class="t nom"><tr><th>No.</th><th>Nombre</th><th class="n">Salario diario</th><th class="n">Días</th><th class="n">Sueldo</th><th class="n">Complemento</th><th class="n">Otros (+)</th><th class="n">Descuentos (−)</th><th class="n">Total</th>${cuentas ? '<th>Banco</th><th>Cuenta</th><th>Titular</th>' : ''}<th>Nota</th>${editable && perm('editar_personal') ? '<th></th>' : ''}</tr>
    ${F.map(f => `<tr><td class="mono">${esc(f.no)}</td><td class="nm"><b>${esc(f.nombre)}</b><div class="xs">${esc([f.puesto, f.categoria].filter(Boolean).join(' · '))}${f.estatus === 'baja' ? ' · <span style="color:var(--bad)">BAJA</span>' : ''}${f.asis ? ` · ${f.asis} días con asistencia` : ''}</div></td><td class="n">${f.sd ? fMon(f.sd) : '<span style="color:var(--bad)">sin salario</span>'}</td><td class="n">${inp(f, 'dias', f.dias, 64)}</td><td class="n">${fMon(f.sueldo)}</td><td class="n">${inp(f, 'complemento', f.comp)}</td><td class="n">${inp(f, 'otros', f.otros)}</td><td class="n">${inp(f, 'descuentos', f.desc)}</td><td class="n"><b>${fMon(f.total)}</b></td>${cuentas ? `<td class="xs">${esc([f.banco, f.tipo_cuenta].filter(Boolean).join(' · ') || '—')}</td><td class="mono">${esc(f.cuenta || '—')}</td><td class="xs">${esc(f.titular || '')}</td>` : ''}<td>${editable ? `<input class="i" style="min-width:140px;padding:6px 8px" data-aj="${f.id}" data-k="nota" value="${esc(f.nota)}">` : esc(f.nota)}</td>${editable && perm('editar_personal') ? `<td><button class="btn sm" data-q="${f.id}" title="Quitar de esta nómina">✕</button></td>` : ''}</tr>`).join('')}
    <tr><td></td><td><b>TOTAL (${F.length})</b></td><td></td><td class="n"><b>${fCant(F.reduce((s, f) => s + f.dias, 0))}</b></td><td class="n"><b>${fMon(F.reduce((s, f) => s + f.sueldo, 0))}</b></td><td class="n">${fMon(F.reduce((s, f) => s + f.comp, 0))}</td><td class="n">${fMon(F.reduce((s, f) => s + f.otros, 0))}</td><td class="n">${fMon(F.reduce((s, f) => s + f.desc, 0))}</td><td class="n"><b>${fMon(F.reduce((s, f) => s + f.total, 0))}</b></td>${cuentas ? '<td></td><td></td><td></td>' : ''}<td></td>${editable && perm('editar_personal') ? '<td></td>' : ''}</tr></table></div>`;
}
function exportarMex(F, per, enviar = false) {
  const cuentas = perm('ver_cuentas'); const n = F.length;
  const hd = ['No.', 'Nombre', 'Oficio', 'Categoría', 'Salario diario', 'Días', 'Sueldo', 'Complemento', 'Otros', 'Descuentos', 'Total a pagar'].concat(cuentas ? ['Banco', 'Tipo de cuenta', 'Cuenta', 'Titular', 'Cédula titular'] : []).concat(['Nota']);
  const rows = F.map((f, k) => { const r = k + 2; return [f.no, f.nombre, f.puesto, f.categoria, f.sd, f.dias, { f: `E${r}*F${r}` }, f.comp, f.otros, f.desc, { f: `G${r}+H${r}+I${r}-J${r}` }].concat(cuentas ? [f.banco, f.tipo_cuenta, String(f.cuenta || ''), f.titular, String(f.cedula_titular || '')] : []).concat([f.nota]); });
  const tot = ['', 'TOTAL', '', '', '', { f: `SUM(F2:F${n + 1})` }, { f: `SUM(G2:G${n + 1})` }, { f: `SUM(H2:H${n + 1})` }, { f: `SUM(I2:I${n + 1})` }, { f: `SUM(J2:J${n + 1})` }, { f: `SUM(K2:K${n + 1})` }];
  (enviar ? compartirXLSX : exportar)(`NOMINA MEXICANOS ${S.obra.contrato || S.obra.clave} ${fFecha(per.inicio).replace(/\//g, '-')} al ${fFecha(per.fin).replace(/\//g, '-')}`, [{ name: 'NÓMINA MEXICANOS', rows: [hd, ...rows, tot], widths: [8, 34, 16, 13, 13, 7, 14, 13, 12, 12, 15].concat(cuentas ? [14, 12, 18, 28, 16] : []).concat([28]), money: [4, 6, 7, 8, 9, 10] }]);
}
function vistaMex(W) {
  const P = periodos(10); let p = S._mxP ?? 0; const cuentas = perm('ver_cuentas');
  const cerrada = per => (S.d.nominas || []).find(n => n.tipo === 'mex' && n.inicio === per.inicio && n.fin === per.fin);
  W.innerHTML = `<div class="row" style="margin-bottom:10px"><select class="i" id="mxP" style="max-width:280px">${P.map((x, k) => `<option value="${k}" ${k === p ? 'selected' : ''}>${fFecha(x.inicio)} – ${fFecha(x.fin)}${cerrada(x) ? ' · CERRADA' : ''}</option>`).join('')}</select>${perm('editar_personal') ? `<input class="i" id="mxA" placeholder="Agregar trabajador (No. o nombre)…" style="max-width:280px">` : ''}<span class="sp"></span><button class="btn" id="mxX">${ic('down', 16)} Excel</button><button class="btn" id="mxE">${ic('send', 16)} Enviar</button><button class="btn p" id="mxC">Cerrar nómina</button></div>
    <div class="xs" style="margin-bottom:8px">Entra quien tenga nacionalidad <b>${esc((cfgRH().excluir || []).join(', ') || '—')}</b> (se cambia en Reglas). Los días salen del periodo completo (o desde su ingreso / hasta su baja) y se pueden ajustar. Sueldo = salario diario × días · Total = sueldo + complemento + otros − descuentos.${cuentas ? '' : ' <b>No tienes permiso para ver cuentas bancarias.</b>'}</div><div id="mxS"></div><div id="mxR"></div>`;
  let F = [];
  const pintar = async () => {
    p = S._mxP = +$('#mxP').value; const per = P[p]; await asegurarRango(per.inicio); const cer = cerrada(per);
    $('#mxC').disabled = !!cer; $('#mxC').title = cer ? 'Ya está cerrada' : '';
    if (cer) { F = cer.datos.filas; $('#mxR').innerHTML = `<div class="alert ok">Nómina de mexicanos <b>cerrada</b> el ${fFechaHora(cer.cerrada_en)} por ${esc(perfilNombre(cer.cerrada_por))}. Es la copia congelada.</div>` + tablaMex(F, false, cuentas); return; }
    F = calcMex(per);
    const sinCta = F.filter(f => !f.cuenta).length, sinSd = F.filter(f => !f.sd).length;
    $('#mxR').innerHTML = `<div class="grid g4 kp" style="margin-bottom:12px"><div class="kpi hero"><div class="l">Personas</div><div class="v">${F.length}</div></div><div class="kpi"><div class="l">Total a pagar</div><div class="v">${fMon(F.reduce((s, f) => s + f.total, 0))}</div></div><div class="kpi ${sinSd ? 'bad' : ''}"><div class="l">Sin salario</div><div class="v">${sinSd}</div><div class="s">viene de Integra</div></div><div class="kpi ${sinCta && cuentas ? 'warn' : ''}"><div class="l">Sin cuenta</div><div class="v">${cuentas ? sinCta : '—'}</div></div></div>` + (F.length ? tablaMex(F, true, cuentas) : '<div class="empty">No hay trabajadores mexicanos en este contrato. Agrégalos con el buscador de arriba.</div>');
    $$('#mxR [data-aj]').forEach(i => i.onchange = async () => { const f = F.find(x => x.id === i.dataset.aj); const k = i.dataset.k; const val = k === 'nota' ? i.value.trim() : num(i.value);
      const row = { dias: f.dias, complemento: f.comp, otros: f.otros, descuentos: f.desc, nota: f.nota, [k]: val };
      try { if (f.aj) { const r = await DB.update('nomina_ajustes', f.aj, row); const L = S.d.ajustes; L[L.findIndex(x => x.id === f.aj)] = r; }
        else { const [r] = await DB.insert('nomina_ajustes', [{ obra_id: S.obra.id, inicio: per.inicio, fin: per.fin, trabajador_id: f.id, ...row }]); (S.d.ajustes || (S.d.ajustes = [])).push(r); }
        setTimeout(pintar); } catch (er) { toast('No se pudo: ' + er.message, 4500); } });
    $$('#mxR [data-q]').forEach(b => b.onclick = async () => { const t = trab(b.dataset.q); if (await confirmar('Quitar de la nómina de mexicanos', `${esc(t.nombre)} deja de tener nacionalidad ${esc(t.nacionalidad)} y pasa a la nómina normal de la obra.`, { ok: 'Quitar' }) === null) return;
      try { const r = await DB.update('trabajadores', t.id, { nacionalidad: null }); Object.assign(t, r); await log('trabajadores', t.id, 'nacionalidad', `${t.nombre} quitado de la nómina de mexicanos por ${S.me.nombre}`); pintar(); } catch (er) { toast('No se pudo: ' + er.message, 4500); } });
  };
  if ($('#mxA')) { const box = document.createElement('div'); box.className = 'sugg'; $('#mxA').after(box);
    $('#mxA').oninput = () => { const q = $('#mxA').value.trim().toUpperCase(); if (q.length < 2) { box.innerHTML = ''; return; }
      const L = (S.d.trabajadores || []).filter(t => !esMex(t) && t.estatus !== 'baja' && (t.no_empleado + ' ' + t.nombre).toUpperCase().includes(q)).slice(0, 8);
      box.innerHTML = L.map(t => `<button data-m="${t.id}"><b>${esc(t.no_empleado)}</b> ${esc(t.nombre)} <span class="xs">${esc(t.puesto || '')}</span></button>`).join('') || '<div class="xs" style="padding:8px">Nadie con ese nombre</div>';
      $$('[data-m]', box).forEach(b => b.onclick = async () => { const t = trab(b.dataset.m); const nac = (cfgRH().excluir || ['MEX'])[0] || 'MEX';
        try { const r = await DB.update('trabajadores', t.id, { nacionalidad: nac, obra_id: t.obra_id || S.obra.id }); Object.assign(t, r); await log('trabajadores', t.id, 'nacionalidad', `${t.nombre} agregado a la nómina de mexicanos por ${S.me.nombre}`); $('#mxA').value = ''; box.innerHTML = ''; toast(`${t.nombre} agregado`); pintar(); } catch (er) { toast('No se pudo: ' + er.message, 4500); } }); }; }
  $('#mxP').onchange = pintar; pintar();
  $('#mxX').onclick = () => exportarMex(F, P[p]);
  $('#mxE').onclick = () => exportarMex(F, P[p], true);
  $('#mxC').onclick = async e => { const per = P[p]; F = calcMex(per); if (!F.length) return toast('No hay nadie en esta nómina');
    if (await confirmar('Cerrar nómina de mexicanos', `Se congela la nómina del ${fFecha(per.inicio)} al ${fFecha(per.fin)}: ${F.length} personas, total ${fMon(F.reduce((s, f) => s + f.total, 0))}.`, { ok: 'Cerrar nómina' }) === null) return;
    await accion(e.target, async () => { await DB.insert('nominas', [{ obra_id: S.obra.id, tipo: 'mex', inicio: per.inicio, fin: per.fin, estado: 'cerrada', cerrada_por: S.me.id, cerrada_en: new Date().toISOString(), datos: { inicio: per.inicio, fin: per.fin, filas: F, generado: new Date().toISOString() } }]); await log('nominas', null, 'cerrar', `Nómina de mexicanos ${fFecha(per.inicio)} – ${fFecha(per.fin)} cerrada por ${S.me.nombre}`); });
    toast('Nómina de mexicanos cerrada'); exportarMex(F, per); ir('nomina/mex'); };
}

// ----- Enviar un Excel (celular: WhatsApp / correo; compu: se descarga para adjuntarlo) -----
async function compartirXLSX(nombre, hojas) {
  const fn = nombre.replace(/[\\/:*?"<>|]/g, '-') + '.xlsx';
  try {
    const blob = XLSXLite.blob(hojas); const file = new File([blob], fn, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: fn, text: `I2M · ${S.obra.nombre} · ${fn}` }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  exportar(nombre, hojas); toast('Se descargó el Excel: adjúntalo en tu correo o WhatsApp', 4500);
}

// ----- Nómina en el mismo formato del Reporte del MAESTRO -----
const DIA_LARGO = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const xcol = n => { let s = ''; n++; while (n) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
function hojasNomina(D, per) {
  const sueldo = perm('ver_sueldos'), c = cfgRH(), nD = D.dias.length, F = D.filas;
  const hj = c.horas_jornada || 8, fac = c.factor_he || 1;
  const T0 = 10 + 3 * nD; // TOTAL DIAS ADMIN
  const C = { adm: T0, aju: T0 + 1, he: T0 + 2, cd: T0 + 3, che: T0 + 4, atr: T0 + 5, ct: T0 + 6, desc: T0 + 7, pre: T0 + 8, tp: T0 + 9, obs: T0 + 10, fp: T0 + 12 };
  const r1 = ['', '', '', 'FECHA INICIAL:', fFecha(per.inicio), 'FECHA FINAL:', fFecha(per.fin), '', '', ''], r2 = Array(10).fill('');
  D.dias.forEach(d => { r1.push(DIA_LARGO[new Date(d + 'T12:00:00').getDay()], '', ''); r2.push(fFecha(d), '', ''); });
  const hd = ['No. EMPLEADO', 'OPERARIOS', 'AJUSTERO', 'SUPERVISOR', 'CATEGORIA', 'OFICIO', 'CONTRATO', 'GRATIFICACIONES', 'SALARIO X DIA', 'COSTE HORAS EXTRA'];
  D.dias.forEach(d => { const f = fFecha(d); hd.push(`ADMIN\n${f}\n(DIAS)`, `AJUSTE\n${f}\n(DIAS)`, `EXTRA\n${f}\n(HORAS)`); });
  hd.push('TOTAL DIAS ADMIN', 'TOTAL DIAS\n AJUSTE', 'TOTAL H. EXTRAS', 'COSTE DIAS', 'COSTE H. EXTRAS', 'ATRASOS/OTROS', 'COSTE TOTAL', 'DESCUENTOS', 'PRESTAMO', 'TOTAL A PAGAR', 'OBSERVACIONES', '', 'FORMA DE PAGO');
  const rows = [[], r1, r2, hd];
  const L = k => xcol(k);
  F.forEach((f, k) => {
    const r = rows.length + 1, row = [isFinite(+f.no) && f.no !== '' ? +f.no : f.no, f.nombre, f.ajustero || '', f.supervisor || '', f.categoria || '', f.puesto || '', f.contrato || S.obra.contrato || S.obra.clave || '', '',
      sueldo && f.sd != null ? f.sd : '', sueldo && f.sd != null ? { f: `I${r}/${hj}*${fac}` } : ''];
    D.dias.forEach((d, i) => row.push(f.d[i] === 0 ? 0 : f.d[i], '', f.he[i] || ''));
    const cols = off => D.dias.map((d, i) => `${L(10 + 3 * i + off)}${r}`).join('+');
    row.push({ f: cols(0) }, { f: `N(${cols(1).replace(/\+/g, ')+N(')})` }, { f: `N(${cols(2).replace(/\+/g, ')+N(')})` });
    if (sueldo) row.push({ f: `(${L(C.adm)}${r}+${L(C.aju)}${r})*N(I${r})` }, { f: `${L(C.he)}${r}*N(J${r})` }, '', { f: `N(H${r})+${L(C.cd)}${r}+${L(C.che)}${r}+N(${L(C.atr)}${r})` }, '', '', { f: `${L(C.ct)}${r}-N(${L(C.desc)}${r})-N(${L(C.pre)}${r})` });
    else row.push('', '', '', '', '', '', '');
    row.push(f.estatus === 'baja' ? 'BAJA' : '', '', f.forma_pago || 'DIAS');
    rows.push(row);
  });
  const ini = 5, fin = rows.length;
  if (F.length) { const tot = ['', 'TOTAL', '', '', '', '', '', { f: `SUM(H${ini}:H${fin})` }, '', ''].concat(Array(3 * nD).fill(''));
    [C.adm, C.aju, C.he].concat(sueldo ? [C.cd, C.che, C.atr, C.ct, C.desc, C.pre, C.tp] : []).forEach(ci => { while (tot.length < ci) tot.push(''); tot[ci] = { f: `SUM(${L(ci)}${ini}:${L(ci)}${fin})` }; });
    rows.push(tot); }
  const money = sueldo ? [7, 8, 9, C.cd, C.che, C.atr, C.ct, C.desc, C.pre, C.tp] : [];
  const widths = [9, 32, 24, 16, 13, 14, 22, 13, 13, 13].concat(D.dias.map(() => [7, 7, 7]).flat()).concat([10, 10, 10, 14, 14, 12, 14, 12, 12, 14, 26, 3, 12]);
  // AJUSTEROS
  const aj = {}; F.forEach(f => { const k = f.ajustero || '(sin ajustero)'; const a = aj[k] || (aj[k] = { n: 0, dias: 0, he: 0, imp: 0 }); a.n++; a.dias += f.dias; a.he += f.heT; a.imp += (f.impDias || 0) + (f.impHE || 0); });
  const ajRows = [['AJUSTERO', 'PERSONAS', 'DÍAS', 'H. EXTRAS'].concat(sueldo ? ['COSTE TOTAL'] : [])].concat(Object.entries(aj).sort((a, b) => a[0] < b[0] ? -1 : 1).map(([k, a]) => [k, a.n, r4(a.dias), r4(a.he)].concat(sueldo ? [r4(a.imp)] : [])));
  // TOTALES POR DÍA
  const tdRows = [['FECHA', 'DÍA', 'CON ASISTENCIA', 'UNA SOLA MARCA', 'H. EXTRAS']].concat(D.dias.map((d, i) => [fFecha(d), DIA_LARGO[new Date(d + 'T12:00:00').getDay()], F.filter(f => f.d[i] === 1).length, F.filter(f => f.di && f.di[i]).length || '', r4(F.reduce((s, f) => s + (f.he[i] || 0), 0))]));
  return [
    { name: 'Reporte', rows, widths, money, header: false, headRows: [3], freeze: 4, wrap: [] },
    { name: 'AJUSTEROS', rows: ajRows, widths: [34, 10, 10, 10, 16], money: sueldo ? [4] : [] },
    { name: 'TOTALES POR DÍA', rows: tdRows, widths: [12, 12, 16, 16, 12] },
    { name: 'LLEGADAS TARDE', rows: [['Fecha', 'No.', 'Nombre', 'Ajustero', 'Minutos tarde', 'H. extras ese día']].concat(F.flatMap(f => D.dias.map((d, i) => f.rt && f.rt[i] ? [fFecha(d), f.no, f.nombre, f.ajustero || '', f.rt[i], f.he[i] || ''] : null).filter(Boolean))), widths: [12, 8, 34, 28, 14, 16] },
    { name: 'HE SIN ASISTENCIA', rows: [['Fecha', 'No.', 'Nombre', 'Horas', 'Capturó']].concat(D.heSinAsis.map(x => [fFecha(x.fecha), x.no, x.nombre, x.horas, x.capturo])), widths: [12, 8, 34, 8, 28] }];
}
function exportarNomina(D, per, enviar = false) {
  const nombre = `NOMINA ${S.obra.contrato || S.obra.clave} ${fFecha(per.inicio).replace(/\//g, '-')} al ${fFecha(per.fin).replace(/\//g, '-')}`;
  const H = hojasNomina(D, per); return enviar ? compartirXLSX(nombre, H) : exportar(nombre, H);
}

// ----- Fotos y documentos del trabajador -----
const DOCS_T = [['foto', 'Foto de la persona'], ['doc_frente', 'Documento (frente)'], ['doc_vuelta', 'Documento (vuelta)']];
const docDe = (tid, tipo) => (S.d.trab_docs || []).filter(d => d.trabajador_id === tid && d.tipo === tipo).sort((a, b) => a.creado < b.creado ? 1 : -1)[0];
function bloqueDocsTrabajador(el, t) {
  const verDoc = perm('ver_documentos'), ed = perm('editar_personal');
  const T = DOCS_T.filter(([k]) => k === 'foto' || verDoc);
  el.innerHTML = `<div class="sec-t">Foto y documento de identidad ${verDoc ? '' : '<span class="xs">(el documento solo lo ve quien tiene permiso)</span>'}</div><div class="docs-t">${T.map(([k, n]) => `<div class="dt" data-t="${k}"><div class="dt-img">${docDe(t.id, k) ? '<div class="ev-ld"></div>' : `<span>${ic(k === 'foto' ? 'users' : 'file', 26)}</span>`}</div><div class="xs">${n}</div>${ed ? `<label class="btn sm">${docDe(t.id, k) ? 'Cambiar' : 'Subir'}<input type="file" accept="image/*" ${k === 'foto' ? 'capture="user"' : 'capture="environment"'} hidden data-up="${k}"></label>` : ''}</div>`).join('')}</div>`;
  T.forEach(async ([k]) => { const d = docDe(t.id, k); if (!d) return; try { const url = await DB.urlArchivo(d.ruta, 'personal'); const box = $(`[data-t="${k}"] .dt-img`, el); if (!box) return; box.innerHTML = `<img src="${url}" alt="">`; box.onclick = () => modal(`<img src="${url}" style="width:100%;border-radius:12px" alt=""><div class="row" style="margin-top:10px"><span class="xs">Subido el ${fFechaHora(d.creado)} por ${esc(perfilNombre(d.subido_por))}</span><span class="sp"></span><button class="btn" onclick="this.closest('.modal').remove()">Cerrar</button></div>`); } catch (e) { } });
  $$('[data-up]', el).forEach(inp => inp.onchange = async () => { const f = inp.files[0]; if (!f) return; const k = inp.dataset.up;
    try { const blob = await comprimirImagen(f, 1400, 0.75); const ruta = await DB.subirArchivo(blob, `${t.id}/${k}-${Date.now()}.jpg`, 'personal');
      const [r] = await DB.insert('trabajador_docs', [{ trabajador_id: t.id, tipo: k, ruta, nombre: f.name, subido_por: S.me.id }]); (S.d.trab_docs || (S.d.trab_docs = [])).push(r);
      if (k === 'foto') { const u = await DB.update('trabajadores', t.id, { foto_ruta: ruta }).catch(() => null); if (u) Object.assign(t, u); }
      await log('trabajadores', t.id, 'documento', `${DOCS_T.find(x => x[0] === k)[1]} de ${t.nombre} subido por ${S.me.nombre}`);
      toast('Guardado'); bloqueDocsTrabajador(el, t); } catch (e) { toast('No se pudo subir: ' + e.message, 4500); } });
}

// ----- Factura de la compra (en la OC) -----
function bloqueFacturaOC(el, o) {
  const puede = can.crearOC() || can.almacen(); if (!puede || ['borrador', 'cancelada', 'rechazada'].includes(o.estado)) return;
  const tiene = (S.d.adjuntos || []).some(a => a.oc_id === o.id && !a.mov_id && a.tipo === 'factura');
  el.innerHTML = `<div class="card"><h2>${ic('file')} Factura de la compra ${tiene ? '<span class="tag ok">Ya tiene factura</span>' : '<span class="tag warn">Sin factura</span>'}</h2><div class="xs" style="margin-bottom:8px">Sube la factura del proveedor (PDF o foto). Las facturas que llegan con el material se suben al recibir en almacén.</div><div id="foEv"></div><div class="row" style="margin-top:10px"><span class="sp"></span><button class="btn p" id="foOk">Guardar factura</button></div></div>`;
  const EV = bloqueEvidencias($('#foEv', el), { fotos: true, factura: true });
  $('#foOk', el).onclick = async e => { const ev = await EV.obtener(); if (!ev.length) return toast('Elige la factura o toma la foto');
    await accion(e.target, async () => { await guardarEvidencias(ev.map(x => x.tipo === 'foto' ? { ...x, tipo: 'factura' } : x), { oc_id: o.id }); await log('ordenes_compra', o.id, 'factura', `Factura de la OC ${o.folio} subida por ${S.me.nombre}`); });
    toast('Factura guardada'); ir('oc/' + o.id); };
}

// ----- Salidas de material (con o sin requisa) -----
function vistaSalidas(W, ref) {
  if (ref === 'nueva') return formMovimiento(W, 'salida', { volver: 'salidas' });
  const L = S.d.movimientos.filter(m => m.tipo === 'salida').slice().sort((a, b) => (a.fecha + a.folio) < (b.fecha + b.folio) ? 1 : -1);
  W.innerHTML = `<div class="row" style="margin-bottom:10px"><div class="xs">Salidas de material del almacén: contra requisa o directas (sin requisa).</div><span class="sp"></span><a class="btn" href="#almacen/entregar">Entregar contra requisa</a>${can.almacen() ? `<a class="btn p" href="#almacen/salidas/nueva">${ic('plus', 18)} Nueva salida sin requisa</a>` : ''}</div>
    <div class="card" style="padding:0">${L.length ? `<div class="list">${L.map(m => { const r = byId('requisiciones', m.req_id); const n = S.d.mov_items.filter(i => i.mov_id === m.id).length; return `<div class="it" onclick="location.hash='almacen/movimientos/${m.id}'"><span class="ib">${ic('box')}</span><div class="grow"><div class="t1">${esc(m.folio)} · ${fFecha(m.fecha)} ${r ? `<span class="tag">${esc(r.folio)}</span>` : '<span class="tag warn">Sin requisa</span>'}</div><div class="xs">${esc([m.empresa, m.persona, m.destino].filter(Boolean).join(' · '))} · ${n} material${n === 1 ? '' : 'es'}</div></div></div>`; }).join('')}</div>` : '<div class="empty">Todavía no hay salidas.</div>'}</div>`;
}

// ----- Inventario inicial: importar de Excel -----
async function importarInventarioInicial(file, L) {
  const sheets = await XLSXLite.read(await file.arrayBuffer());
  const nh = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  let hoja = null, hr = -1, ci = {};
  for (const sh of sheets) { for (let r = 0; r < Math.min(20, sh.rows.length); r++) { const h = (sh.rows[r] || []).map(nh); const cant = h.findIndex(x => x.startsWith('cant') || x === 'existencia' || x === 'conteo'); if (cant >= 0) { hoja = sh; hr = r; ci = { cant, clave: h.findIndex(x => ['clave', 'codigo', 'cod', 'sku'].includes(x)), desc: h.findIndex(x => x.startsWith('descrip') || x === 'material' || x === 'concepto'), uni: h.findIndex(x => x.startsWith('unid') || x === 'um') }; break; } } if (hoja) break; }
  if (!hoja) throw new Error('No encontré la columna CANTIDAD');
  const porClave = {}, porDesc = {}; S.d.insumos.forEach(i => { if (i.clave) porClave[nh(i.clave)] = i; porDesc[nh(i.descripcion)] = i; });
  let ok = 0; const nuevos = [];
  hoja.rows.slice(hr + 1).forEach(r => { const q = num(r[ci.cant]); if (!(q > 0)) return; const cl = ci.clave >= 0 ? r[ci.clave] : '', ds = ci.desc >= 0 ? String(r[ci.desc] || '').trim() : '';
    const ins = (cl && porClave[nh(cl)]) || (ds && porDesc[nh(ds)]);
    if (ins) { const ya = L.find(l => l.insumo_id === ins.id); if (ya) ya.cantidad = num(ya.cantidad) + q; else L.push({ insumo_id: ins.id, descripcion: ins.descripcion, unidad: ins.unidad, cantidad: q }); ok++; }
    else if (ds || cl) nuevos.push({ clave: String(cl || ''), descripcion: (ds || String(cl)).toUpperCase(), unidad: String(ci.uni >= 0 ? r[ci.uni] || 'PZA' : 'PZA').toUpperCase(), cantidad: q }); });
  return { ok, nuevos };
}
function formatoInventarioInicial() {
  const ids = new Set((S.d.presupuesto || []).map(p => p.insumo_id).filter(Boolean));
  const L = (ids.size ? S.d.insumos.filter(i => ids.has(i.id)) : []).slice(0, 3000);
  exportar('Formato inventario inicial ' + (S.obra.contrato || S.obra.clave), [{ name: 'INVENTARIO INICIAL', rows: [['CLAVE', 'DESCRIPCIÓN', 'UNIDAD', 'CANTIDAD']].concat(L.map(i => [i.clave || '', i.descripcion, i.unidad, ''])), widths: [16, 60, 10, 12] }]);
}

// ===== MÁS (celular) =====
// =====================================================================
// ESTIMACIONES (cobro al cliente) · CATÁLOGO DEL CONTRATO · COSTOS
// Formato basado en la estimación de Palace (carátula CD-COAF-CEO-01,
// resumen CD-COAF-REO-01, números generadores, croquis y reporte fotográfico)
// =====================================================================
const EST_EST = { borrador: ['Borrador', ''], revision: ['En revisión', 'info'], autorizada: ['Autorizada', 'ok'], facturada: ['Facturada', 'warn'], pagada: ['Pagada', 'ok'], cancelada: ['Cancelada', 'bad'] };
const EST_TIPOS = ['ORDINARIA', 'ADICIONAL', 'EXTRAORDINARIA'];
const CONC_TIPOS = ['ORDINARIO', 'ADICIONAL', 'EXTRAORDINARIO'];
const tipoConc = t => ({ ORDINARIA: 'ORDINARIO', ADICIONAL: 'ADICIONAL', EXTRAORDINARIA: 'EXTRAORDINARIO' })[t] || 'ORDINARIO';
const CFG_EST_DEF = { contratista: 'I2M INGENIERÍA E INSTALACIONES MECÁNICAS', razon_social: '', proyecto: '', obra_nombre: '', oc: '', modificacion: 0, anticipo_pct: 0, anticipo_mod_pct: 0, anticipo_adic_pct: 0, fondo_pct: 5, retencion_pct: 0, impuesto_pct: 1.8, ret_imp_pct: 0, moneda: '',
  firmas: { contratista: '', contratista_cargo: 'GERENTE DE OBRA', gerente_obra: '', direccion: '', control: '', contraloria: '', gerencia: '' } };
function cfgEst() {
  const r = (S.d.contrato_config || []).find(x => x.obra_id === S.obra.id); const d = (r && r.datos) || {};
  return { ...CFG_EST_DEF, ...d, firmas: { ...CFG_EST_DEF.firmas, ...(d.firmas || {}) }, moneda: d.moneda || S.obra.moneda || 'USD', oc: d.oc || S.obra.contrato || '', razon_social: d.razon_social || S.obra.cliente || '', proyecto: d.proyecto || S.obra.proyecto || '', obra_nombre: d.obra_nombre || S.obra.nombre || '' };
}
const conceptosObra = () => (S.d.conceptos || []).filter(c => c.obra_id === S.obra.id).sort((a, b) => num(a.orden) - num(b.orden));
const estimsObra = () => (S.d.estimaciones || []).filter(e => e.obra_id === S.obra.id).sort((a, b) => num(a.numero) - num(b.numero));
const estItems = id => (S.d.est_items || []).filter(i => i.estimacion_id === id);
const estVig = e => e.estado !== 'cancelada';
const fMonE = n => { const cur = cfgEst().moneda || 'USD'; try { return num(n).toLocaleString('es-MX', { style: 'currency', currency: cur, minimumFractionDigits: 2 }); } catch (e) { return '$' + num(n).toFixed(2); } };
const pct1 = v => (num(v) * 100).toFixed(1).replace(/\.0$/, '') + '%';

function totalesContrato() {
  const cfg = cfgEst(), t = { ORDINARIO: 0, ADICIONAL: 0, EXTRAORDINARIO: 0 };
  conceptosObra().forEach(c => { const k = c.tipo || 'ORDINARIO'; t[k] = (t[k] || 0) + num(c.cantidad) * num(c.pu); });
  const inicial = t.ORDINARIO, mod = num(cfg.modificacion), adic = t.ADICIONAL, extra = t.EXTRAORDINARIO;
  const antI = inicial * num(cfg.anticipo_pct) / 100, antM = mod * num(cfg.anticipo_mod_pct) / 100, antA = adic * num(cfg.anticipo_adic_pct) / 100;
  return { inicial, mod, adic, extra, total: inicial + mod + adic + extra, antI, antM, antA, anticipo: antI + antM + antA };
}
// Importes de UNA estimación
function importesEst(e) {
  const pu = {}; conceptosObra().forEach(c => pu[c.id] = num(c.pu));
  const monto = estItems(e.id).reduce((s, i) => s + num(i.cantidad) * (pu[i.concepto_id] || 0), 0);
  const amort = monto * num(e.anticipo_pct) / 100, fondo = monto * num(e.fondo_pct) / 100, ret = monto * num(e.retencion_pct) / 100, cargos = num(e.cargos);
  const neto = monto - amort - fondo - ret - cargos, imp = monto * num(e.impuesto_pct) / 100, retImp = imp * num(e.ret_imp_pct) / 100;
  return { monto, amort, fondo, ret, cargos, neto, imp, retImp, total: neto + imp - retImp };
}
const sumImp = L => L.reduce((a, x) => { const r = importesEst(x); Object.keys(r).forEach(k => a[k] = (a[k] || 0) + r[k]); return a; }, { monto: 0, amort: 0, fondo: 0, ret: 0, cargos: 0, neto: 0, imp: 0, retImp: 0, total: 0 });
// Avance por concepto en una estimación (acumulado anterior, esta, acumulado actual, por estimar)
function avanceEst(e) {
  const prev = new Set(estimsObra().filter(x => estVig(x) && num(x.numero) < num(e.numero)).map(x => x.id));
  const ant = {}, esta = {}, item = {};
  (S.d.est_items || []).forEach(i => { if (prev.has(i.estimacion_id)) ant[i.concepto_id] = (ant[i.concepto_id] || 0) + num(i.cantidad); else if (i.estimacion_id === e.id) { esta[i.concepto_id] = (esta[i.concepto_id] || 0) + num(i.cantidad); item[i.concepto_id] = i; } });
  return conceptosObra().map(c => { const pu = num(c.pu), q = num(c.cantidad), a = ant[c.id] || 0, h = esta[c.id] || 0, t = a + h;
    return { c, pu, q, imp: q * pu, a, ia: a * pu, h, ih: h * pu, t, it: t * pu, pe: q - t, ipe: (q - t) * pu, av: q ? t / q : (t ? 1 : 0), exc: t > q + EPS, item: item[c.id] }; });
}
function estadoCuenta(e) {
  const T = totalesContrato(), prev = estimsObra().filter(x => estVig(x) && num(x.numero) < num(e.numero));
  const A = sumImp(prev), H = importesEst(e), keys = ['monto', 'amort', 'fondo', 'ret', 'cargos', 'neto', 'imp', 'retImp', 'total'];
  const act = {}; keys.forEach(k => act[k] = A[k] + H[k]);
  const base = e.tipo === 'ADICIONAL' ? T.adic : e.tipo === 'EXTRAORDINARIA' ? T.extra : T.inicial + T.mod;
  return { T, A, H, act, porEstimar: base - act.monto, pctPorEstimar: base ? (base - act.monto) / base : 0, antPorAmort: T.anticipo - act.amort, base };
}
const semanaDe = f => { try { return semanaISO(f).semana; } catch (e) { return ''; } };

VIEWS.estimaciones = (V, sub) => {
  let tab = sub || '', id = null;
  if (tab.startsWith('e:')) { id = tab.slice(2); tab = ''; }
  const T = [['', 'Estimaciones'], ['catalogo', 'Catálogo del contrato']].concat(can.money() ? [['costos', 'Costos de la obra']] : []).concat([['datos', 'Datos del contrato']]);
  V.innerHTML = `<div class="tabs">${T.map(([k, t]) => `<button class="${k === tab ? 'on' : ''}" onclick="location.hash='estimaciones${k ? '/' + k : ''}'">${t}</button>`).join('')}</div><div id="esV"></div>`;
  const W = $('#esV');
  if (id) return detalleEst(W, id);
  ({ '': listaEst, catalogo: vistaConceptos, costos: vistaCostos, datos: vistaDatosContrato })[tab in { '': 1, catalogo: 1, costos: 1, datos: 1 } ? tab : ''](W);
};

// ----- Lista de estimaciones -----
function listaEst(W) {
  const L = estimsObra(), T = totalesContrato(), vig = L.filter(estVig), acum = sumImp(vig), cob = sumImp(L.filter(e => e.estado === 'pagada'));
  const porCobrar = sumImp(L.filter(e => ['autorizada', 'facturada'].includes(e.estado)));
  const hay = conceptosObra().length, puede = perm('hacer_estimaciones');
  W.innerHTML = `<div class="grid g4" style="margin-bottom:12px">
      <div class="kpi hero"><div class="l">Monto contratado</div><div class="v">${fMonE(T.total)}</div><div class="s">${hay} conceptos</div></div>
      <div class="kpi"><div class="l">Estimado acumulado</div><div class="v">${fMonE(acum.monto)}</div><div class="s">${fPct(acum.monto, T.total)} del contrato</div></div>
      <div class="kpi ${porCobrar.total > 0 ? 'warn' : ''}"><div class="l">Por cobrar (autorizado / facturado)</div><div class="v">${fMonE(porCobrar.total)}</div></div>
      <div class="kpi"><div class="l">Cobrado</div><div class="v">${fMonE(cob.total)}</div><div class="s">Por estimar: ${fMonE(T.total - acum.monto)}</div></div></div>
    ${!hay ? `<div class="alert info">Primero carga el <b>catálogo de conceptos del contrato</b> (los conceptos con su precio de venta al cliente) en la pestaña <a href="#estimaciones/catalogo">Catálogo del contrato</a>.</div>` : ''}
    <div class="card"><h2>Estimaciones <span class="tag">${L.length}</span><span class="sp"></span>${puede ? `<button class="btn sm" id="esI">${ic('up', 16)} Cargar de Excel</button>` : ''}${puede && hay ? `<button class="btn p sm" id="esN">${ic('plus', 16)} Nueva estimación</button>` : ''}</h2>
    ${L.length && esPC() ? '<div id="esG"></div>' : L.length ? `<div class="tw"><table class="t"><tr><th>Nº</th><th>Tipo</th><th>Periodo</th><th>Fecha</th><th class="n">Monto</th><th class="n">Importe neto</th><th class="n">Total a cobrar</th><th>Estado</th></tr>
      ${L.slice().reverse().map(e => { const r = importesEst(e); return `<tr class="click" onclick="location.hash='estimaciones/e:${e.id}'"><td><b>${esc(e.nombre || e.numero)}</b></td><td class="xs">${esc(e.tipo)}</td><td class="xs">${fFecha(e.periodo_ini)} al ${fFecha(e.periodo_fin)}</td><td>${fFecha(e.fecha)}</td><td class="n">${fMonE(r.monto)}</td><td class="n">${fMonE(r.neto)}</td><td class="n"><b>${fMonE(r.total)}</b></td><td>${tag(EST_EST, e.estado)}</td></tr>`; }).join('')}</table></div>`
      : '<div class="empty sm">Todavía no hay estimaciones.</div>'}</div><div id="esImp"></div>`;
  if ($('#esN')) $('#esN').onclick = nuevaEst;
  if ($('#esI')) $('#esI').onclick = () => importarEstimacion($('#esImp'));
  if ($('#esG')) { const c = $('#esG').closest('.card'); if (c) { c.style.background = 'none'; c.style.boxShadow = 'none'; c.style.border = '0'; c.style.padding = '0'; const h = c.querySelector('h2'); if (h) h.remove(); } tablaEstimaciones($('#esG'), L, puede, hay); }
}
async function nuevaEst() {
  const L = estimsObra(), cfg = cfgEst(), ult = L.filter(estVig).slice(-1)[0];
  const n = (L.reduce((m, e) => Math.max(m, num(e.numero)), 0)) + 1;
  const ini = ult && ult.periodo_fin ? sumDias(ult.periodo_fin, 1) : (S.obra.fecha_inicio || hoyISO());
  const row = { obra_id: S.obra.id, numero: n, nombre: n + 'N', tipo: 'ORDINARIA', periodo_ini: ini, periodo_fin: hoyISO(), fecha: hoyISO(), semana: semanaDe(hoyISO()), descripcion: (ult && ult.descripcion) || cfg.obra_nombre,
    estado: 'borrador', anticipo_pct: num(cfg.anticipo_pct), fondo_pct: num(cfg.fondo_pct), retencion_pct: num(cfg.retencion_pct), cargos: 0, impuesto_pct: num(cfg.impuesto_pct), ret_imp_pct: num(cfg.ret_imp_pct), fotos: [], creado_por: S.me.id };
  const [e] = await accion(null, () => DB.insert('estimaciones', [row]));
  await log('estimaciones', e.id, 'crear', `Estimación ${e.nombre} creada por ${S.me.nombre}`);
  location.hash = 'estimaciones/e:' + e.id;
}

// ----- Detalle / captura de una estimación -----
function detalleEst(W, id) {
  const e = (S.d.estimaciones || []).find(x => x.id === id);
  if (!e) { W.innerHTML = '<div class="card empty">No encontré esa estimación.</div>'; return; }
  const puede = perm('hacer_estimaciones'), edit = puede && ['borrador', 'revision'].includes(e.estado), aut = perm('autorizar_estimaciones');
  const tc = tipoConc(e.tipo);
  let soloAvance = !edit, q = '';
  W.innerHTML = `<div class="row" style="margin-bottom:10px"><a class="btn sm" href="#estimaciones">← Estimaciones</a><span class="sp"></span>${tag(EST_EST, e.estado)}
      <button class="btn sm" id="edX">${ic('down', 16)} Excel</button><button class="btn sm" id="edP">${ic('report', 16)} Imprimir / PDF</button></div>
    <div class="card"><h2>Estimación ${esc(e.nombre)} · ${esc(e.tipo)}</h2>
      <div class="grid g4 st">
        <label class="f">Estimación Nº<input class="i" id="eN" value="${esc(e.nombre || '')}" ${edit ? '' : 'disabled'}></label>
        <label class="f">Tipo<select class="i" id="eT" ${edit ? '' : 'disabled'}>${EST_TIPOS.map(t => `<option ${t === e.tipo ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="f">Periodo del<input class="i" type="date" id="eI" value="${esc(e.periodo_ini || '')}" ${edit ? '' : 'disabled'}></label>
        <label class="f">Al<input class="i" type="date" id="eF" value="${esc(e.periodo_fin || '')}" ${edit ? '' : 'disabled'}></label>
        <label class="f">Fecha de estimación<input class="i" type="date" id="eD" value="${esc(e.fecha || '')}" ${edit ? '' : 'disabled'}></label>
        <label class="f">Semana calendario<input class="i num" id="eS" value="${esc(e.semana || '')}" ${edit ? '' : 'disabled'}></label>
        <label class="f" style="grid-column:span 2">Concepto / descripción<input class="i" id="eC" value="${esc(e.descripcion || '')}" ${edit ? '' : 'disabled'}></label>
        <label class="f">% amortización anticipo<input class="i num" id="eA" value="${num(e.anticipo_pct)}" ${edit ? '' : 'disabled'}></label>
        <label class="f">% fondo de garantía<input class="i num" id="eG" value="${num(e.fondo_pct)}" ${edit ? '' : 'disabled'}></label>
        <label class="f">% retención por cumplimientos<input class="i num" id="eR" value="${num(e.retencion_pct)}" ${edit ? '' : 'disabled'}></label>
        <label class="f">Cargos y penalizaciones (importe)<input class="i num" id="eP" value="${num(e.cargos)}" ${edit ? '' : 'disabled'}></label>
        <label class="f">% impuesto (ITBIS)<input class="i num" id="eM" value="${num(e.impuesto_pct)}" ${edit ? '' : 'disabled'}></label>
        <label class="f">% retención del impuesto<input class="i num" id="eRI" value="${num(e.ret_imp_pct)}" ${edit ? '' : 'disabled'}></label>
        ${['facturada', 'pagada'].includes(e.estado) ? `<label class="f">Factura<input class="i" value="${esc(e.factura || '')}" disabled></label>` : ''}
        ${e.estado === 'pagada' ? `<label class="f">Fecha de pago<input class="i" value="${fFecha(e.fecha_pago)}" disabled></label>` : ''}
      </div>
      ${edit ? `<div class="row" style="margin-top:10px"><span class="xs">El ITBIS de construcción en RD suele ir como 18% sobre el 10% del monto (1.8%). Ajusta los % si tu contrato dice otra cosa.</span><span class="sp"></span><button class="btn p sm" id="eOk">Guardar datos</button></div>` : ''}
    </div>
    <div class="card"><h2>Estado de cuenta</h2><div id="eEC"></div></div>
    <div class="card"><h2>Conceptos (${esc(tc)})<span class="sp"></span><input class="i" id="eQ" placeholder="Buscar concepto o clave…" style="max-width:260px"><label class="sm row" style="gap:6px;margin-left:10px"><input type="checkbox" id="eSA" ${soloAvance ? 'checked' : ''}> Solo con avance en esta</label></h2>
      ${edit ? '<div class="xs" style="margin-bottom:8px">Escribe la cantidad ejecutada en este periodo o abre 📐 para capturar el número generador (largo × ancho × alto × piezas por referencia). Se guarda solo.</div>' : ''}
      <div id="eTb"></div></div>
    <div class="card"><h2>Croquis y reporte fotográfico</h2><div id="eFo"></div></div>
    <div class="card"><h2>Acciones</h2><div class="row" id="eAc" style="gap:8px;flex-wrap:wrap"></div></div>`;

  const pintarEC = () => {
    if (!$('#eEC')) return;   // ya se cambió de pantalla
    const E = estadoCuenta(e); const fila = (t, k, neg) => `<tr><td>${neg ? '(−) ' : ''}${t}</td><td class="n">${fMonE(E.A[k])}</td><td class="n"><b>${fMonE(E.H[k])}</b></td><td class="n">${fMonE(E.act[k])}</td></tr>`;
    $('#eEC').innerHTML = `<div class="tw"><table class="t"><tr><th>Importes sin ITBIS</th><th class="n">Acumulado anterior</th><th class="n">Esta estimación</th><th class="n">Acumulado actual</th></tr>
      ${fila('Monto de estimación', 'monto')}${fila(`Amortización del anticipo (${num(e.anticipo_pct)}%)`, 'amort', 1)}${fila(`Fondo de garantía (${num(e.fondo_pct)}%)`, 'fondo', 1)}${fila(`Retención por cumplimientos (${num(e.retencion_pct)}%)`, 'ret', 1)}${fila('Cargos y penalizaciones', 'cargos', 1)}
      <tr class="cap"><td>IMPORTE DE ESTIMACIÓN</td><td class="n">${fMonE(E.A.neto)}</td><td class="n">${fMonE(E.H.neto)}</td><td class="n">${fMonE(E.act.neto)}</td></tr>
      <tr><td>(+) Impuesto ITBIS (${num(e.impuesto_pct)}% del monto)</td><td></td><td class="n">${fMonE(E.H.imp)}</td><td></td></tr>
      <tr><td>(−) Retención del impuesto (${num(e.ret_imp_pct)}%)</td><td></td><td class="n">${fMonE(E.H.retImp)}</td><td></td></tr>
      <tr class="cap"><td>IMPORTE TOTAL A COBRAR</td><td></td><td class="n" style="font-size:15px">${fMonE(E.H.total)}</td><td></td></tr></table></div>
      <div class="grid g4" style="margin-top:10px"><div class="kpi"><div class="l">Contrato (${esc(e.tipo.toLowerCase())})</div><div class="v">${fMonE(E.base)}</div></div><div class="kpi"><div class="l">Monto por estimar</div><div class="v">${fMonE(E.porEstimar)}</div><div class="s">${pct1(E.pctPorEstimar)} del contrato</div></div><div class="kpi"><div class="l">Anticipo por amortizar</div><div class="v">${fMonE(E.antPorAmort)}</div></div><div class="kpi"><div class="l">Fondo de garantía retenido</div><div class="v">${fMonE(E.act.fondo)}</div></div></div>`;
  };
  const pintarTabla = () => {
    if (!$('#eTb')) return;
    const F = avanceEst(e).filter(f => (f.c.tipo || 'ORDINARIO') === tc).filter(f => !soloAvance || f.h > 0 || f.exc).filter(f => !q || (f.c.clave + ' ' + f.c.descripcion).toUpperCase().includes(q));
    if (!F.length) { $('#eTb').innerHTML = `<div class="empty sm">${soloAvance ? 'Todavía no hay cantidades en esta estimación. Quita la palomita "Solo con avance" para capturar.' : 'No hay conceptos ' + esc(tc) + ' en el catálogo del contrato.'}</div>`; return; }
    let gp = null, gs = null, h = '';
    F.forEach(f => {
      if ((f.c.partida || '') !== gp) { gp = f.c.partida || ''; gs = null; if (gp) h += `<tr class="cap"><td colspan="11">${esc(gp)}</td></tr>`; }
      if ((f.c.subpartida || '') !== gs) { gs = f.c.subpartida || ''; if (gs) h += `<tr class="cap"><td colspan="11" style="font-weight:700;padding-left:22px">${esc(gs)}</td></tr>`; }
      h += `<tr data-c="${f.c.id}" class="${f.exc ? 'xbad' : ''}"><td class="mono xs">${esc(f.c.clave)}</td><td class="d" title="${esc(f.c.descripcion)}">${esc(String(f.c.descripcion).slice(0, 140))}</td><td>${esc(f.c.unidad)}</td>
        <td class="n">${fCant(f.q)}</td><td class="n">${fMonE(f.pu)}</td><td class="n">${fCant(f.a)}</td>
        <td class="n" style="white-space:nowrap">${edit ? `<input class="i num eq" data-c="${f.c.id}" value="${f.h || ''}" style="width:90px;display:inline-block" inputmode="decimal"> <button class="btn sm eg" data-c="${f.c.id}" title="Número generador" type="button">📐</button>` : `<b>${fCant(f.h)}</b>${f.item && (f.item.generador || []).length ? ` <button class="btn sm eg" data-c="${f.c.id}" type="button">📐</button>` : ''}`}</td>
        <td class="n">${fCant(f.t)}</td><td class="n" style="${f.pe < -EPS ? 'color:var(--bad)' : ''}">${fCant(f.pe)}</td><td class="n">${pct1(f.av)}</td><td class="n">${fMonE(f.ih)}</td></tr>`;
    });
    const tot = F.reduce((a, f) => a + f.ih, 0);
    $('#eTb').innerHTML = `<div class="tw" style="max-height:620px"><table class="t"><tr><th>Clave</th><th>Concepto</th><th>U.M.</th><th class="n">Cant. proyecto</th><th class="n">P.U.</th><th class="n">Acum. anterior</th><th class="n">Esta estimación</th><th class="n">Acum. actual</th><th class="n">Por estimar</th><th class="n">% avance</th><th class="n">Importe esta</th></tr>${h}
      <tr class="cap"><td colspan="10">TOTAL DE LO MOSTRADO</td><td class="n">${fMonE(tot)}</td></tr></table></div>`;
    $$('.eq', W).forEach(inp => inp.onchange = () => guardarCantEst(e, inp.dataset.c, num(inp.value), null).then(() => { pintarEC(); pintarFila(inp.dataset.c); }));
    $$('.eg', W).forEach(b => b.onclick = () => generadorModal(e, b.dataset.c, edit, () => { pintarEC(); pintarTabla(); }));
  };
  const pintarFila = cid => { // actualiza solo esa fila (para no perder el lugar al capturar)
    const f = avanceEst(e).find(x => x.c.id === cid); const tr = $(`tr[data-c="${cid}"]`, W); if (!f || !tr) return;
    const td = tr.children; td[7].textContent = fCant(f.t); td[8].textContent = fCant(f.pe); td[8].style.color = f.pe < -EPS ? 'var(--bad)' : ''; td[9].textContent = pct1(f.av); td[10].textContent = fMonE(f.ih); tr.classList.toggle('xbad', f.exc);
    if (f.exc) toast('Ojo: con esta cantidad el acumulado se pasa de la cantidad del proyecto', 3500);
  };
  pintarEC(); pintarTabla();
  $('#eQ').oninput = ev => { q = ev.target.value.trim().toUpperCase(); pintarTabla(); };
  $('#eSA').onchange = ev => { soloAvance = ev.target.checked; pintarTabla(); };
  if ($('#eOk')) $('#eOk').onclick = async ev => {
    const patch = { nombre: $('#eN').value.trim() || String(e.numero), tipo: $('#eT').value, periodo_ini: $('#eI').value || null, periodo_fin: $('#eF').value || null, fecha: $('#eD').value || null, semana: num($('#eS').value) || semanaDe($('#eD').value || hoyISO()), descripcion: $('#eC').value.trim(),
      anticipo_pct: num($('#eA').value), fondo_pct: num($('#eG').value), retencion_pct: num($('#eR').value), cargos: num($('#eP').value), impuesto_pct: num($('#eM').value), ret_imp_pct: num($('#eRI').value) };
    await accion(ev.target, () => DB.update('estimaciones', e.id, patch)); toast('Datos guardados'); ir('estimaciones/e:' + e.id);
  };
  fotosEst($('#eFo'), e, edit || (puede && e.estado !== 'cancelada'));
  // Acciones según estado
  const A = $('#eAc'), btn = (t, cls, fn) => { const b = document.createElement('button'); b.className = 'btn ' + cls; b.textContent = t; b.onclick = () => fn(b); A.appendChild(b); };
  const cambiar = async (b, patch, txt) => { await accion(b, () => DB.update('estimaciones', e.id, patch)); await log('estimaciones', e.id, patch.estado || 'editar', `Estimación ${e.nombre}: ${txt} (${S.me.nombre})`); toast(txt); ir('estimaciones/e:' + e.id); };
  if (e.estado === 'borrador' && puede) btn('Enviar a revisión del cliente', 'p', b => cambiar(b, { estado: 'revision' }, 'Enviada a revisión'));
  if (e.estado === 'revision' && aut) btn('Marcar AUTORIZADA', 'p', b => cambiar(b, { estado: 'autorizada', autorizada_por: S.me.id, autorizada_en: new Date().toISOString() }, 'Estimación autorizada'));
  if (e.estado === 'revision' && puede) btn('Regresar a borrador', '', b => cambiar(b, { estado: 'borrador' }, 'Regresada a borrador'));
  if (e.estado === 'autorizada' && (puede || aut)) btn('Marcar FACTURADA', 'p', async b => { const f = await confirmar('Factura', 'Escribe el número de factura (NCF) de esta estimación.', { ok: 'Guardar', pedir: 'No. de factura' }); if (f === null) return; cambiar(b, { estado: 'facturada', factura: String(f || '').trim() }, 'Marcada como facturada'); });
  if (e.estado === 'facturada' && (puede || aut)) btn('Marcar PAGADA', 'p', async b => { const f = await confirmar('Pago recibido', 'Fecha en que se cobró (dd/mm/aaaa). Si la dejas vacía se pone hoy.', { ok: 'Guardar', pedir: 'Fecha de pago' }); if (f === null) return; const m = String(f || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); cambiar(b, { estado: 'pagada', fecha_pago: m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : hoyISO() }, 'Marcada como pagada'); });
  if (!['cancelada', 'pagada', 'borrador'].includes(e.estado) && aut) btn('Cancelar estimación', 'bad', async b => { if (await confirmar('Cancelar estimación', 'La estimación queda como cancelada y sus cantidades ya no cuentan en el acumulado.', { ok: 'Cancelar estimación', peligro: true }) === null) return; cambiar(b, { estado: 'cancelada' }, 'Estimación cancelada'); });
  if (e.estado === 'borrador' && puede) btn('Eliminar borrador', 'bad', async b => { if (await confirmar('Eliminar estimación', `Se borra la estimación ${e.nombre} con sus cantidades y generadores.`, { ok: 'Eliminar', peligro: true }) === null) return;
    await accion(b, async () => { await DB.remove('est_items', 'estimacion_id', e.id); await DB.remove('estimaciones', 'id', e.id); }); toast('Estimación eliminada'); location.hash = 'estimaciones'; });
  if (!A.children.length) A.innerHTML = '<span class="xs">No hay acciones disponibles para tu usuario en este estado.</span>';
  $('#edX').onclick = () => exportarEst(e);
  $('#edP').onclick = () => imprimirEst(e);
}
// Guarda la cantidad de un concepto en la estimación (sin recargar toda la página)
async function guardarCantEst(e, cid, cant, generador) {
  const it = estItems(e.id).find(i => i.concepto_id === cid);
  try {
    if (it) {
      if (!(cant > 0) && !(generador && generador.length)) { await DB.remove('est_items', 'id', it.id); S.d.est_items = S.d.est_items.filter(x => x.id !== it.id); }
      else { const patch = { cantidad: r4(cant) }; if (generador) patch.generador = generador; const r = await DB.update('est_items', it.id, patch); Object.assign(it, r); }
    } else if (cant > 0 || (generador && generador.length)) {
      const [r] = await DB.insert('est_items', [{ estimacion_id: e.id, obra_id: S.obra.id, concepto_id: cid, cantidad: r4(cant), generador: generador || [] }]); (S.d.est_items || (S.d.est_items = [])).push(r);
    }
  } catch (er) { toast('No se pudo guardar: ' + er.message, 5000); throw er; }
}
// Número generador: renglones por referencia (eje / nivel / habitación)
function generadorModal(e, cid, edit, alGuardar) {
  const c = (S.d.conceptos || []).find(x => x.id === cid); const it = estItems(e.id).find(i => i.concepto_id === cid);
  const G = ((it && it.generador) || []).map(x => ({ ...x }));
  if (!G.length) G.push({ ref: '', letra: '', largo: '', ancho: '', alto: '', pzas: it && num(it.cantidad) ? num(it.cantidad) : '', obs: '' });
  const totRow = g => { const v = ['largo', 'ancho', 'alto', 'pzas'].map(k => String(g[k] ?? '').trim()).filter(x => x !== '').map(num); return v.length ? r4(v.reduce((a, b) => a * b, 1)) : 0; };
  modal(`<h3 class="mh">📐 Número generador</h3><div class="sm"><b>${esc(c.clave)}</b> · ${esc(String(c.descripcion).slice(0, 160))} · <b>${esc(c.unidad)}</b></div>
    <div class="xs" style="margin:6px 0 10px">Total del renglón = largo × ancho × alto × piezas (solo las que llenes). La suma es la cantidad de esta estimación.</div>
    <div class="tw"><table class="t" id="gT"></table></div>
    ${edit ? `<button class="btn sm" id="gA" type="button" style="margin-top:8px">${ic('plus', 16)} Agregar renglón</button>` : ''}
    <div class="row" style="margin-top:14px"><b id="gS"></b><span class="sp"></span><button class="btn" id="gX">${edit ? 'Cancelar' : 'Cerrar'}</button>${edit ? '<button class="btn p" id="gOk">Guardar generador</button>' : ''}</div>`, (box, close) => {
    const pintar = () => {
      $('#gT', box).innerHTML = `<tr><th>Referencia / ubicación</th><th>Letra</th><th class="n">Largo</th><th class="n">Ancho</th><th class="n">Alto</th><th class="n">Piezas</th><th>Observaciones</th><th class="n">Total</th>${edit ? '<th></th>' : ''}</tr>` +
        G.map((g, k) => `<tr>${['ref', 'letra', 'largo', 'ancho', 'alto', 'pzas', 'obs'].map(f => `<td>${edit ? `<input class="i ${['largo', 'ancho', 'alto', 'pzas'].includes(f) ? 'num' : ''}" data-k="${k}" data-f="${f}" value="${esc(g[f] ?? '')}" style="min-width:${f === 'ref' || f === 'obs' ? 140 : 70}px">` : esc(g[f] ?? '')}</td>`).join('')}<td class="n"><b>${fCant(totRow(g))}</b></td>${edit ? `<td><button class="btn sm bad" data-x="${k}" type="button">✕</button></td>` : ''}</tr>`).join('');
      $('#gS', box).textContent = 'Cantidad: ' + fCant(G.reduce((a, g) => a + totRow(g), 0)) + ' ' + (c.unidad || '');
      $$('input', $('#gT', box)).forEach(i => i.oninput = () => { G[+i.dataset.k][i.dataset.f] = i.value; const tr = i.closest('tr'); tr.lastElementChild.previousElementSibling && (tr.children[7].innerHTML = `<b>${fCant(totRow(G[+i.dataset.k]))}</b>`); $('#gS', box).textContent = 'Cantidad: ' + fCant(G.reduce((a, g) => a + totRow(g), 0)) + ' ' + (c.unidad || ''); });
      $$('[data-x]', box).forEach(b => b.onclick = () => { G.splice(+b.dataset.x, 1); pintar(); });
    };
    pintar();
    $('#gX', box).onclick = close;
    if ($('#gA', box)) $('#gA', box).onclick = () => { G.push({ ref: '', letra: '', largo: '', ancho: '', alto: '', pzas: '', obs: '' }); pintar(); };
    if ($('#gOk', box)) $('#gOk', box).onclick = async ev => {
      const limpio = G.filter(g => ['ref', 'letra', 'largo', 'ancho', 'alto', 'pzas', 'obs'].some(f => String(g[f] ?? '').trim() !== '')).map(g => ({ ...g, total: totRow(g) }));
      ev.target.disabled = true; try { await guardarCantEst(e, cid, limpio.reduce((a, g) => a + g.total, 0), limpio); close(); alGuardar && alGuardar(); } catch (er) { ev.target.disabled = false; }
    };
  });
}
// Croquis y fotos (antes / después) guardados en Storage
function fotosEst(el, e, edit) {
  const F = e.fotos || [], T = [['croquis', 'Croquis de ubicación'], ['antes', 'Reporte fotográfico · ANTES'], ['despues', 'Reporte fotográfico · DESPUÉS']];
  el.innerHTML = T.map(([k, t]) => `<div class="sec-t">${t}</div><div class="ev-th" data-t="${k}">${F.map((f, i) => f.tipo === k ? `<div class="ev-i" data-i="${i}"><div class="ev-ld">…</div>${edit ? `<button type="button" data-x="${i}">✕</button>` : ''}</div>` : '').join('')}
      ${edit ? `<label class="ev-b" style="width:96px;height:96px">${ic('camera', 20)}<span class="xs">Agregar</span><input type="file" accept="image/*" multiple hidden data-up="${k}"></label>` : ''}</div>`).join('') + '<div class="xs" style="margin-top:6px">Las fotos salen en la impresión / PDF de la estimación.</div>';
  F.forEach(async (f, i) => { try { const url = await DB.urlArchivo(f.ruta); const b = $(`[data-i="${i}"]`, el); if (!b) return; const ld = $('.ev-ld', b); if (ld) ld.outerHTML = `<img src="${url}" alt="${esc(f.tipo)}">`; b.onclick = ev => { if (ev.target.dataset.x !== undefined) return; modal(`<img src="${url}" style="width:100%;border-radius:12px" alt="">`); }; } catch (er) { } });
  $$('[data-up]', el).forEach(inp => inp.onchange = async ev => {
    const nuevos = [];
    for (const file of ev.target.files) { try { const b = await comprimirImagen(file, 1600, 0.75); const ruta = await DB.subirArchivo(b, `${S.obra.id}/estimaciones/${e.id}/${inp.dataset.up}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.jpg`); nuevos.push({ tipo: inp.dataset.up, ruta, nombre: file.name }); } catch (er) { toast('No se pudo subir una foto: ' + er.message, 4000); } }
    if (!nuevos.length) return; await accion(null, () => DB.update('estimaciones', e.id, { fotos: [...(e.fotos || []), ...nuevos] })); toast(nuevos.length + ' foto(s) agregadas'); ir('estimaciones/e:' + e.id);
  });
  $$('[data-x]', el).forEach(b => b.onclick = async ev => { ev.stopPropagation(); if (await confirmar('Quitar foto', '¿Quitar esta foto de la estimación?', { ok: 'Quitar', peligro: true }) === null) return; const L = (e.fotos || []).filter((x, i) => i !== +b.dataset.x); await accion(null, () => DB.update('estimaciones', e.id, { fotos: L })); ir('estimaciones/e:' + e.id); });
}

// ----- Excel de la estimación (mismo orden que el formato de Palace) -----
function hojasEst(e) {
  const cfg = cfgEst(), E = estadoCuenta(e), T = E.T, tc = tipoConc(e.tipo), mon = cfg.moneda;
  const enc = (titulo) => [[cfg.razon_social || ''], [cfg.proyecto || ''], [titulo], ['OBRA:', cfg.obra_nombre], ['CONTRATISTA:', cfg.contratista, '', '', 'CONTRATO:', cfg.oc],
    ['ESTIMACIÓN:', e.nombre, 'TIPO:', e.tipo, 'PERIODO:', fFecha(e.periodo_ini), 'A', fFecha(e.periodo_fin), 'FECHA:', fFecha(e.fecha), 'SEMANA:', e.semana || ''], []];
  // 1. Carátula
  const car = [[cfg.razon_social || ''], [cfg.proyecto || ''], ['C A R Á T U L A   D E   E S T I M A C I Ó N'], [], ['OBRA:', cfg.obra_nombre], ['CONTRATISTA:', cfg.contratista], [],
    ['ORDEN DE COMPRA / CONTRATO Nº', cfg.oc, '', 'ANTICIPO', '%', 'IMPORTE'],
    ['IMPORTE INICIAL:', r4(T.inicial), '', 'DEL INICIAL:', num(cfg.anticipo_pct) / 100, r4(T.antI)],
    ['(+) IMPORTE MODIFICACIÓN:', r4(T.mod), '', 'DE LA MODIFICACIÓN:', num(cfg.anticipo_mod_pct) / 100, r4(T.antM)],
    ['(+) IMPORTE ADICIONAL:', r4(T.adic), '', 'DEL ADICIONAL:', num(cfg.anticipo_adic_pct) / 100, r4(T.antA)],
    ['(+) IMPORTE EXTRAORDINARIO:', r4(T.extra)],
    ['TOTAL CONTRATADO:', r4(T.total), '', 'TOTAL DEL ANTICIPO:', '', r4(T.anticipo)], ['Importes sin ITBIS'], [],
    ['ESTIMACIÓN Nº', e.nombre, 'TIPO', e.tipo, 'PERIODO DE EJECUCIÓN', fFecha(e.periodo_ini) + ' A ' + fFecha(e.periodo_fin), 'FECHA DE ESTIMACIÓN', fFecha(e.fecha), 'SEMANA', e.semana || ''],
    ['CONCEPTO:', e.descripcion || ''], [], ['E S T A D O   D E   C U E N T A'],
    ['IMPORTES ACUMULADOS (SIN ITBIS)', 'ACUMULADO ANTERIOR', 'ESTA ESTIMACIÓN', 'ACUMULADO ACTUAL', 'IMPORTES POR EJERCER (SIN ITBIS)', '', '%'],
    ['MONTO DE ESTIMACIÓN:', r4(E.A.monto), r4(E.H.monto), r4(E.act.monto), 'MONTO POR ESTIMAR:', r4(E.porEstimar), E.pctPorEstimar],
    ['(−) AMORTIZACIÓN DEL ANTICIPO:', r4(E.A.amort), r4(E.H.amort), r4(E.act.amort), 'ANTICIPO POR AMORTIZAR:', r4(E.antPorAmort)],
    [`(−) FONDO DE GARANTÍA (${num(e.fondo_pct)}%):`, r4(E.A.fondo), r4(E.H.fondo), r4(E.act.fondo), 'FONDO DE GARANTÍA:', r4(E.act.fondo)],
    ['(−) RETENCIÓN POR CUMPLIMIENTOS:', r4(E.A.ret), r4(E.H.ret), r4(E.act.ret)],
    ['(−) CARGOS Y PENALIZACIONES:', r4(E.A.cargos), r4(E.H.cargos), r4(E.act.cargos)],
    ['IMPORTE DE ESTIMACIÓN:', r4(E.A.neto), r4(E.H.neto), r4(E.act.neto), 'SALDO DE PRESUPUESTO (LÍQUIDO):', r4(E.porEstimar - E.antPorAmort)], [],
    ['IMPORTE DE ESTA ESTIMACIÓN:', r4(E.H.neto), mon], [`IMPUESTO (${num(e.impuesto_pct)}%):`, r4(E.H.imp), mon], [`RETENCIÓN DEL IMPUESTO (${num(e.ret_imp_pct)}%):`, r4(E.H.retImp), mon], ['*IMPORTE TOTAL:', r4(E.H.total), mon], ['*SUJETO A TEMA DE CUMPLIMIENTO'], [], [],
    [cfg.firmas.contratista || '', '', cfg.firmas.gerente_obra || '', '', cfg.firmas.direccion || ''],
    [cfg.contratista + (cfg.firmas.contratista_cargo ? ' · ' + cfg.firmas.contratista_cargo : ''), '', 'GERENTE DE OBRA ' + (cfg.razon_social || ''), '', 'DIRECCIÓN DE OBRA ' + (cfg.razon_social || '')], [], [],
    [cfg.firmas.control || '', '', cfg.firmas.contraloria || '', '', cfg.firmas.gerencia || ''],
    ['CONTROL DE OBRA', '', 'CONTRALORÍA DE OBRA', '', 'GERENCIA GENERAL']];
  // 2. Resumen de estimación
  const F = avanceEst(e).filter(f => (f.c.tipo || 'ORDINARIO') === tc);
  const res = enc('R E S U M E N   D E   E S T I M A C I Ó N').concat([['', '', '', 'PROYECTO', '', '', 'ACUMULADO ESTIM. ANT.', '', 'ESTA ESTIMACIÓN', '', 'ACUMULADO ACTUAL', '', 'POR ESTIMAR', '', '% AVANCE'],
    ['CLAVE', 'CONCEPTO', 'U.M.', 'CANT.', 'P.U.', 'IMPORTE', 'CANT.', 'IMPORTE', 'CANT.', 'IMPORTE', 'CANT.', 'IMPORTE', 'CANT.', 'IMPORTE', '%']]);
  const hdrRes = res.length - 2;
  const grupos = {}; F.forEach(f => { const k = (f.c.partida || '') + '¦' + (f.c.subpartida || ''); (grupos[k] || (grupos[k] = [])).push(f); });
  let gp = null; const sub = L => ['imp', 'ia', 'ih', 'it', 'ipe'].map(k => r4(L.reduce((a, f) => a + f[k], 0)));
  Object.entries(grupos).forEach(([k, L]) => { const [p, s] = k.split('¦');
    if (p !== gp) { gp = p; const LP = F.filter(f => (f.c.partida || '') === p); const t = sub(LP); if (p) res.push([p, '', '', '', '', t[0], '', t[1], '', t[2], '', t[3], '', t[4], t[0] ? t[3] / t[0] : 0]); }
    if (s) { const t = sub(L); res.push(['', s, '', '', '', t[0], '', t[1], '', t[2], '', t[3], '', t[4], t[0] ? t[3] / t[0] : 0]); }
    L.forEach(f => res.push([f.c.clave, f.c.descripcion, f.c.unidad, f.q, f.pu, r4(f.imp), r4(f.a), r4(f.ia), r4(f.h), r4(f.ih), r4(f.t), r4(f.it), r4(f.pe), r4(f.ipe), f.av]));
  });
  const ts = sub(F);
  res.push([], ['', 'SUB-TOTALES:', '', '', '', ts[0], '', ts[1], '', ts[2], '', ts[3], '', ts[4], ts[0] ? ts[3] / ts[0] : 0],
    ['', `(−) AMORTIZACIÓN DEL ANTICIPO (${num(e.anticipo_pct)}%):`, '', '', '', '', '', r4(E.A.amort), '', r4(E.H.amort), '', r4(E.act.amort)],
    ['', `(−) FONDO DE GARANTÍA (${num(e.fondo_pct)}%):`, '', '', '', '', '', r4(E.A.fondo), '', r4(E.H.fondo), '', r4(E.act.fondo)],
    ['', `(−) RETENCIONES POR CUMPLIMIENTOS (${num(e.retencion_pct)}%):`, '', '', '', '', '', r4(E.A.ret), '', r4(E.H.ret), '', r4(E.act.ret)],
    ['', '(−) CARGOS Y PENALIZACIONES:', '', '', '', '', '', r4(E.A.cargos), '', r4(E.H.cargos), '', r4(E.act.cargos)],
    ['', 'TOTAL:', '', '', '', '', '', r4(E.A.neto), '', r4(E.H.neto), '', r4(E.act.neto)]);
  // 3. Números generadores
  const gen = enc('R E S U M E N   D E   G E N E R A D O R E S');
  F.filter(f => f.h > 0).forEach(f => {
    gen.push(['PARTIDA:', [f.c.partida, f.c.subpartida].filter(Boolean).join(' › '), 'CLAVE:', f.c.clave, 'U.M.:', f.c.unidad], ['CONCEPTO:', f.c.descripcion], ['REFERENCIA', 'LETRA', 'LARGO', 'ANCHO', 'ALTO', 'PZA', 'TOTAL', 'OBSERVACIONES O CÁLCULOS']);
    const G = (f.item && f.item.generador) || [];
    if (G.length) G.forEach(g => gen.push([g.ref || '', g.letra || '', g.largo === '' ? '' : num(g.largo), g.ancho === '' ? '' : num(g.ancho), g.alto === '' ? '' : num(g.alto), g.pzas === '' ? '' : num(g.pzas), num(g.total), g.obs || '']));
    else gen.push(['(sin desglose)', '', '', '', '', '', r4(f.h), '']);
    gen.push(['', '', '', '', '', 'CANTIDAD (REAL EJECUTADO):', r4(f.h), f.c.unidad], []);
  });
  // 4. Resumen de cierre por partida
  const cie = [[cfg.razon_social || ''], ['R E S U M E N   D E   C I E R R E'], ['OBRA:', cfg.obra_nombre], ['CONTRATISTA:', cfg.contratista], ['ESTIMACIÓN:', e.nombre, 'TIPO:', e.tipo, 'FECHA:', fFecha(e.fecha)], [], ['Partida', 'Importe de presupuesto', '% total de avance', 'Importe ejecutado']];
  const porP = {}; F.forEach(f => { const k = f.c.partida || 'SIN PARTIDA'; const x = porP[k] || (porP[k] = { p: 0, t: 0 }); x.p += f.imp; x.t += f.it; });
  Object.entries(porP).forEach(([k, x]) => cie.push([k, r4(x.p), x.p ? x.t / x.p : 0, r4(x.t)]));
  cie.push(['TOTAL', r4(ts[0]), ts[0] ? ts[3] / ts[0] : 0, r4(ts[3])]);
  return [
    { name: 'CARATULA', rows: car, header: false, widths: [34, 18, 16, 24, 16, 18, 16, 14, 10, 10], money: [1, 2, 3, 5], pct: [4, 6], headRows: [2, 7, 15, 19, 20], merges: ['A1:J1', 'A2:J2', 'A3:J3', 'A20:J20'] },
    { name: 'RESUMEN', rows: res, header: false, widths: [16, 60, 7, 10, 12, 14, 10, 14, 10, 14, 10, 14, 10, 14, 9], money: [4, 5, 7, 9, 11, 13], pct: [14], wrap: [1], headRows: [2, hdrRes, hdrRes + 1], freeze: hdrRes + 2, merges: ['A1:O1', 'A2:O2', 'A3:O3'] },
    { name: 'GENERADORES', rows: gen, header: false, widths: [26, 50, 12, 12, 12, 22, 14, 36], wrap: [1, 7], headRows: [2] },
    { name: 'RESUMEN CIERRE', rows: cie, header: false, widths: [50, 20, 16, 20], money: [1, 3], pct: [2], headRows: [1, 6] },
  ];
}
function exportarEst(e) { exportar(`ESTIM ${cfgEst().oc || S.obra.clave} N${e.nombre} ${(e.fecha || '').replace(/-/g, '')}`, hojasEst(e)); }
// ----- Impresión / PDF (carátula, resumen, generadores, croquis y fotos) -----
async function imprimirEst(e) {
  toast('Preparando la impresión…');
  const cfg = cfgEst(), E = estadoCuenta(e), T = E.T, tc = tipoConc(e.tipo), F = avanceEst(e).filter(f => (f.c.tipo || 'ORDINARIO') === tc);
  const m = fMonE, br = '<div style="page-break-after:always"></div>';
  const cab = t => `<div style="text-align:center;font-weight:700">${esc(cfg.razon_social)}<br>${esc(cfg.proyecto)}</div><div style="text-align:center;font-size:15px;font-weight:800;letter-spacing:3px;margin:6px 0">${t}</div>
    <table style="margin-bottom:8px"><tr><td><b>OBRA:</b> ${esc(cfg.obra_nombre)}</td><td><b>CONTRATISTA:</b> ${esc(cfg.contratista)}</td><td><b>CONTRATO:</b> ${esc(cfg.oc)}</td></tr>
    <tr><td><b>ESTIMACIÓN:</b> ${esc(e.nombre)} · ${esc(e.tipo)}</td><td><b>PERIODO:</b> ${fFecha(e.periodo_ini)} a ${fFecha(e.periodo_fin)}</td><td><b>FECHA:</b> ${fFecha(e.fecha)} · <b>SEMANA:</b> ${esc(e.semana || '')}</td></tr></table>`;
  const firma = (n, t) => `<td style="border:0;text-align:center;vertical-align:bottom;padding-top:46px"><div style="border-top:1px solid #000;margin:0 14px">${esc(n || '')}<br><small>${esc(t)}</small></div></td>`;
  let h = cab('C A R Á T U L A &nbsp; D E &nbsp; E S T I M A C I Ó N') + `
    <table><tr><th>ORDEN DE COMPRA / CONTRATO Nº</th><td>${esc(cfg.oc)}</td><th>ANTICIPO</th><th>%</th><th>IMPORTE</th></tr>
    <tr><td>IMPORTE INICIAL</td><td style="text-align:right">${m(T.inicial)}</td><td>DEL INICIAL</td><td>${num(cfg.anticipo_pct)}%</td><td style="text-align:right">${m(T.antI)}</td></tr>
    <tr><td>(+) IMPORTE MODIFICACIÓN</td><td style="text-align:right">${m(T.mod)}</td><td>DE LA MODIFICACIÓN</td><td>${num(cfg.anticipo_mod_pct)}%</td><td style="text-align:right">${m(T.antM)}</td></tr>
    <tr><td>(+) IMPORTE ADICIONAL</td><td style="text-align:right">${m(T.adic)}</td><td>DEL ADICIONAL</td><td>${num(cfg.anticipo_adic_pct)}%</td><td style="text-align:right">${m(T.antA)}</td></tr>
    <tr><td>(+) IMPORTE EXTRAORDINARIO</td><td style="text-align:right">${m(T.extra)}</td><td colspan="3"></td></tr>
    <tr><th>TOTAL CONTRATADO</th><th style="text-align:right">${m(T.total)}</th><th colspan="2">TOTAL DEL ANTICIPO</th><th style="text-align:right">${m(T.anticipo)}</th></tr></table>
    <div style="margin:8px 0"><b>CONCEPTO:</b> ${esc(e.descripcion || '')}</div>
    <div style="text-align:center;font-weight:800;letter-spacing:3px;margin:8px 0">E S T A D O &nbsp; D E &nbsp; C U E N T A</div>
    <table><tr><th>IMPORTES ACUMULADOS (SIN ITBIS)</th><th>ACUMULADO ANTERIOR</th><th>ESTA ESTIMACIÓN</th><th>ACUMULADO ACTUAL</th><th colspan="2">IMPORTES POR EJERCER</th></tr>
    ${[['MONTO DE ESTIMACIÓN', 'monto', 'MONTO POR ESTIMAR', E.porEstimar], ['(−) AMORTIZACIÓN DEL ANTICIPO', 'amort', 'ANTICIPO POR AMORTIZAR', E.antPorAmort], [`(−) FONDO DE GARANTÍA (${num(e.fondo_pct)}%)`, 'fondo', 'FONDO DE GARANTÍA', E.act.fondo], ['(−) RETENCIÓN POR CUMPLIMIENTOS', 'ret', '', null], ['(−) CARGOS Y PENALIZACIONES', 'cargos', '', null], ['IMPORTE DE ESTIMACIÓN', 'neto', 'SALDO DE PRESUPUESTO (LÍQUIDO)', E.porEstimar - E.antPorAmort]]
      .map(([t, k, t2, v2]) => `<tr><td>${t}</td><td style="text-align:right">${m(E.A[k])}</td><td style="text-align:right"><b>${m(E.H[k])}</b></td><td style="text-align:right">${m(E.act[k])}</td><td>${t2}</td><td style="text-align:right">${v2 == null ? '' : m(v2)}</td></tr>`).join('')}</table>
    <table style="margin-top:8px;width:50%;margin-left:auto"><tr><td>IMPORTE DE ESTA ESTIMACIÓN</td><td style="text-align:right">${m(E.H.neto)}</td></tr><tr><td>IMPUESTO (${num(e.impuesto_pct)}%)</td><td style="text-align:right">${m(E.H.imp)}</td></tr><tr><td>RETENCIÓN DEL IMPUESTO (${num(e.ret_imp_pct)}%)</td><td style="text-align:right">${m(E.H.retImp)}</td></tr><tr><th>*IMPORTE TOTAL</th><th style="text-align:right">${m(E.H.total)} ${esc(cfg.moneda)}</th></tr></table>
    <div style="font-size:9px">*SUJETO A TEMA DE CUMPLIMIENTO</div>
    <table style="border:0;table-layout:fixed;margin-top:10px"><tr>${firma(cfg.firmas.contratista, cfg.contratista + ' · ' + cfg.firmas.contratista_cargo)}${firma(cfg.firmas.gerente_obra, 'GERENTE DE OBRA')}${firma(cfg.firmas.direccion, 'DIRECCIÓN DE OBRA')}</tr><tr>${firma(cfg.firmas.control, 'CONTROL DE OBRA')}${firma(cfg.firmas.contraloria, 'CONTRALORÍA DE OBRA')}${firma(cfg.firmas.gerencia, 'GERENCIA GENERAL')}</tr></table>` + br;
  // Resumen
  h += cab('R E S U M E N &nbsp; D E &nbsp; E S T I M A C I Ó N') + `<table style="font-size:9px"><tr><th rowspan="2">CLAVE</th><th rowspan="2">CONCEPTO</th><th rowspan="2">U.M.</th><th colspan="3">PROYECTO</th><th colspan="2">ACUM. ANTERIOR</th><th colspan="2">ESTA ESTIMACIÓN</th><th colspan="2">ACUM. ACTUAL</th><th colspan="2">POR ESTIMAR</th><th rowspan="2">% AV.</th></tr>
    <tr><th>CANT.</th><th>P.U.</th><th>IMPORTE</th><th>CANT.</th><th>IMPORTE</th><th>CANT.</th><th>IMPORTE</th><th>CANT.</th><th>IMPORTE</th><th>CANT.</th><th>IMPORTE</th></tr>`;
  let gp = null, gs = null; const R = x => `<td style="text-align:right">${x}</td>`;
  F.filter(f => f.t > 0 || f.h > 0).forEach(f => {
    if ((f.c.partida || '') !== gp) { gp = f.c.partida || ''; gs = null; if (gp) h += `<tr><td colspan="15" style="background:#eee;font-weight:700">${esc(gp)}</td></tr>`; }
    if ((f.c.subpartida || '') !== gs) { gs = f.c.subpartida || ''; if (gs) h += `<tr><td colspan="15" style="font-weight:700;padding-left:14px">${esc(gs)}</td></tr>`; }
    h += `<tr><td>${esc(f.c.clave)}</td><td>${esc(String(f.c.descripcion).slice(0, 110))}</td><td>${esc(f.c.unidad)}</td>${R(fCant(f.q))}${R(m(f.pu))}${R(m(f.imp))}${R(fCant(f.a))}${R(m(f.ia))}${R('<b>' + fCant(f.h) + '</b>')}${R('<b>' + m(f.ih) + '</b>')}${R(fCant(f.t))}${R(m(f.it))}${R(fCant(f.pe))}${R(m(f.ipe))}${R(pct1(f.av))}</tr>`;
  });
  const sm = k => F.reduce((a, f) => a + f[k], 0);
  h += `<tr><th colspan="5">SUB-TOTALES (todo el contrato ${esc(tc.toLowerCase())})</th>${R(m(sm('imp')))}<td></td>${R(m(sm('ia')))}<td></td>${R(m(sm('ih')))}<td></td>${R(m(sm('it')))}<td></td>${R(m(sm('ipe')))}${R(pct1(sm('imp') ? sm('it') / sm('imp') : 0))}</tr></table><div class="xs" style="font-size:9px;margin-top:4px">Se imprimen solo los conceptos con avance acumulado; el Excel trae el catálogo completo.</div>` + br;
  // Generadores
  const conGen = F.filter(f => f.h > 0);
  if (conGen.length) {
    h += cab('N Ú M E R O S &nbsp; G E N E R A D O R E S');
    conGen.forEach(f => { const G = (f.item && f.item.generador) || [];
      h += `<table style="margin-bottom:8px;font-size:9.5px;page-break-inside:avoid"><tr><th colspan="8" style="text-align:left">${esc(f.c.clave)} · ${esc(String(f.c.descripcion).slice(0, 160))} · ${esc(f.c.unidad)}</th></tr><tr><th>REFERENCIA</th><th>LETRA</th><th>LARGO</th><th>ANCHO</th><th>ALTO</th><th>PZA</th><th>TOTAL</th><th>OBSERVACIONES</th></tr>
        ${G.length ? G.map(g => `<tr><td>${esc(g.ref || '')}</td><td>${esc(g.letra || '')}</td>${R(esc(g.largo ?? ''))}${R(esc(g.ancho ?? ''))}${R(esc(g.alto ?? ''))}${R(esc(g.pzas ?? ''))}${R(fCant(g.total))}<td>${esc(g.obs || '')}</td></tr>`).join('') : `<tr><td colspan="6">(sin desglose)</td>${R(fCant(f.h))}<td></td></tr>`}
        <tr><th colspan="6" style="text-align:right">CANTIDAD (REAL EJECUTADO)</th><th style="text-align:right">${fCant(f.h)}</th><th>${esc(f.c.unidad)}</th></tr></table>`; });
    h += br;
  }
  // Croquis y fotos
  const fotos = e.fotos || [];
  for (const [k, t] of [['croquis', 'C R O Q U I S &nbsp; D E &nbsp; U B I C A C I Ó N'], ['antes', 'R E P O R T E &nbsp; F O T O G R Á F I C O &nbsp; · &nbsp; A N T E S'], ['despues', 'R E P O R T E &nbsp; F O T O G R Á F I C O &nbsp; · &nbsp; D E S P U É S']]) {
    const L = fotos.filter(f => f.tipo === k); if (!L.length) continue;
    const urls = []; for (const f of L) { try { urls.push(await DB.urlArchivo(f.ruta)); } catch (er) { } }
    h += cab(t) + `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${urls.map(u => `<img src="${u}" style="width:100%;max-height:300px;object-fit:contain;border:1px solid #999">`).join('')}</div>` + br;
  }
  imprimir(h);
}

// ----- Catálogo de conceptos del contrato (precio de venta al cliente) -----
function vistaConceptos(W) {
  const C = conceptosObra(), puede = perm('hacer_estimaciones'), T = totalesContrato();
  const usados = new Set((S.d.est_items || []).map(i => i.concepto_id));
  let q = '', ft = '';
  W.innerHTML = `<div class="card"><h2>Catálogo de conceptos del contrato <span class="tag">${C.length}</span><span class="sp"></span>${puede ? `<a class="btn sm" href="#proyectos/${S.obra.id}">${ic('up', 16)} Cargar presupuesto (Proyectos)</a><button class="btn sm" id="ccN">${ic('plus', 16)} Concepto</button>` : ''}<button class="btn sm" id="ccX">${ic('down', 16)} Excel</button></h2>
      <div class="xs" style="margin-bottom:10px">Son los conceptos que se le cobran al cliente, con su precio unitario de venta (suministro y mano de obra). Es distinto de la explosión de insumos, que es el material que compramos.</div>
      <div class="grid g4" style="margin-bottom:10px"><div class="kpi"><div class="l">Ordinario (importe inicial)</div><div class="v">${fMonE(T.inicial)}</div></div><div class="kpi"><div class="l">Adicional</div><div class="v">${fMonE(T.adic)}</div></div><div class="kpi"><div class="l">Extraordinario</div><div class="v">${fMonE(T.extra)}</div></div><div class="kpi hero"><div class="l">Total contratado</div><div class="v">${fMonE(T.total)}</div><div class="s">Incluye modificación: ${fMonE(T.mod)}</div></div></div>
      <div class="row" style="margin-bottom:8px"><input class="i" id="ccQ" placeholder="Buscar…" style="max-width:300px"><select class="i" id="ccT" style="max-width:200px"><option value="">Todos los tipos</option>${CONC_TIPOS.map(t => `<option>${t}</option>`).join('')}</select></div>
      <div id="ccL"></div></div><div id="ccImp"></div>`;
  const pintar = () => {
    const L = C.filter(c => (!ft || (c.tipo || 'ORDINARIO') === ft) && (!q || (c.clave + ' ' + c.descripcion + ' ' + (c.partida || '') + ' ' + (c.subpartida || '')).toUpperCase().includes(q)));
    if (!L.length) { $('#ccL').innerHTML = `<div class="empty sm">${C.length ? 'Sin resultados.' : 'Todavía no hay conceptos. Carga el presupuesto del contrato desde Excel.'}</div>`; return; }
    let gp = null, gs = null, h = '';
    L.slice(0, 1500).forEach(c => {
      if ((c.partida || '') !== gp) { gp = c.partida || ''; gs = null; if (gp) h += `<tr class="cap"><td colspan="8">${esc(gp)}</td></tr>`; }
      if ((c.subpartida || '') !== gs) { gs = c.subpartida || ''; if (gs) h += `<tr class="cap"><td colspan="8" style="font-weight:700;padding-left:22px">${esc(gs)}</td></tr>`; }
      h += `<tr class="${puede ? 'click' : ''}" data-id="${c.id}"><td class="mono xs">${esc(c.clave)}</td><td class="d">${esc(String(c.descripcion).slice(0, 180))}</td><td>${esc(c.unidad)}</td><td class="n">${fCant(c.cantidad)}</td><td class="n">${fMonE(c.pu)}</td><td class="n">${fMonE(num(c.cantidad) * num(c.pu))}</td><td class="xs">${esc(c.tipo || 'ORDINARIO')}</td><td class="xs">${usados.has(c.id) ? 'estimado' : ''}</td></tr>`;
    });
    $('#ccL').innerHTML = `<div class="tw" style="max-height:640px"><table class="t"><tr><th>Clave</th><th>Concepto</th><th>U.M.</th><th class="n">Cantidad</th><th class="n">P.U.</th><th class="n">Importe</th><th>Tipo</th><th></th></tr>${h}</table></div>${L.length > 1500 ? '<div class="xs">Se muestran los primeros 1500; usa el buscador.</div>' : ''}`;
    if (puede) $$('#ccL tr.click').forEach(tr => tr.onclick = () => editarConcepto((S.d.conceptos || []).find(c => c.id === tr.dataset.id)));
  };
  $('#ccQ').oninput = ev => { q = ev.target.value.trim().toUpperCase(); pintar(); };
  $('#ccT').onchange = ev => { ft = ev.target.value; pintar(); };
  pintar();
  $('#ccX').onclick = () => exportar(`Catalogo del contrato ${S.obra.clave}`, [{ name: 'CONCEPTOS', rows: [['Partida', 'Subpartida', 'Clave', 'Concepto', 'U.M.', 'Cantidad', 'P.U.', 'Importe', 'Tipo']].concat(C.map(c => [c.partida || '', c.subpartida || '', c.clave, c.descripcion, c.unidad, num(c.cantidad), num(c.pu), r4(num(c.cantidad) * num(c.pu)), c.tipo || 'ORDINARIO'])), widths: [30, 30, 18, 70, 8, 12, 14, 16, 16], money: [6, 7], wrap: [3] }]);
  if ($('#ccN')) $('#ccN').onclick = () => editarConcepto(null);
  if ($('#ccI')) $('#ccI').onclick = () => importarConceptos($('#ccImp'), usados.size > 0);
}
function editarConcepto(c) {
  const usado = c && (S.d.est_items || []).some(i => i.concepto_id === c.id);
  modal(`<h3 class="mh">${c ? 'Editar concepto' : 'Nuevo concepto'}</h3><div class="grid g2 st">
      <label class="f">Clave<input class="i" id="kC" value="${esc(c ? c.clave : '')}"></label>
      <label class="f">Tipo<select class="i" id="kT">${CONC_TIPOS.map(t => `<option ${(c ? c.tipo || 'ORDINARIO' : 'ADICIONAL') === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="f" style="grid-column:1/-1">Concepto<textarea class="i" id="kD" rows="3">${esc(c ? c.descripcion : '')}</textarea></label>
      <label class="f">Partida<input class="i" id="kP" value="${esc(c ? c.partida || '' : '')}"></label><label class="f">Subpartida / área<input class="i" id="kS" value="${esc(c ? c.subpartida || '' : '')}"></label>
      <label class="f">Unidad<input class="i" id="kU" value="${esc(c ? c.unidad : '')}"></label><label class="f">Cantidad<input class="i num" id="kQ" value="${c ? num(c.cantidad) : ''}"></label>
      <label class="f">Precio unitario<input class="i num" id="kPU" value="${c ? num(c.pu) : ''}"></label></div>
      ${usado ? '<div class="alert warn" style="margin-top:8px">Este concepto ya tiene cantidades estimadas: si cambias el precio, cambian los importes de esas estimaciones.</div>' : ''}
      <div class="row" style="margin-top:14px">${c && !usado ? '<button class="btn bad" id="kDel">Borrar</button>' : ''}<span class="sp"></span><button class="btn" id="kX">Cancelar</button><button class="btn p" id="kOk">Guardar</button></div>`, (box, close) => {
    $('#kX', box).onclick = close;
    if ($('#kDel', box)) $('#kDel', box).onclick = async ev => { await accion(ev.target, () => DB.remove('contrato_conceptos', 'id', c.id)); close(); toast('Concepto borrado'); ir('estimaciones/catalogo'); };
    $('#kOk', box).onclick = async ev => {
      const row = { clave: $('#kC', box).value.trim().toUpperCase(), tipo: $('#kT', box).value, descripcion: $('#kD', box).value.trim(), partida: $('#kP', box).value.trim().toUpperCase(), subpartida: $('#kS', box).value.trim().toUpperCase(), unidad: $('#kU', box).value.trim().toUpperCase(), cantidad: num($('#kQ', box).value), pu: num($('#kPU', box).value) };
      if (!row.clave || !row.descripcion) return toast('Falta clave o concepto');
      await accion(ev.target, () => c ? DB.update('contrato_conceptos', c.id, row) : DB.insert('contrato_conceptos', [{ ...row, obra_id: S.obra.id, orden: conceptosObra().reduce((m, x) => Math.max(m, num(x.orden)), 0) + 1 }]));
      close(); toast('Concepto guardado'); ir('estimaciones/catalogo');
    };
  });
}
// Lee el presupuesto / catálogo de conceptos: formato PEP/PARTIDA (Palace), resumen de estimación (CLAVE/CONCEPTO/U.M./CANT./P.U.) u Opus (Clave/Descripción/Unidad/Cantidad/P.U.)
function analizarConceptos(sheets) {
  const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const pick = (row, keys) => row.findIndex(c => keys.some(k => norm(c).startsWith(k)));
  const limpia = d => String(d ?? '').replace(/\s+/g, ' ').trim();
  const numO = v => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[$,\s]/g, '')); return isFinite(n) ? n : null; };
  for (const sh of sheets) {
    for (let hr = 0; hr < Math.min(60, sh.rows.length); hr++) {
      const row = sh.rows[hr] || [];
      const pPep = row.findIndex(c => norm(c) === 'pep');
      const cCod = pPep >= 0 ? pPep : pick(row, ['clave', 'codigo', 'cod']);
      const cDes = pPep >= 0 ? row.findIndex(c => norm(c) === 'partida') : pick(row, ['concepto', 'descripcion', 'partida']);
      const cUni = pick(row, ['unid', 'um', 'udm']), cCan = pick(row, ['cant']);
      const cPre = row.findIndex(c => ['pu', 'precio', 'preciounitario', 'punitario', 'costounitario', 'preciou'].includes(norm(c)) || norm(c).startsWith('preciounit'));
      if (cCod < 0 || cDes < 0 || cUni < 0 || cCan < 0 || cPre < 0) continue;
      const out = []; let n1 = '', n2 = '', n3 = '', n4 = '', sinClave = 0, letra = false; const hC = norm(row[cCod]);
      for (let r = hr + 1; r < sh.rows.length; r++) {
        const x = sh.rows[r] || []; const cod = String(x[cCod] ?? '').trim(), des = limpia(x[cDes]), um = String(x[cUni] ?? '').trim().toUpperCase().replace(/\.$/, '');
        if (!cod && !des) continue; if (norm(cod) === hC) continue;
        if (/^(SUB-?TOTAL|TOTAL|\(-\)|IMPORTE)/i.test(des) || /^(SUB-?TOTAL|TOTAL)/i.test(String(x[cPre] ?? ''))) continue;
        if (/^#/.test(um) || /^#/.test(String(x[cPre] ?? '')) || /^#/.test(String(x[cCan] ?? ''))) continue;   // celdas con error (#REF!)
        const q = numO(x[cCan]);
        if (!um || q === null) { // renglón de agrupación
          const t = des.toUpperCase(); if (!t) continue;
          if (pPep >= 0) { if (/^\d+$/.test(cod)) { n1 = t; n2 = n3 = n4 = ''; } else if (/^\d+\.\d+$/.test(cod)) { n2 = t; n3 = n4 = ''; } else if (cod) { n3 = t; n4 = ''; } else n4 = t; }
          else if (/^[A-Z]$/i.test(cod)) { n1 = t; n2 = n3 = n4 = ''; letra = true; }   // Opus: A, B… = capítulo mayor
          else if (/^\d+$/.test(cod)) { if (letra) { n2 = t; n3 = n4 = ''; } else { n1 = t; n2 = n3 = n4 = ''; } }
          else if (!n1) { n1 = t; n2 = n3 = n4 = ''; } else if (!n2 || /^\d+\.\d+$/.test(cod)) { n2 = t; n3 = n4 = ''; } else n3 = t;
          continue;
        }
        const pu = numO(x[cPre]) || 0;
        out.push({ clave: cod || ('SIN-CLAVE-' + String(++sinClave).padStart(3, '0')), descripcion: des.split(/\s+incluye\s*:/i)[0].trim() || des, unidad: um, cantidad: r4(q), pu: r4(pu), partida: [n1, n2].filter(Boolean).join(' › '), subpartida: [n3, n4].filter(Boolean).join(' › ') });
      }
      if (out.length) return { hoja: sh.name, fila: hr + 1, rows: out, sinClave };
    }
  }
  throw new Error('No encontré las columnas. El Excel debe tener: Clave (o PEP) / Concepto (o Partida, Descripción) / Unidad / Cantidad / P.U. (o Precio unitario).');
}
function importarConceptos(el, hayEstimado) {
  el.innerHTML = `<div class="card"><h2>Cargar catálogo de conceptos desde Excel</h2>
    <div class="sm" style="margin-bottom:10px">Sirve el <b>presupuesto del cliente</b> (PEP / PARTIDA / U.M. / CANT. / P.U., como el del Casino), el <b>resumen de una estimación</b> (CLAVE / CONCEPTO / U.M. / CANT. / P.U.) el <b>presupuesto exportado de Opus</b> (Reportes › Presupuesto › Excel) o <b>la carpeta de la obra de Opus</b> tal cual (o un .zip con ella), sin exportar nada. Se cargan todos los conceptos: suministro y mano de obra.</div>
    <div class="row"><input type="file" id="ciF" accept=".xlsx,.xlsm,.zip,.rar,.dbf,.fpt" multiple class="i" style="max-width:420px"><button class="btn" id="ciD" type="button">${ic('up', 18)} Elegir carpeta de Opus</button><input type="file" id="ciDF" webkitdirectory multiple hidden></div><div id="ciR" style="margin-top:12px"></div></div>`;
  el.scrollIntoView({ behavior: 'smooth' });
  $('#ciD').onclick = () => $('#ciDF').click();
  $('#ciF').onchange = $('#ciDF').onchange = async ev => {
    const files = [...ev.target.files], f = files[0]; if (!f) return; $('#ciR').innerHTML = '<div class="sm">Leyendo…</div>';
    try {
      let A;
      if (esArchivoOpus(files)) { const ob = await elegirObraOpus((await leerOpus(files)).sort((x, y) => y.totCon - x.totCon), $('#ciR'), 'conceptos'); A = { hoja: 'Opus: ' + ob.nombre, fila: '—', rows: ob.conceptos, sinClave: 0 }; }
      else A = analizarConceptos(await XLSXLite.read(await f.arrayBuffer())); const tot = A.rows.reduce((a, r) => a + r.cantidad * r.pu, 0);
      $('#ciR').innerHTML = `<div class="alert ok">${A.fila === '—' ? `Obra de <b>${esc(A.hoja)}</b>` : `Hoja <b>${esc(A.hoja)}</b> · encabezados en la fila ${A.fila}`} · <b>${A.rows.length}</b> conceptos · total <b>${fMonE(tot)}</b>${A.sinClave ? ` · ${A.sinClave} sin clave (quedan como SIN-CLAVE-…)` : ''}</div>
        <div class="tw" style="max-height:320px"><table class="t"><tr><th>Partida</th><th>Subpartida</th><th>Clave</th><th>Concepto</th><th>U.M.</th><th class="n">Cant.</th><th class="n">P.U.</th></tr>${A.rows.slice(0, 150).map(r => `<tr><td class="xs">${esc(r.partida)}</td><td class="xs">${esc(r.subpartida)}</td><td class="mono xs">${esc(r.clave)}</td><td>${esc(r.descripcion.slice(0, 100))}</td><td>${esc(r.unidad)}</td><td class="n">${fCant(r.cantidad)}</td><td class="n">${fMonE(r.pu)}</td></tr>`).join('')}</table></div>
        <div class="row" style="margin-top:12px;flex-wrap:wrap;gap:10px">
          ${hayEstimado ? '' : `<label class="sm row" style="gap:6px"><input type="radio" name="ciM" value="rep" checked> Reemplazar el catálogo (ORDINARIO)</label>`}
          <label class="sm row" style="gap:6px"><input type="radio" name="ciM" value="ORDINARIO" ${hayEstimado ? 'checked' : ''}> Agregar como ORDINARIO</label>
          <label class="sm row" style="gap:6px"><input type="radio" name="ciM" value="ADICIONAL"> Agregar como ADICIONAL</label>
          <label class="sm row" style="gap:6px"><input type="radio" name="ciM" value="EXTRAORDINARIO"> Agregar como EXTRAORDINARIO</label>
          <span class="sp"></span><button class="btn p" id="ciOk">Cargar ${A.rows.length} conceptos</button></div>
        ${hayEstimado ? '<div class="xs" style="margin-top:6px">Ya hay estimaciones con cantidades, por eso no se puede reemplazar el catálogo; solo agregar.</div>' : ''}`;
      $('#ciOk').onclick = async e2 => {
        const modo = $('input[name=ciM]:checked').value, tipo = modo === 'rep' ? 'ORDINARIO' : modo;
        if (modo === 'rep' && conceptosObra().length && await confirmar('Reemplazar catálogo', `Se borran los ${conceptosObra().length} conceptos actuales y se cargan los nuevos.`, { ok: 'Reemplazar', peligro: true }) === null) return;
        await accion(e2.target, () => guardarConceptos(A.rows, modo, A.hoja));
        toast('Catálogo cargado'); ir('estimaciones/catalogo');
      };
    } catch (er) { $('#ciR').innerHTML = `<div class="alert bad">${esc(er.message)}</div>`; }
  };
}

// ----- Cargar una estimación hecha en Excel (cualquier formato: se eligen las columnas) -----
const nrmE = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
function fechaXL(v) { // número de Excel, Date o texto dd/mm/aaaa → aaaa-mm-dd
  if (v == null || v === '') return null;
  if (typeof v === 'number' && v > 20000 && v < 80000) { const d = new Date(Date.UTC(1899, 11, 30) + v * 86400000); return d.toISOString().slice(0, 10); }
  const t = String(v).trim(); let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/); if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  return null;
}
// Busca la fila de encabezados y propone qué columna es cada dato
function detectarColsEst(sh) {
  const R = sh.rows;
  for (let hr = 0; hr < Math.min(80, R.length); hr++) {
    const row = (R[hr] || []).map(nrmE);
    const iCla = row.findIndex(c => /^(CLAVE|CODIGO|COD\.?|PEP|NO\.?|NUM)$/.test(c) || /^CLAVE/.test(c));
    const iDes = row.findIndex(c => /^(CONCEPTO|DESCRIPCION|PARTIDA|CONCEPTO DE OBRA)/.test(c));
    if (iCla < 0 || iDes < 0) continue;
    // Etiquetas de grupo (fila de arriba, celdas combinadas) arrastradas a la derecha
    const arriba = (R[hr - 1] || []).map(nrmE), arriba2 = (R[hr - 2] || []).map(nrmE), n = Math.max(row.length, arriba.length);
    const grupo = []; let g = '';
    const hayGrupo = arriba.filter(Boolean).length >= 2 && !arriba.some(c => /:$/.test(c));   // fila de grupos (PROYECTO / ESTA ESTIMACIÓN…), no datos de la carátula
    for (let j = 0; j < n; j++) { if (hayGrupo) { if (arriba[j]) g = arriba[j]; else if (arriba2[j] && !/:$/.test(arriba2[j])) g = arriba2[j]; } grupo[j] = g; }
    const etiquetas = []; for (let j = 0; j < n; j++) etiquetas[j] = [grupo[j], row[j]].filter(Boolean).join(' · ');
    const es = (j, re) => re.test(row[j] || '');
    const cants = []; for (let j = 0; j < n; j++) if (es(j, /^CANT/)) cants.push(j);
    const pick = re => cants.find(j => re.test(etiquetas[j] || ''));
    const iEsta = pick(/ESTA ESTIMACION|ESTE PERIODO|DEL PERIODO|EJECUTAD[OA] EN EL PERIODO|ESTIMACION ACTUAL|ESTA EST/) ?? pick(/ESTA|PERIODO/) ?? (cants.length >= 3 ? cants[2] : cants[1]);
    const iProy = pick(/PROYECTO|CONTRAT|PRESUPUEST|ORIGINAL|CATALOGO/) ?? cants[0];
    const iPU = row.findIndex(c => /^(P\.? ?U\.?|PRECIO|PRECIO UNITARIO|P\. UNITARIO|COSTO UNITARIO)$/.test(c) || /^PRECIO UNIT/.test(c));
    const iUM = row.findIndex(c => /^(U\.? ?M\.?|UNIDAD|UNID\.?|UND\.?)$/.test(c));
    return { hr, etiquetas, cols: { clave: iCla, desc: iDes, um: iUM, proy: iProy ?? -1, pu: iPU, esta: iEsta ?? -1 } };
  }
  return null;
}
// Datos de la estimación que vienen arriba (Nº, tipo, periodo, fecha, semana)
function metaEst(sh, hr) {
  const R = sh.rows, out = {};
  for (let r = 0; r < Math.min(hr, R.length); r++) {
    const row = R[r] || [], up = row.map(nrmE);
    up.forEach((c, j) => {
      const val = () => { // valor a la derecha o, si no hay, en la fila de abajo
        for (let k = j + 1; k < Math.min(row.length, j + 4); k++) if (row[k] !== '' && row[k] != null && !/:$/.test(String(row[k]).trim())) return row[k];
        const ab = R[r + 1] || []; return ab[j];
      };
      if (/^ESTIMACION ?(N[O°º.]*)?:?$/.test(c) && out.numero == null) out.numero = val();
      else if (/^TIPO:?$/.test(c) && !out.tipo) out.tipo = val();
      else if (/^PERIODO/.test(c) && !out.ini) { const ab = R[r + 1] || []; const cand = [row[j + 1], ab[j], row[j + 2], ab[j + 1]]; const fechas = (row.slice(j + 1).concat(ab.slice(j))).map(fechaXL).filter(Boolean); if (fechas.length) { out.ini = fechas[0]; out.fin = fechas[1] || null; } else if (cand[0]) out.ini = fechaXL(cand[0]); }
      else if (/^FECHA( DE ESTIMACION)?:?$/.test(c) && !out.fecha) out.fecha = fechaXL(val());
      else if (/^SEMANA/.test(c) && !out.semana) out.semana = num(val()) || null;
    });
  }
  if (out.tipo) { const t = nrmE(out.tipo); out.tipo = /ADIC/.test(t) ? 'ADICIONAL' : /EXTRA/.test(t) ? 'EXTRAORDINARIA' : 'ORDINARIA'; }
  return out;
}
function importarEstimacion(el) {
  el.innerHTML = `<div class="card"><h2>${ic('up')} Cargar una estimación hecha en Excel</h2>
    <div class="sm" style="margin-bottom:10px">Sube el Excel de la estimación (el resumen con CLAVE / CONCEPTO / U.M. / CANT. / P.U. y las columnas de ACUMULADO ANTERIOR, ESTA ESTIMACIÓN…). Como cada cliente usa su formato, la página propone las columnas y tú las corriges si hace falta. Se toman las <b>cantidades de esta estimación</b>.</div>
    <input type="file" id="ieF" accept=".xlsx,.xlsm" class="i" style="max-width:420px"><div id="ieR" style="margin-top:12px"></div></div>`;
  el.scrollIntoView({ behavior: 'smooth' });
  $('#ieF').onchange = async ev => {
    const f = ev.target.files[0]; if (!f) return; $('#ieR').innerHTML = '<div class="sm">Leyendo…</div>';
    let sheets; try { sheets = await XLSXLite.read(await f.arrayBuffer()); } catch (er) { $('#ieR').innerHTML = `<div class="alert bad">No pude leer el archivo: ${esc(er.message)}</div>`; return; }
    const cand = sheets.map((sh, i) => ({ i, sh, d: detectarColsEst(sh) })).filter(x => x.d);
    if (!cand.length) { $('#ieR').innerHTML = '<div class="alert bad">No encontré una hoja con columnas CLAVE y CONCEPTO (o DESCRIPCIÓN / PARTIDA).</div>'; return; }
    // la hoja con más renglones con cantidad de esta estimación
    const cuenta = x => x.sh.rows.slice(x.d.hr + 1).filter(r => num(r[x.d.cols.esta]) > 0).length;
    cand.sort((a, b) => cuenta(b) - cuenta(a));
    let H = cand[0], C = { ...H.d.cols }, M = metaEst(H.sh, H.d.hr);
    const pintar = () => {
      const sh = H.sh, et = H.d.etiquetas;
      const opts = sel => `<option value="-1">— ninguna —</option>${et.map((t, j) => t ? `<option value="${j}" ${j === sel ? 'selected' : ''}>${String.fromCharCode(65 + (j % 26))}${j >= 26 ? '+' : ''} · ${esc(t)}</option>` : '').join('')}`;
      // renglones de conceptos con lo elegido
      const filas = []; const C2 = conceptosObra();
      for (let r = H.d.hr + 1; r < sh.rows.length; r++) {
        const x = sh.rows[r] || []; const cla = String(x[C.clave] ?? '').trim(), des = String(x[C.desc] ?? '').replace(/\s+/g, ' ').trim();
        const um = C.um >= 0 ? String(x[C.um] ?? '').trim().toUpperCase().replace(/\.$/, '') : '';
        const q = C.esta >= 0 ? num(x[C.esta]) : 0;
        if (!des || (C.um >= 0 && !um) || /^(SUB-?TOTAL|TOTAL)/i.test(des) || /^#/.test(um)) continue;
        filas.push({ cla, des, um, q, proy: C.proy >= 0 ? num(x[C.proy]) : 0, pu: C.pu >= 0 ? num(x[C.pu]) : 0 });
      }
      // empatar con el catálogo del contrato: por clave (y descripción si la clave se repite)
      const usados = new Set();
      filas.forEach(fl => {
        const mismos = C2.filter(c => c.clave === fl.cla && !usados.has(c.id));
        let c = mismos.length === 1 ? mismos[0] : mismos.find(c => nrmE(c.descripcion).slice(0, 40) === nrmE(fl.des).slice(0, 40)) || mismos[0];
        if (!c && fl.cla === '') c = C2.find(k => !usados.has(k.id) && nrmE(k.descripcion).slice(0, 50) === nrmE(fl.des).slice(0, 50));
        fl.c = c || null; if (c) usados.add(c.id);
      });
      const conQ = filas.filter(f => f.q > 0), sinCat = conQ.filter(f => !f.c), monto = conQ.reduce((a, f) => a + f.q * (f.c ? num(f.c.pu) : f.pu), 0);
      $('#ieR').innerHTML = `${cand.length > 1 ? `<label class="f" style="max-width:320px">Hoja<select class="i" id="ieH">${cand.map((x, k) => `<option value="${k}" ${x === H ? 'selected' : ''}>${esc(x.sh.name)}</option>`).join('')}</select></label>` : `<div class="sm">Hoja <b>${esc(H.sh.name)}</b> · encabezados en la fila ${H.d.hr + 1}</div>`}
        <div class="sec-t">Columnas (corrígelas si tu formato es distinto)</div>
        <div class="grid g3 st">${[['clave', 'Clave'], ['desc', 'Concepto'], ['um', 'Unidad'], ['proy', 'Cantidad del proyecto'], ['pu', 'Precio unitario'], ['esta', 'CANTIDAD DE ESTA ESTIMACIÓN']].map(([k, t]) => `<label class="f">${t}<select class="i ieC" data-k="${k}" ${k === 'esta' ? 'style="border-color:var(--brand)"' : ''}>${opts(C[k])}</select></label>`).join('')}</div>
        <div class="sec-t">Datos de la estimación</div>
        <div class="grid g4 st"><label class="f">Estimación Nº<input class="i" id="ieN" value="${esc(M.numero ?? '')}"></label>
          <label class="f">Tipo<select class="i" id="ieT">${EST_TIPOS.map(t => `<option ${t === (M.tipo || 'ORDINARIA') ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          <label class="f">Periodo del<input class="i" type="date" id="ieI" value="${esc(M.ini || '')}"></label><label class="f">Al<input class="i" type="date" id="ieFi" value="${esc(M.fin || '')}"></label>
          <label class="f">Fecha de estimación<input class="i" type="date" id="ieD" value="${esc(M.fecha || hoyISO())}"></label><label class="f">Semana<input class="i num" id="ieS" value="${esc(M.semana || '')}"></label>
          <label class="f">Estado<select class="i" id="ieE">${Object.entries(EST_EST).filter(([k]) => k !== 'cancelada').map(([k, v]) => `<option value="${k}" ${k === 'borrador' ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label></div>
        <div class="alert ${conQ.length ? 'ok' : 'warn'}" style="margin-top:10px">${filas.length} conceptos leídos · <b>${conQ.length}</b> con cantidad en esta estimación · monto ${fMonE(monto)}${sinCat.length ? ` · <b>${sinCat.length} no están en el catálogo del contrato</b>` : ''}</div>
        ${sinCat.length ? `<label class="sm row" style="gap:6px"><input type="checkbox" id="ieAdd" checked> Agregar al catálogo los ${sinCat.length} conceptos que no están (con su cantidad de proyecto y precio del Excel)</label>` : ''}
        ${!C2.length ? '<div class="alert info">Tu catálogo del contrato está vacío: los conceptos de este Excel se van a dar de alta en el catálogo con la cantidad del proyecto y el precio unitario.</div>' : ''}
        <div class="tw" style="max-height:300px;margin-top:8px"><table class="t"><tr><th>Clave</th><th>Concepto</th><th>U.M.</th><th class="n">Proyecto</th><th class="n">P.U.</th><th class="n">Esta estimación</th><th>Catálogo</th></tr>
          ${(conQ.length ? conQ : filas).slice(0, 120).map(fl => `<tr class="${fl.c ? '' : 'xbad'}"><td class="mono xs">${esc(fl.cla)}</td><td>${esc(fl.des.slice(0, 90))}</td><td>${esc(fl.um)}</td><td class="n">${fCant(fl.proy)}</td><td class="n">${fMonE(fl.pu)}</td><td class="n"><b>${fCant(fl.q)}</b></td><td class="xs">${fl.c ? '✓' : 'nuevo'}</td></tr>`).join('')}</table></div>
        <div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn p" id="ieOk" ${conQ.length || filas.length ? '' : 'disabled'}>Crear estimación con ${conQ.length} conceptos</button></div>`;
      if ($('#ieH')) $('#ieH').onchange = e2 => { H = cand[+e2.target.value]; C = { ...H.d.cols }; M = metaEst(H.sh, H.d.hr); pintar(); };
      $$('.ieC').forEach(s => s.onchange = () => { C[s.dataset.k] = +s.value; pintar(); });
      $('#ieOk').onclick = async e2 => {
        const agregar = !C2.length || ($('#ieAdd') && $('#ieAdd').checked);
        const faltan = agregar ? filas.filter(fl => !fl.c) : [];
        const nombre = String($('#ieN').value || '').trim();
        const numero = (estimsObra().reduce((m, x) => Math.max(m, num(x.numero)), 0)) + 1;
        const cfg = cfgEst(), tipo = $('#ieT').value;
        const est = await accion(e2.target, async () => {
          if (faltan.length) {
            let ord = conceptosObra().reduce((m, x) => Math.max(m, num(x.orden)), 0); let sc = 0;
            const nuevos = await DB.insert('contrato_conceptos', faltan.map(fl => ({ obra_id: S.obra.id, orden: ++ord, clave: fl.cla || ('SIN-CLAVE-' + String(++sc).padStart(3, '0')), descripcion: fl.des, unidad: fl.um, cantidad: r4(fl.proy), pu: r4(fl.pu), tipo: tipoConc(tipo), partida: '', subpartida: '' })));
            faltan.forEach((fl, k) => fl.c = nuevos[k]);
          }
          const [e] = await DB.insert('estimaciones', [{ obra_id: S.obra.id, numero, nombre: nombre || numero + 'N', tipo, periodo_ini: $('#ieI').value || null, periodo_fin: $('#ieFi').value || null, fecha: $('#ieD').value || hoyISO(), semana: num($('#ieS').value) || semanaDe($('#ieD').value || hoyISO()),
            descripcion: cfg.obra_nombre, estado: 'borrador', anticipo_pct: num(cfg.anticipo_pct), fondo_pct: num(cfg.fondo_pct), retencion_pct: num(cfg.retencion_pct), cargos: 0, impuesto_pct: num(cfg.impuesto_pct), ret_imp_pct: num(cfg.ret_imp_pct), fotos: [], creado_por: S.me.id }]);
          const its = {}; filas.filter(fl => fl.q > 0 && fl.c).forEach(fl => its[fl.c.id] = (its[fl.c.id] || 0) + fl.q);
          if (Object.keys(its).length) await DB.insert('est_items', Object.entries(its).map(([cid, q]) => ({ estimacion_id: e.id, obra_id: S.obra.id, concepto_id: cid, cantidad: r4(q), generador: [] })));
          const estado = $('#ieE').value; if (estado !== 'borrador') await DB.update('estimaciones', e.id, { estado });
          await log('estimaciones', e.id, 'importar', `Estimación ${e.nombre} cargada desde "${f.name}" (${Object.keys(its).length} conceptos${faltan.length ? ', ' + faltan.length + ' conceptos nuevos en el catálogo' : ''})`);
          return e;
        });
        toast('Estimación cargada'); location.hash = 'estimaciones/e:' + est.id;
      };
    };
    pintar();
  };
}

// ----- Datos del contrato (para la carátula) -----
function vistaDatosContrato(W) {
  const c = cfgEst(), puede = perm('hacer_estimaciones'), dis = puede ? '' : 'disabled';
  const inp = (id, t, v, cls = '') => `<label class="f">${t}<input class="i ${cls}" id="${id}" value="${esc(v ?? '')}" ${dis}></label>`;
  W.innerHTML = `<div class="card"><h2>Datos del contrato (salen en la carátula)</h2><div class="grid g3 st">
      ${inp('dR', 'Cliente (razón social)', c.razon_social)}${inp('dPr', 'Proyecto', c.proyecto)}${inp('dO', 'Obra', c.obra_nombre)}
      ${inp('dC', 'Contratista', c.contratista)}${inp('dOC', 'Orden de compra / contrato Nº', c.oc)}<label class="f">Moneda<select class="i" id="dM" ${dis}>${['USD', 'DOP', 'MXN', 'EUR'].map(m => `<option ${m === c.moneda ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
      ${inp('dMo', '(+) Importe de modificación', num(c.modificacion), 'num')}${inp('dAI', '% anticipo del inicial', num(c.anticipo_pct), 'num')}${inp('dAM', '% anticipo de la modificación', num(c.anticipo_mod_pct), 'num')}
      ${inp('dAA', '% anticipo del adicional', num(c.anticipo_adic_pct), 'num')}${inp('dFG', '% fondo de garantía', num(c.fondo_pct), 'num')}${inp('dRC', '% retención por cumplimientos', num(c.retencion_pct), 'num')}
      ${inp('dIm', '% impuesto (ITBIS sobre el monto)', num(c.impuesto_pct), 'num')}${inp('dRI', '% retención del impuesto', num(c.ret_imp_pct), 'num')}</div>
      <div class="sec-t">Firmas de la carátula</div><div class="grid g3 st">
      ${inp('fC', 'Contratista (nombre)', c.firmas.contratista)}${inp('fCC', 'Cargo del contratista', c.firmas.contratista_cargo)}${inp('fG', 'Gerente de obra (cliente)', c.firmas.gerente_obra)}
      ${inp('fD', 'Dirección de obra', c.firmas.direccion)}${inp('fCo', 'Control de obra', c.firmas.control)}${inp('fCt', 'Contraloría de obra', c.firmas.contraloria)}${inp('fGG', 'Gerencia general', c.firmas.gerencia)}</div>
      <div class="xs" style="margin-top:8px">Los % de aquí son los que toma cada estimación nueva (en cada estimación los puedes cambiar). Importe inicial, adicional y extraordinario salen solos del catálogo de conceptos.</div>
      ${puede ? '<div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn p" id="dOk">Guardar</button></div>' : ''}</div>`;
  if ($('#dOk')) $('#dOk').onclick = async ev => {
    const v = id => $('#' + id).value.trim();
    const datos = { razon_social: v('dR').toUpperCase(), proyecto: v('dPr').toUpperCase(), obra_nombre: v('dO').toUpperCase(), contratista: v('dC').toUpperCase(), oc: v('dOC'), moneda: $('#dM').value, modificacion: num(v('dMo')), anticipo_pct: num(v('dAI')), anticipo_mod_pct: num(v('dAM')), anticipo_adic_pct: num(v('dAA')), fondo_pct: num(v('dFG')), retencion_pct: num(v('dRC')), impuesto_pct: num(v('dIm')), ret_imp_pct: num(v('dRI')),
      firmas: { contratista: v('fC').toUpperCase(), contratista_cargo: v('fCC').toUpperCase(), gerente_obra: v('fG').toUpperCase(), direccion: v('fD').toUpperCase(), control: v('fCo').toUpperCase(), contraloria: v('fCt').toUpperCase(), gerencia: v('fGG').toUpperCase() } };
    const r = (S.d.contrato_config || []).find(x => x.obra_id === S.obra.id);
    await accion(ev.target, () => r ? DB.update('contrato_config', r.id, { datos }) : DB.insert('contrato_config', [{ obra_id: S.obra.id, datos }]));
    toast('Datos del contrato guardados'); ir('estimaciones/datos');
  };
}

// ----- Costos de la obra: lo cobrado contra lo gastado -----
function costoManoObra() {
  return (S.d.nominas || []).filter(n => n.obra_id === S.obra.id).reduce((a, n) => a + ((n.datos && n.datos.filas) || []).reduce((s, f) => s + num(f.impDias) + num(f.impHE), 0), 0);
}
function vistaCostos(W) {
  const T = totalesContrato(), L = estimsObra(), vig = L.filter(estVig), est = sumImp(vig), cob = sumImp(L.filter(e => e.estado === 'pagada'));
  const B = Object.values(S.B || {}); const P = S.d.presupuesto || []; const presMat = P.filter(p => !esNoMat(p)).reduce((a, p) => a + num(p.cantidad) * num(p.costo_unitario), 0), presMO = P.filter(esMO).reduce((a, p) => a + num(p.cantidad) * num(p.costo_unitario), 0), compMat = B.reduce((a, b) => a + b.imp_comp, 0);
  const usado = B.reduce((a, b) => a + (b.comp ? b.imp_comp / b.comp : b.pu_pres) * Math.max(0, b.sal), 0);
  const mo = costoManoObra(), costo = compMat + mo, util = est.monto - costo;
  const C = avancePorCapitulo(); GRUPOS_NO_MAT.forEach(g => delete C[g]);
  const meses = {}; L.filter(estVig).forEach(e => { const k = (e.fecha || '').slice(0, 7); const x = meses[k] || (meses[k] = { est: 0, cob: 0 }); x.est += importesEst(e).monto; if (e.estado === 'pagada') x.cob += importesEst(e).total; });
  W.innerHTML = `<div class="grid g4" style="margin-bottom:12px">
      <div class="kpi hero"><div class="l">Contrato con el cliente</div><div class="v">${fMonE(T.total)}</div><div class="s">Estimado ${fPct(est.monto, T.total)} · cobrado ${fMonE(cob.total)}</div></div>
      <div class="kpi"><div class="l">Material comprado (OC)</div><div class="v">${fMon(compMat)}</div><div class="s">de ${fMon(presMat)} presupuestado · usado en obra ${fMon(usado)}</div></div>
      <div class="kpi ${presMO && mo > presMO ? 'bad' : ''}"><div class="l">Mano de obra (nóminas cerradas)</div><div class="v">${fMon(mo)}</div><div class="s">${(S.d.nominas || []).filter(n => n.obra_id === S.obra.id).length} quincenas${presMO ? ' · presupuesto Opus ' + fMon(presMO) + ' (' + fPct(mo, presMO) + ')' : ''}</div></div>
      <div class="kpi ${util < 0 ? 'bad' : ''}"><div class="l">Estimado − (material + mano de obra)</div><div class="v">${fMonE(util)}</div><div class="s">${est.monto ? 'Margen ' + Math.round(util / est.monto * 100) + '%' : 'Aún sin estimar'}</div></div></div>
    ${(S.obra.moneda || 'MXN') !== (cfgEst().moneda || 'USD') ? `<div class="alert warn">Ojo: las compras están en ${esc(S.obra.moneda || 'MXN')} y el contrato en ${esc(cfgEst().moneda)}; el margen mezcla monedas. Pon la misma moneda en la obra y en Datos del contrato.</div>` : ''}
    <div class="grid g2 st"><div class="card"><h2>Material por capítulo (presupuesto vs comprado)</h2>${Object.keys(C).length ? `<div class="tw"><table class="t"><tr><th>Capítulo</th><th class="n">Presupuesto</th><th class="n">Comprado</th><th class="n">%</th></tr>${Object.entries(C).map(([k, c]) => `<tr class="${c.comp > c.pres + 0.01 ? 'xbad' : ''}"><td>${esc(k)}</td><td class="n">${fMon(c.pres)}</td><td class="n">${fMon(c.comp)}</td><td class="n">${fPct(c.comp, c.pres)}</td></tr>`).join('')}</table></div>` : '<div class="empty sm">Sin explosión de insumos cargada.</div>'}</div>
      <div class="card"><h2>Estimado y cobrado por mes</h2>${Object.keys(meses).length ? `<div class="tw"><table class="t"><tr><th>Mes</th><th class="n">Estimado</th><th class="n">Cobrado</th></tr>${Object.entries(meses).sort().map(([k, x]) => `<tr><td>${k ? k.slice(5, 7) + '/' + k.slice(0, 4) : '—'}</td><td class="n">${fMonE(x.est)}</td><td class="n">${fMonE(x.cob)}</td></tr>`).join('')}</table></div>` : '<div class="empty sm">Sin estimaciones.</div>'}</div></div>
    <div class="row"><span class="sp"></span><button class="btn" id="coX">${ic('down', 16)} Descargar Excel</button></div>`;
  $('#coX').onclick = () => exportar(`Costos ${S.obra.clave} ${fFecha(hoyISO()).replace(/\//g, '-')}`, [
    { name: 'RESUMEN', rows: [['Concepto', 'Importe'], ['Contrato con el cliente', r4(T.total)], ['Estimado acumulado', r4(est.monto)], ['Cobrado', r4(cob.total)], ['Material presupuestado', r4(presMat)], ['Mano de obra presupuestada (explosión)', r4(presMO)], ['Material comprado (OC)', r4(compMat)], ['Material usado en obra (salidas)', r4(usado)], ['Mano de obra (nóminas cerradas)', r4(mo)], ['Estimado − (material + mano de obra)', r4(util)]], widths: [44, 20], money: [1] },
    { name: 'MATERIAL POR CAPITULO', rows: [['Capítulo', 'Presupuesto', 'Comprado', '% comprado']].concat(Object.entries(C).map(([k, c]) => [k, r4(c.pres), r4(c.comp), c.pres ? c.comp / c.pres : 0])), widths: [50, 18, 18, 12], money: [1, 2], pct: [3] },
    { name: 'ESTIMACIONES', rows: [['Nº', 'Tipo', 'Del', 'Al', 'Fecha', 'Monto', 'Amortización', 'Fondo garantía', 'Retención', 'Cargos', 'Importe neto', 'Impuesto', 'Ret. impuesto', 'Total', 'Estado', 'Factura', 'Fecha pago']].concat(L.map(e => { const r = importesEst(e); return [e.nombre, e.tipo, fFecha(e.periodo_ini), fFecha(e.periodo_fin), fFecha(e.fecha), r4(r.monto), r4(r.amort), r4(r.fondo), r4(r.ret), r4(r.cargos), r4(r.neto), r4(r.imp), r4(r.retImp), r4(r.total), (EST_EST[e.estado] || [e.estado])[0], e.factura || '', fFecha(e.fecha_pago)]; })), widths: [8, 14, 11, 11, 11, 15, 14, 14, 12, 12, 15, 13, 13, 15, 12, 14, 11], money: [5, 6, 7, 8, 9, 10, 11, 12, 13] },
  ]);
}

VIEWS.mas = V => {
  const mods = misModulos();
  V.innerHTML = `<div class="card" style="padding:0"><div class="list">${mods.map(m => `<div class="it" onclick="location.hash='${m}'"><span class="ib">${ic(MODS[m].ic)}</span><div class="grow t1">${MODS[m].t}</div>›</div>`).join('')}<div class="it" id="masS"><span class="ib">${ic('out')}</span><div class="grow t1">Salir</div></div></div></div>
    <div class="sm" style="text-align:center">${esc(S.me.nombre)} · ${esc(ROLES[rol()].n)}</div>`;
  $('#masS').onclick = salir;
};

// ---------------------------------------------------------------------
// Datos de ejemplo para el modo de prueba
// ---------------------------------------------------------------------
async function crearEjemplos() {
  const P = r => S.d.perfiles.find(p => p.rol === r);
  const ins = clave => S.d.insumos.find(i => i.clave === clave);
  const o = S.obra; const now = Date.now(); const dia = n => new Date(now - n * 86400000).toISOString();
  const res = P('residente');
  // REQ-0001 dentro de explosión → OC autorizada, recibida y entregada en parte
  const a = ins('TUB_PVCSP16'), b = ins('CABLE_THHW12AWG'), c = ins('CAJA_PVC10X10_TAPA');
  const [r1] = await DB.insert('requisiciones', [{ obra_id: o.id, folio: 'REQ-0001', fecha: dia(6).slice(0, 10), solicitante_id: res.id, solicitante: res.nombre, frente: 'EDIFICIO A · PLANTA BAJA · DEPTOS 1-3', estado: 'en_oc', excede: false, creada: dia(6) }]);
  const ri1 = await DB.insert('req_items', [{ req_id: r1.id, insumo_id: a.id, descripcion: a.descripcion, unidad: a.unidad, cantidad: 60, especificacion: 'TUBO CONDUIT PVC PESADO', excede: false }, { req_id: r1.id, insumo_id: b.id, descripcion: b.descripcion, unidad: b.unidad, cantidad: 300, especificacion: 'CONDUMEX O VIAKON', excede: false }, { req_id: r1.id, insumo_id: c.id, descripcion: c.descripcion, unidad: c.unidad, cantidad: 6, excede: false }]);
  const [oc1] = await DB.insert('ordenes_compra', [{ obra_id: o.id, folio: 'OC-0001', req_id: r1.id, proveedor: 'ELÉCTRICA DEL SURESTE', fecha: dia(5).slice(0, 10), condiciones: 'CRÉDITO 30 DÍAS', estado: 'recibida', excede: false, nivel_requerido: 'gerente', creada_por: P('almacen_encargado').id, autorizada_por: P('gerente').id, autorizada_en: dia(5), creada: dia(5) }]);
  const oi1 = await DB.insert('oc_items', [{ oc_id: oc1.id, req_item_id: ri1[0].id, insumo_id: a.id, descripcion: a.descripcion, unidad: a.unidad, marca: 'DURALÓN', cantidad: 60, precio_unitario: 18.5 }, { oc_id: oc1.id, req_item_id: ri1[1].id, insumo_id: b.id, descripcion: b.descripcion, unidad: b.unidad, marca: 'CONDUMEX', cantidad: 300, precio_unitario: 14.2 }, { oc_id: oc1.id, req_item_id: ri1[2].id, insumo_id: c.id, descripcion: c.descripcion, unidad: c.unidad, marca: 'GENÉRICO', cantidad: 6, precio_unitario: 45 }]);
  const [e1] = await DB.insert('movimientos', [{ obra_id: o.id, tipo: 'entrada', folio: 'ENT-0001', fecha: dia(3).slice(0, 10), oc_id: oc1.id, persona: 'CHOFER PROVEEDOR', remision: 'F-1182', usuario: P('almacen_recepcion').id, creado: dia(3) }]);
  await DB.insert('mov_items', oi1.map(i => ({ mov_id: e1.id, insumo_id: i.insumo_id, oc_item_id: i.id, descripcion: i.descripcion, unidad: i.unidad, cantidad: i.cantidad })));
  const [s1] = await DB.insert('movimientos', [{ obra_id: o.id, tipo: 'salida', folio: 'SAL-0001', fecha: dia(2).slice(0, 10), req_id: r1.id, persona: res.nombre, usuario: P('almacen_recepcion').id, creado: dia(2) }]);
  await DB.insert('mov_items', oi1.map(i => ({ mov_id: s1.id, insumo_id: i.insumo_id, descripcion: i.descripcion, unidad: i.unidad, cantidad: i.insumo_id === b.id ? 250 : i.cantidad })));
  // REQ-0002 se pasa de la explosión → por autorizar
  const d = ins('INTQO2X30');
  const [r2] = await DB.insert('requisiciones', [{ obra_id: o.id, folio: 'REQ-0002', fecha: dia(1).slice(0, 10), solicitante_id: P('supervisor').id, solicitante: P('supervisor').nombre, frente: 'TABLEROS DEPARTAMENTOS', estado: 'por_autorizar', excede: true, creada: dia(1) }]);
  await DB.insert('req_items', [{ req_id: r2.id, insumo_id: d.id, descripcion: d.descripcion, unidad: d.unidad, cantidad: 36, excede: true }]);
  // REQ-0003 dentro → lista para comprar; OC-0002 con precio más alto que el presupuesto → excede, por autorizar del director
  const t = ins('TRAFO_100KVA'), m = ins('MEDIDORES_01');
  const [r3] = await DB.insert('requisiciones', [{ obra_id: o.id, folio: 'REQ-0003', fecha: dia(1).slice(0, 10), solicitante_id: res.id, solicitante: res.nombre, frente: 'SUBESTACIÓN', estado: 'en_oc', excede: false, creada: dia(1) }]);
  const ri3 = await DB.insert('req_items', [{ req_id: r3.id, insumo_id: t.id, descripcion: t.descripcion, unidad: t.unidad, cantidad: 1, especificacion: 'TRANSFORMADOR PEDESTAL 100 KVA 23KV-220/127V', excede: false }, { req_id: r3.id, insumo_id: m.id, descripcion: m.descripcion, unidad: m.unidad, cantidad: 1, excede: false }]);
  const [oc2] = await DB.insert('ordenes_compra', [{ obra_id: o.id, folio: 'OC-0002', req_id: r3.id, proveedor: 'TRANSFORMADORES PENINSULARES', fecha: hoyISO(), condiciones: '50% ANTICIPO', estado: 'por_autorizar', excede: true, nivel_requerido: 'director', creada_por: P('compras').id, creada: dia(0) }]);
  await DB.insert('oc_items', [{ oc_id: oc2.id, req_item_id: ri3[0].id, insumo_id: t.id, descripcion: t.descripcion, unidad: t.unidad, marca: 'PROLEC', cantidad: 1, precio_unitario: 236500, excede_importe: true }]);
  // REQ-0004 nueva, sin OC
  const g = ins('TUB_LIQUID16');
  const [r4] = await DB.insert('requisiciones', [{ obra_id: o.id, folio: 'REQ-0004', fecha: hoyISO(), solicitante_id: res.id, solicitante: res.nombre, frente: 'EDIFICIO A · PLANTA ALTA · A/A', estado: 'pendiente', excede: false, creada: dia(0) }]);
  await DB.insert('req_items', [{ req_id: r4.id, insumo_id: g.id, descripcion: g.descripcion, unidad: g.unidad, cantidad: 20, excede: false }]);
  // Proveedores, OC atrasada, préstamo, mínimos
  await DB.insert('proveedores', [{ nombre: 'ELÉCTRICA DEL SURESTE', rfc: 'ESU120315AB1', contacto: 'Luis Pérez', telefono: '998 123 4567', correo: 'ventas@electricasureste.mx', condiciones: 'CRÉDITO 30 DÍAS', calificacion: 4, activo: true }, { nombre: 'TRANSFORMADORES PENINSULARES', rfc: 'TPE090101XY2', contacto: 'Ana Ruiz', telefono: '999 555 0101', condiciones: '50% ANTICIPO', calificacion: 3, activo: true }, { nombre: 'MATERIALES DEL CARIBE', rfc: 'MCA150707QQ3', contacto: 'Jorge Díaz', telefono: '998 777 8899', condiciones: 'CONTADO', calificacion: 5, activo: true }]);
  const g2 = ins('TUB_LIQUID16'), cj = ins('CAJA_PVC10X10_TAPA');
  const [r5] = await DB.insert('requisiciones', [{ obra_id: o.id, folio: 'REQ-0005', fecha: dia(4).slice(0, 10), solicitante_id: res.id, solicitante: res.nombre, frente: 'EDIFICIO B · PLANTA BAJA', estado: 'en_oc', excede: false, creada: dia(4) }]);
  const ri5 = await DB.insert('req_items', [{ req_id: r5.id, insumo_id: cj.id, descripcion: cj.descripcion, unidad: cj.unidad, cantidad: 10, excede: false }]);
  const [oc3] = await DB.insert('ordenes_compra', [{ obra_id: o.id, folio: 'OC-0003', req_id: r5.id, proveedor: 'MATERIALES DEL CARIBE', fecha: dia(4).slice(0, 10), fecha_entrega: dia(1).slice(0, 10), condiciones: 'CONTADO', estado: 'autorizada', excede: false, nivel_requerido: 'gerente', creada_por: P('compras').id, autorizada_por: P('gerente').id, autorizada_en: dia(4), creada: dia(4) }]);
  await DB.insert('oc_items', [{ oc_id: oc3.id, req_item_id: ri5[0].id, insumo_id: cj.id, descripcion: cj.descripcion, unidad: cj.unidad, marca: 'GENÉRICO', cantidad: 10, precio_unitario: 42 }]);
  const [pr] = await DB.insert('movimientos', [{ obra_id: o.id, tipo: 'prestamo_dado', folio: 'PRE-0001', pase_folio: 'PS-0001', fecha: dia(1).slice(0, 10), empresa: 'INICA', persona: 'CUADRILLA INICA', vehiculo: 'NP300 · YZA-221', chofer: 'MARIO CHAN', destino: 'INICA', usuario: P('almacen_recepcion').id, estado: 'cerrado', creado: dia(1) }]);
  await DB.insert('mov_items', [{ mov_id: pr.id, insumo_id: b.id, descripcion: b.descripcion, unidad: b.unidad, cantidad: 20 }]);
  await DB.insert('minimos', [{ obra_id: o.id, insumo_id: b.id, minimo: 50 }, { obra_id: o.id, insumo_id: a.id, minimo: 20 }]);
  // ----- Personal de ejemplo (nombres inventados) -----
  const NOM = ['JUAN', 'PEDRO', 'LUIS', 'CARLOS', 'JOSÉ', 'MIGUEL', 'RAFAEL', 'FRANCISCO', 'ÁNGEL', 'RAMÓN', 'JEAN', 'PIERRE', 'MANUEL', 'DAVID', 'JORGE', 'ANDRÉS'];
  const APE = ['PÉREZ', 'GARCÍA', 'MARTÍNEZ', 'RODRÍGUEZ', 'SÁNCHEZ', 'REYES', 'JIMÉNEZ', 'BAPTISTE', 'JOSEPH', 'CASTILLO', 'MEDINA', 'SANTOS', 'NÚÑEZ', 'FÉLIX'];
  const OF = ['ELECTRICISTA', 'PLOMERO', 'DUCTERO', 'SOLDADOR', 'AYUDANTE GENERAL']; const CAT = ['OFICIAL 1ª', 'OFICIAL 2ª', 'AYUDANTE 1ª', 'AYUDANTE 2ª'];
  const AJ = ['ELIECER PÉREZ (EJEMPLO)', 'GILBERTO LUIS (EJEMPLO)', 'VERNO BAPTISTE (EJEMPLO)'];
  const rnd = k => (Math.sin(k * 9301 + 49297) * 233280) % 1; const pick = (a, k) => a[Math.floor(Math.abs(rnd(k)) * a.length)];
  const tr = []; for (let k = 0; k < 42; k++) { const nm = `${pick(NOM, k)} ${pick(APE, k + 7)} ${pick(APE, k + 31)}`; tr.push({ no_empleado: String(900 + k), nombre: nm, puesto: pick(OF, k + 3), categoria: pick(CAT, k + 5), ajustero: k < 3 ? null : AJ[k % 3], es_ajustero: false, nacionalidad: k % 13 === 5 ? 'MEX' : k % 4 === 0 ? 'HAI' : 'DOM', empresa: 'I2M', obra_integra: 'TUL-26-001', obra_id: o.id, horario: k % 9 === 0 ? 'nocturno' : 'diurno', estatus: k === 41 ? 'baja' : 'activo', supervisor_id: k % 2 ? P('supervisor').id : P('residente').id, actualizado_integra: dia(2), datos_integra: {} }); }
  tr[0].es_ajustero = true; tr[0].ajustero = AJ[0]; tr[0].nombre = AJ[0].replace(' (EJEMPLO)', ' PÉREZ'); tr[1].es_ajustero = true; tr[1].ajustero = AJ[1]; tr[2].es_ajustero = true; tr[2].ajustero = AJ[2];
  const TR = await DB.insert('trabajadores', tr);
  await DB.insert('trabajadores_priv', TR.map((t, k) => ({ trabajador_id: t.id, doc_tipo: k % 4 === 0 ? 'PA' : 'CE', doc_numero: 'EJEMPLO-' + (1000 + k), salario_diario: t.categoria.startsWith('OFICIAL 1') ? 2500 : t.categoria.startsWith('OFICIAL') ? 1900 : t.categoria.startsWith('AYUDANTE 1') ? 1400 : 1000, complemento: 0 })));
  await DB.insert('trabajadores_banco', TR.filter((t, k) => k % 6 !== 2).map((t, k) => ({ trabajador_id: t.id, tipo_cuenta: 'AHORRO', banco: ['BHD', 'POPULAR', 'RESERVAS', 'BANORTE'][k % 4], cuenta: 'EJ-' + String(4000000 + k * 7919).slice(0, 10), titular: null, cedula_titular: null })));
  const asis = [], hes = []; const hoyD = hoyISO();
  for (let n = 13; n >= 0; n--) { const f = sumDias(hoyD, -n); if (new Date(f + 'T12:00:00').getDay() === 0) continue;
    TR.forEach((t, k) => { if (t.estatus === 'baja') return; const r = Math.abs(rnd(k * 31 + n)); if (r < 0.07) return; const noc = t.horario === 'nocturno';
      const ent = new Date(f + (noc ? 'T18:0' : (k % 7 === 3 ? 'T09:0' : 'T07:5')) + Math.floor(r * 9) + ':00'); const sal = new Date((noc ? sumDias(f, 1) : f) + (noc ? 'T08:0' : (r > 0.8 ? 'T20:1' : 'T18:0')) + Math.floor(r * 9) + ':00');
      const inc = r > 0.07 && r < 0.11; if (n === 0) { asis.push({ obra_id: o.id, trabajador_id: t.id, fecha: f, entrada: ent.toISOString(), origen: 'qr', registrado_por: P('checador').id }); return; }
      asis.push({ obra_id: o.id, trabajador_id: t.id, fecha: f, entrada: ent.toISOString(), salida: inc ? null : sal.toISOString(), origen: 'qr', registrado_por: P('checador').id });
      if ((r > 0.8 || k % 14 === 3) && !inc && !noc) hes.push({ obra_id: o.id, trabajador_id: t.id, fecha: f, horas: 2, motivo: 'COLADO / ENTREGA URGENTE', estado: n > 3 ? 'autorizada' : 'capturada', sin_asistencia: false, capturo: P('supervisor').id, autorizo: n > 3 ? P('residente').id : null }); }); }
  await DB.insert('asistencias', asis);
  const sinA = TR.find((t, k) => k > 3 && t.estatus !== 'baja' && !asis.some(a => a.trabajador_id === t.id && a.fecha === sumDias(hoyD, -2)));
  if (sinA) hes.push({ obra_id: o.id, trabajador_id: sinA.id, fecha: sumDias(hoyD, -2), horas: 3, motivo: 'CAPTURADA SIN ASISTENCIA (EJEMPLO)', estado: 'capturada', sin_asistencia: true, capturo: P('supervisor').id });
  await DB.insert('horas_extras', hes);
  const L = [['requisiciones', r1.id, 'Requisa REQ-0001 creada por ' + res.nombre, 6, res], ['ordenes_compra', oc1.id, 'OC OC-0001 autorizada por ' + P('gerente').nombre, 5, P('gerente')], ['movimientos', e1.id, 'Entrada ENT-0001 de OC-0001 registrada', 3, P('almacen_recepcion')], ['movimientos', s1.id, 'Salida SAL-0001 de REQ-0001 entregada', 2, P('almacen_recepcion')], ['requisiciones', r2.id, 'Requisa REQ-0002 se pasa de la explosión: por autorizar', 1, P('supervisor')], ['ordenes_compra', oc2.id, 'OC OC-0002 enviada a autorización del DIRECTOR (excede)', 0, P('compras')]];
  await DB.insert('bitacora', L.map(([t2, id, det, n, u]) => ({ obra_id: o.id, tabla: t2, registro: id, accion: 'ejemplo', detalle: det, usuario: u.id, fecha: dia(n) })));
}

iniciar();
