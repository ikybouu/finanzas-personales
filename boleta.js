'use strict';
/* ---------- QR de comprobante SUNAT ---------- */
// RUC|tipo|serie|número|IGV|total|fecha|tipoDocCliente|numDocCliente|...
function leerQR(texto) {
  const c = texto.split('|').map(x => x.trim());
  const [ruc, tipo, serie, numero, , total, fecha] = c;
  const f = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha) || /^(\d{2})[\/-](\d{2})[\/-](\d{4})$/.exec(fecha);
  const monto = Number(total);
  if (c.length < 7 || !/^\d{11}$/.test(ruc) || !['01','03','1','3','12'].includes(tipo) || !(monto > 0) || !f)
    throw new Error('el QR no es de una boleta o factura reconocida.');
  return {ruc, comprobante: `${tipo.padStart(2,'0')}-${serie}-${Number(numero)}`, monto,
    fecha: f[1].length === 4 ? `${f[1]}-${f[2]}-${f[3]}` : `${f[3]}-${f[2]}-${f[1]}`};
}

function aplicarQR(texto) {
  const q = leerQR(texto);
  if (movs.some(m => m.id !== editando && m.ruc_emisor === q.ruc && m.comprobante === q.comprobante))
    throw new Error('esta boleta ya fue registrada.');
  boleta = {ruc_emisor: q.ruc, comprobante: q.comprobante};
  form.amount.value = q.monto.toFixed(2);
  form.date.value = q.fecha;
  const previo = movs.find(m => m.ruc_emisor === q.ruc); // movs viene ordenado por fecha
  if (previo) {
    ['category','method','account','detail'].forEach(k => form[k].value = previo[k]);
    reglaEfectivo();
  } else form.detail.value = `Compra RUC ${q.ruc}`;
  $('#qr-info').textContent = `Leído ${q.comprobante}. Revisa categoría y cuenta, luego pulsa Agregar.`;
}

/* ---------- Cámara ---------- */
let camara = null;
async function cerrarCamara() {
  const c = camara; camara = null;
  $('#visor').hidden = true;
  if (c?.isScanning) await c.stop();
}
$('#escanear').addEventListener('click', () => intentar(async () => {
  if (camara) return;
  $('#visor').hidden = false;
  camara = new Html5Qrcode('lector');
  try {
    await camara.start({facingMode:'environment'}, {fps:10, qrbox:220}, texto => {
      if (!camara) return; // ya se procesó
      cerrarCamara();
      intentar(async () => aplicarQR(texto));
    });
  } catch (e) { await cerrarCamara(); throw new Error('sin acceso a la cámara (' + e + ').'); }
}));
$('#cerrar').addEventListener('click', () => intentar(cerrarCamara));

/* ---------- Foto ---------- */
form.foto.addEventListener('change', () => intentar(async () => {
  const archivo = form.foto.files[0];
  if (!archivo) return;
  let texto;
  try { texto = await new Html5Qrcode('lector-foto').scanFile(archivo, false); }
  catch { $('#qr-info').textContent = 'Sin QR legible: completa los datos a mano.'; return; }
  aplicarQR(texto);
}));

// Reduce el peso y, al redibujar, elimina metadatos como la ubicación GPS
async function comprimir(archivo) {
  const img = await createImageBitmap(archivo);
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const lienzo = Object.assign(document.createElement('canvas'), {width: img.width*k, height: img.height*k});
  lienzo.getContext('2d').drawImage(img, 0, 0, lienzo.width, lienzo.height);
  return new Promise((si, no) => lienzo.toBlob(b => b ? si(b) : no(new Error('imagen no válida.')), 'image/jpeg', 0.8));
}
async function subirFoto(archivo, id) {
  if (!db) throw new Error('las fotos requieren iniciar sesión.');
  const {user} = ok(await db.auth.getSession()).session;
  const ruta = `${user.id}/${id}.jpg`;
  ok(await db.storage.from('boletas').upload(ruta, await comprimir(archivo), {upsert:true, contentType:'image/jpeg'}));
  return ruta;
}
$('#lista').addEventListener('click', e => {
  const m = movs.find(x => x.id === e.target.dataset.foto);
  if (!m) return;
  const ventana = window.open(''); // antes del await, para que el móvil no la bloquee
  intentar(async () => {
    const {signedUrl} = ok(await db.storage.from('boletas').createSignedUrl(m.foto_path, 60));
    if (ventana) { ventana.opener = null; ventana.location = signedUrl; } else location.href = signedUrl;
  });
});
