'use strict';
/* ---------- Administrar tarjetas y categorías que cuentan ---------- */
async function guardarCuentas(lista) {
  if (db) return ok(await db.from('accounts').upsert(lista, {onConflict:'user_id,name'}));
  local.guardar('cuentas', [...cuentas.filter(c => !lista.some(x => x.name === c.name)), ...lista]);
}
async function guardarExcluida(category, excluded) {
  if (db) return ok(await db.from('budgets').upsert({category, excluded}, {onConflict:'user_id,category'}));
  local.guardar('excluidas', excluded ? [...new Set([...excluidas, category])] : [...excluidas].filter(c => c !== category));
}
function pintarGestion() {
  const caja = (c, campo, texto, fijo) =>
    `<label class="check"><input type="checkbox" data-campo="${campo}" ${c[campo] ? 'checked' : ''} ${fijo ? 'disabled' : ''}>${texto}</label>`;
  const activas = cuentas.filter(c => c.active);
  $('#gestion').innerHTML = activas.map((c,i) => `<li data-nombre="${esc(c.name)}"><b>${esc(c.name)}</b>
    <span><button data-mover="-1" ${i ? '' : 'disabled'} aria-label="Subir">↑</button>
    <button data-mover="1" ${i < activas.length-1 ? '' : 'disabled'} aria-label="Bajar">↓</button>
    ${c.name === EFECTIVO || c.name === AHORRO ? '' : '<button data-quitar>Quitar</button>'}</span>
    ${caja(c,'for_income','Ingreso', c.name === EFECTIVO)}${caja(c,'for_expense','Egreso', c.name === EFECTIVO)}
    ${caja(c,'available','Disponible para gastar', c.name === AHORRO)}
    <label>Saldo real<input type="number" step="0.01" data-saldo value="${(saldo(c.name)/100).toFixed(2)}"></label></li>`).join('');
}
const cambiar = fn => intentar(async () => { await fn(); await cargar(); limpiar(); });

$('#gestion').addEventListener('change', e => cambiar(async () => {
  const c = cuentas.find(x => x.name === e.target.closest('li').dataset.nombre);
  if (e.target.dataset.campo) return guardarCuentas([{...c, [e.target.dataset.campo]: e.target.checked}]);
  if (e.target.value !== '') await guardarSaldo(c.name, (centimos(e.target.value) - neto(c.name, movs)) / 100);
}));
$('#gestion').addEventListener('click', e => {
  const boton = e.target.closest('button');
  if (!boton) return;
  const nombre = boton.closest('li').dataset.nombre;
  const activas = cuentas.filter(c => c.active);
  const i = activas.findIndex(c => c.name === nombre);
  cambiar(async () => {
    if (boton.hasAttribute('data-quitar')) return guardarCuentas([{...activas[i], active:false}]); // se conserva el historial
    const j = i + Number(boton.dataset.mover);
    [activas[i], activas[j]] = [activas[j], activas[i]];
    await guardarCuentas(activas.map((c,position) => ({...c, position})));
  });
});
$('#nueva').addEventListener('submit', e => {
  e.preventDefault();
  const name = e.target.nombre.value.trim();
  if (!name) return;
  cambiar(async () => {
    const existente = cuentas.find(c => c.name.toLowerCase() === name.toLowerCase());
    if (existente?.active) throw new Error('esa tarjeta ya existe.');
    await guardarCuentas([{name: existente?.name || name, for_income:true, for_expense:true, available:true, active:true, position: cuentas.length}]);
    e.target.reset();
  });
});
