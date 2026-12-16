'use strict';
/* ---------- Importar la hoja "Control" (Excel o CSV) ---------- */
const limpio = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/:/g,'').trim();
const singular = v => limpio(v).replace(/s\b/g,''); // "Apuestas" = "Apuesta"
const buscar = (lista, v) => lista.find(x => singular(x) === singular(v));
const aCuenta = v => limpio(v) === 'bn' ? 'Banco de la Nación' : limpio(v) === 'efectivo' ? 'Interbank' : buscar(CUENTAS, v);

function aFecha(v) {
  if (typeof v === 'number') return new Date((Math.floor(v) - 25569) * 86400000).toISOString().slice(0,10); // serie de Excel
  const f = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(String(v).trim()); // día/mes/año
  return f ? `${f[3]}-${f[2].padStart(2,'0')}-${f[1].padStart(2,'0')}` : null;
}
function aMonto(v) {
  if (typeof v === 'number') return Math.round(v*100)/100;
  let t = String(v ?? '').replace(/[^\d.,-]/g,'');
  t = t.lastIndexOf(',') > t.lastIndexOf('.') ? t.replace(/\./g,'').replace(',','.') : t.replace(/,/g,'');
  return Math.round(Number(t)*100)/100;
}

function interpretar(filas) {
  const h = filas.findIndex(f => f.some(c => limpio(c) === 'movimiento'));
  if (h < 0) return null;
  const col = n => filas[h].findIndex(c => limpio(c) === n);
  const tipoCol = col('movimiento');
  const base = {
    ingreso: {detalle: col('detalle ingreso'), categoria: col('categoria ingreso'), metodo: col('metodo ingreso')},
    egreso: {detalle: col('detalle egreso'), categoria: col('categoria egreso'), metodo: col('metodo egreso')}
  };
  base.ingreso.cuenta = base.ingreso.metodo + 1; base.ingreso.monto = base.ingreso.metodo + 2;
  base.egreso.cuenta = col('egreso de'); base.egreso.monto = base.egreso.metodo + 1;
  if (Object.values(base).some(c => Object.values(c).some(i => i < 0))) throw new Error('faltan columnas en la hoja.');

  const validos = [], errores = []; let sinCategoria = 0;
  filas.slice(h+1).forEach((f,i) => {
    const type = limpio(f[tipoCol]), c = base[type];
    if (!c) return; // fila vacía o de totales
    const method = buscar(METODOS, f[c.metodo]) || (limpio(f[c.cuenta]) === 'efectivo' ? 'Efectivo' : null);
    let category = buscar(CATEGORIAS[type], f[c.categoria]);
    if (!category && type === 'egreso' && limpio(f[c.categoria]) === 'ahorro') category = 'Ahorro';
    if (!category) { category = 'Otros'; sinCategoria++; }
    const m = {id: crypto.randomUUID(), type, category, method,
      account: method === 'Efectivo' ? 'Interbank' : aCuenta(f[c.cuenta]),
      account_to: null, date: aFecha(f[tipoCol-1]), amount: aMonto(f[c.monto]),
      detail: String(f[c.detalle] ?? '').trim().slice(0,120),
      ruc_emisor: null, comprobante: null, foto_path: null};
    if (type === 'egreso' && category === 'Ahorro' && m.account !== AHORRO)
      Object.assign(m, {type:'transferencia', account_to: AHORRO, method: null});
    if ((m.method || m.type === 'transferencia') && m.account && m.date && m.amount > 0 && m.detail) validos.push(m);
    else errores.push(h + i + 2); // número de fila en la hoja
  });
  return {validos, errores, sinCategoria};
}

// Omite lo que ya existe (misma fecha, tipo, cuenta y monto), una fila por cada registro
function sinRepetidos(lista, existentes) {
  const clave = m => [m.date, m.type, m.account, centimos(m.amount)].join('|');
  const n = {};
  existentes.forEach(m => n[clave(m)] = (n[clave(m)] || 0) + 1);
  return lista.filter(m => !(n[clave(m)]-- > 0));
}

let pendientes = [];
$('#hoja').addEventListener('change', e => intentar(async () => {
  pendientes = []; $('#confirmar').hidden = true; $('#previa').textContent = 'Leyendo…';
  const archivo = e.target.files[0]; e.target.value = '';
  const libro = XLSX.read(await archivo.arrayBuffer(), {raw: true, codepage: 65001});
  let r = null;
  for (const n of libro.SheetNames) {
    r = interpretar(XLSX.utils.sheet_to_json(libro.Sheets[n], {header:1, raw:true, defval:''}));
    if (r) break;
  }
  if (!r) { $('#previa').textContent = ''; throw new Error('no encontré la columna "Movimiento".'); }
  pendientes = sinRepetidos(r.validos, movs);
  const total = t => soles(pendientes.filter(m => m.type === t).reduce((s,m) => s + centimos(m.amount), 0));
  $('#previa').textContent = `Nuevos: ${pendientes.length}. Ingresos ${total('ingreso')}, egresos ${total('egreso')}. ` +
    `Ya registrados: ${r.validos.length - pendientes.length}. Categoría no reconocida (van a Otros): ${r.sinCategoria}. ` +
    `Filas con error: ${r.errores.length}${r.errores.length ? ' (' + r.errores.slice(0,15).join(', ') + (r.errores.length > 15 ? '…' : '') + ')' : ''}.`;
  $('#confirmar').hidden = !pendientes.length;
}));
$('#confirmar').addEventListener('click', () => intentar(async () => {
  const boton = $('#confirmar'); boton.disabled = true;
  try {
    const paso = db ? 500 : pendientes.length;
    for (let i = 0; i < pendientes.length; i += paso) await guardarMovs(pendientes.slice(i, i+paso));
    $('#previa').textContent = `Importados: ${pendientes.length}. Ajusta los saldos de tus cuentas.`;
    pendientes = []; boton.hidden = true;
  } finally { boton.disabled = false; await cargar(); }
}));
