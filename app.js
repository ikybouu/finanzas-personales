'use strict';
const CATEGORIAS = {
  ingreso: ['Depósitos','Nivelación','Trabajo','Otros'],
  transferencia: ['Entre cuentas','Ahorro','Retiro de ahorro'],
  egreso: ['Accesorio','Apuesta','Cocina y víveres','Comida chatarra','Comida fuera de casa','Habitación','Entretenimiento y ocio','Gimnasio','Higiene y salud','Limpieza','Materiales y libros','Movilidad extra','Operaciones bancarias','Regalo','Ropa','Salidas o encuentros','Suscripciones','Transporte','Otros']
};
const CUENTAS = ['BBVA','BCP Personal','BCP Fijos','Interbank','Banco de la Nación'];
const METODOS = ['Banca móvil','Efectivo','Tarjeta'];
const COLORES = ['#d9603b','#e9a23b','#c9b79c','#8f9e6b','#5f9ea0','#7d86c4','#b56b9a','#a3452c','#776e66','#f0c9a0'];

const $ = s => document.querySelector(s);
const soles = c => new Intl.NumberFormat('es-PE',{style:'currency',currency:'PEN'}).format(c/100);
const centimos = n => Math.round(Number(n)*100);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const hoy = () => new Date().toLocaleDateString('sv'); // fecha local, no UTC
const color = i => COLORES[i % COLORES.length];

const db = CONFIG.url ? supabase.createClient(CONFIG.url, CONFIG.key) : null;
let movs = [], presupuestos = {}, iniciales = {}, boleta = {}, editando = null;

/* ---------- Datos: Supabase o demo local ---------- */
const local = {
  leer: k => JSON.parse(localStorage.getItem(k) || 'null'),
  guardar: (k,v) => localStorage.setItem(k, JSON.stringify(v))
};
const ok = ({data,error}) => { if (error) throw error; return data; };

async function cargar() {
  if (!db) {
    movs = local.leer('movs') || [];
    presupuestos = local.leer('presu') || {};
    iniciales = local.leer('saldos') || {};
  } else {
    movs = [];
    for (let i = 0; ; i += 1000) { // Supabase limita las filas por consulta
      const lote = ok(await db.from('movements').select('*').order('date',{ascending:false}).order('id').range(i, i+999));
      movs.push(...lote);
      if (lote.length < 1000) break;
    }
    presupuestos = Object.fromEntries(ok(await db.from('budgets').select('*')).map(b => [b.category, b.amount]));
    iniciales = Object.fromEntries(ok(await db.from('balances').select('*')).map(b => [b.account, b.amount]));
  }
  pintar();
}
async function guardarMovs(lista) { // un solo upsert: atómico
  if (db) return ok(await db.from('movements').upsert(lista));
  local.guardar('movs', [...lista, ...movs.filter(x => !lista.some(y => y.id === x.id))]);
}
async function guardarSaldo(account, amount) {
  if (db) return ok(await db.from('balances').upsert({account, amount}, {onConflict:'user_id,account'}));
  local.guardar('saldos', {...iniciales, [account]: amount});
}
async function borrarMov(id) {
  if (db) {
    const foto = movs.find(x => x.id === id)?.foto_path;
    ok(await db.from('movements').delete().eq('id', id));
    if (foto) ok(await db.storage.from('boletas').remove([foto]));
    return;
  }
  local.guardar('movs', movs.filter(x => x.id !== id));
}
async function guardarPresu(category, amount) {
  if (db) return ok(await db.from('budgets').upsert({category, amount}, {onConflict:'user_id,category'}));
  local.guardar('presu', {...presupuestos, [category]: amount});
}
async function intentar(fn) {
  try { $('#aviso').textContent = ''; await fn(); }
  catch (e) { $('#aviso').textContent = 'No se pudo completar: ' + e.message; }
}

/* ---------- Formulario ---------- */
const form = $('#mov');
const opciones = l => l.map(o => `<option>${o}</option>`).join('');
function ajustarForm() {
  const t = form.type.value, esT = t === 'transferencia';
  form.category.innerHTML = opciones(CATEGORIAS[t]);
  form.method.innerHTML = opciones(METODOS);
  form.account.innerHTML = opciones(CUENTAS);
  form.account_to.innerHTML = opciones(CUENTAS);
  form.account_to.selectedIndex = 1;
  form.method.parentElement.hidden = esT;
  $('#boleta').hidden = t !== 'egreso';
  $('#destino').hidden = !esT;
  $('#comision').hidden = !esT || !!editando;
}
function reglaEfectivo() { // el efectivo vive dentro de Interbank
  const efectivo = form.type.value !== 'transferencia' && form.method.value === 'Efectivo';
  if (efectivo) form.account.value = 'Interbank';
  form.account.disabled = efectivo;
}
function limpiar() {
  boleta = {}; $('#qr-info').textContent = '';
  editando = null; form.reset(); ajustarForm(); reglaEfectivo();
  form.date.value = hoy(); $('#guardar').textContent = 'Agregar';
}
form.addEventListener('change', e => {
  if (e.target.name === 'type') ajustarForm();
  reglaEfectivo();
});
form.addEventListener('submit', e => {
  e.preventDefault();
  const boton = $('#guardar'); boton.disabled = true; // evita doble registro
  intentar(async () => {
    const t = form.type.value, esT = t === 'transferencia';
    if (esT && form.account.value === form.account_to.value) throw new Error('elige cuentas distintas.');
    const m = {
      id: editando || crypto.randomUUID(), type: t, detail: form.detail.value.trim(),
      category: form.category.value, method: esT ? null : form.method.value, account: form.account.value,
      account_to: esT ? form.account_to.value : null, date: form.date.value, amount: Number(form.amount.value)
    };
    const previo = movs.find(x => x.id === editando) || {};
    const datos = t === 'egreso' ? {...previo, ...boleta} : {};
    for (const k of ['ruc_emisor','comprobante','foto_path']) m[k] = datos[k] ?? null;
    const foto = t === 'egreso' && form.foto.files[0];
    if (foto) m.foto_path = await subirFoto(foto, m.id);
    const lista = [m], fee = Number(form.fee.value);
    if (esT && !editando && fee > 0) lista.push({...m, id: crypto.randomUUID(), type:'egreso', category:'Operaciones bancarias',
      method:'Banca móvil', account_to: null, ruc_emisor: null, comprobante: null, foto_path: null, detail: ('Comisión: ' + m.detail).slice(0,120), amount: fee});
    await guardarMovs(lista);
    const esNuevo = !editando;
    $('#mes').value = form.date.value.slice(0,7);
    limpiar(); await cargar();
    if (db && esNuevo) notificar(m.id); // no bloquea el registro
  }).finally(() => boton.disabled = false);
});

async function notificar(id) {
  const {error} = await db.functions.invoke('notificar-whatsapp', {body: {id}});
  $('#aviso').textContent = error ? 'Registrado, pero no se envió el WhatsApp.' : 'Registrado. Confirmación enviada a WhatsApp.';
}

/* ---------- Dashboard ---------- */
const suma = (l, t) => l.filter(m => m.type === t).reduce((s,m) => s + centimos(m.amount), 0);

const ahorro = l => l.filter(m => m.type === 'transferencia').reduce((s,m) =>
  s + centimos(m.amount) * ({'Ahorro':1,'Retiro de ahorro':-1}[m.category] || 0), 0);
const neto = c => movs.reduce((s,m) => {
  const v = centimos(m.amount);
  if (m.account === c) s += m.type === 'ingreso' ? v : -v;
  if (m.account_to === c) s += v;
  return s;
}, 0);

function pintar() {
  const mes = $('#mes').value;
  const delMes = movs.filter(m => m.date.startsWith(mes)).sort((a,b) => b.date.localeCompare(a.date));
  const ing = suma(delMes,'ingreso'), egr = suma(delMes,'egreso');
  $('#ing').textContent = soles(ing); $('#egr').textContent = soles(egr); const aho = ahorro(delMes);
  $('#aho').textContent = soles(aho); $('#rest').textContent = soles(ing-egr-aho);

  const gasto = {};
  delMes.filter(m => m.type === 'egreso').forEach(m => gasto[m.category] = (gasto[m.category]||0) + centimos(m.amount));
  let acum = 0;
  const partes = Object.entries(gasto).sort((a,b) => b[1]-a[1]).map(([cat,v],i) => {
    const desde = acum; acum += v/egr*100;
    return {cat, pct: v/egr*100, tramo: `${color(i)} ${desde}% ${acum}%`, c: color(i)};
  });
  $('#dona').style.background = partes.length ? `conic-gradient(${partes.map(p => p.tramo)})` : 'var(--borde)';
  $('#leyenda').innerHTML = partes.map(p => `<li><i style="background:${p.c}"></i><span style="flex:1">${esc(p.cat)}</span>${p.pct.toFixed(1)}%</li>`).join('') || '<li>Sin egresos este mes</li>';

  const [a, n] = mes.split('-').map(Number);
  const meses = [5,4,3,2,1,0].map(d => new Date(a, n-1-d, 1)).map(f => ({
    nombre: f.toLocaleDateString('es-PE',{month:'short'}),
    total: suma(movs.filter(m => m.date.startsWith(f.toLocaleDateString('sv').slice(0,7))), 'egreso')
  }));
  const max = Math.max(1, ...meses.map(m => m.total));
  $('#barras').innerHTML = meses.map(m => `<div title="${soles(m.total)}">${Math.round(m.total/100)}<span style="height:${m.total/max*90}px"></span>${m.nombre}</div>`).join('');

  $('#presu').innerHTML = ['Ahorro', ...CATEGORIAS.egreso].map(cat => {
    const meta = cat === 'Ahorro', g = meta ? aho : gasto[cat] || 0, tope = centimos(presupuestos[cat] || 0);
    return `<div class="${!meta && tope && g > tope ? 'pasado' : ''}"><label>${meta ? 'Meta de ahorro' : cat}<input type="number" min="0" step="0.01" data-cat="${cat}" value="${presupuestos[cat] || ''}" placeholder="Sin límite"></label>
      <progress max="${tope || 1}" value="${tope ? Math.max(0, Math.min(g,tope)) : 0}"></progress>
      <small>${soles(g)}${tope ? `, ${Math.round(g/tope*100)}%` : ''}</small></div>`;
  }).join('');

  const saldos = CUENTAS.map(c => [c, centimos(iniciales[c] || 0) + neto(c)]);
  $('#saldos').innerHTML = saldos.map(([c,v]) => `<li>${c}<input type="number" step="0.01" data-cuenta="${c}" value="${(v/100).toFixed(2)}" aria-label="Saldo de ${c}"></li>`).join('')
    + `<li>Total<b>${soles(saldos.reduce((s,x) => s + x[1], 0))}</b></li>`;

  $('#lista').innerHTML = delMes.map(m => `<li>
    <span>${esc(m.category)}<small>${m.type === 'transferencia' ? esc(m.account + ' → ' + m.account_to) + ', ' : ''}${esc(m.date.split('-').reverse().join('/'))}, ${esc(m.detail)}</small></span>
    <b>${({ingreso:'+', egreso:'−', transferencia:'⇄'})[m.type]} ${soles(centimos(m.amount))}</b>
    ${m.foto_path ? `<button data-foto="${esc(m.id)}" aria-label="Ver boleta">📎</button>` : ''}<button data-editar="${esc(m.id)}" aria-label="Editar">✎</button><button data-borrar="${esc(m.id)}" aria-label="Eliminar">✕</button></li>`).join('') || '<li>Registra tu primer movimiento</li>';
}

$('#presu').addEventListener('change', e => intentar(async () => {
  await guardarPresu(e.target.dataset.cat, Number(e.target.value)); await cargar();
}));
$('#lista').addEventListener('click', e => {
  const {editar, borrar} = e.target.dataset;
  if (borrar) {
    if (e.target.textContent === '✕') { e.target.textContent = '¿Borrar?'; return; }
    intentar(async () => { await borrarMov(borrar); await cargar(); });
  }
  if (editar) {
    const m = movs.find(x => x.id === editar);
    editando = m.id; form.type.value = m.type; ajustarForm();
    ['detail','category','method','account','account_to','date','amount'].forEach(k => { if (m[k]) form[k].value = m[k]; });
    reglaEfectivo(); $('#guardar').textContent = 'Guardar cambios'; form.scrollIntoView();
  }
});
$('#mes').addEventListener('change', pintar);

$('#saldos').addEventListener('change', e => intentar(async () => {
  const c = e.target.dataset.cuenta;
  if (e.target.value !== '') await guardarSaldo(c, (centimos(e.target.value) - neto(c)) / 100);
  await cargar();
}));

/* ---------- Respaldo ---------- */
$('#exportar').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify({movs, presupuestos, iniciales})], {type:'application/json'}));
  Object.assign(document.createElement('a'), {href: url, download: `finanzas-${hoy()}.json`}).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$('#importar').addEventListener('change', e => intentar(async () => {
  const d = JSON.parse(await e.target.files[0].text());
  const campos = ['id','type','detail','category','method','account','account_to','date','amount','ruc_emisor','comprobante','foto_path'];
  const lista = d.movs.map(m => Object.fromEntries(campos.map(k => [k, m[k] ?? null])));
  if (lista.length) await guardarMovs(lista);
  await cargar();
  for (const [k,v] of Object.entries(d.presupuestos || {})) { await guardarPresu(k, v); presupuestos[k] = v; }
  for (const [k,v] of Object.entries(d.iniciales || {})) { await guardarSaldo(k, v); iniciales[k] = v; }
  e.target.value = ''; await cargar();
}));

/* ---------- Sesión ---------- */
async function mostrar(sesion) {
  const dentro = !db || !!sesion;
  $('#app').hidden = !dentro; $('#login').hidden = dentro; $('#salir').hidden = !db || !dentro;
  if (dentro) await intentar(cargar);
}
$('#login').addEventListener('submit', e => {
  e.preventDefault();
  intentar(async () => {
    const data = ok(await db.auth.signInWithPassword(Object.fromEntries(new FormData(e.target))));
    e.target.reset(); await mostrar(data.session);
  });
});
$('#salir').addEventListener('click', async () => { await db.auth.signOut(); location.reload(); });

$('#mes').value = hoy().slice(0,7);
$('#modo').textContent = db ? '' : 'Modo demo';
limpiar();
if (db) db.auth.getSession().then(({data}) => mostrar(data.session)); else mostrar();
