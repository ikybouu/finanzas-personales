const cors = {
  'Access-Control-Allow-Origin': 'https://ikybouu.github.io',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const env = (k: string) => Deno.env.get(k) ?? '';
const responder = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), {status, headers: {...cors, 'Content-Type': 'application/json'}});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', {headers: cors});
  const {id} = await req.json().catch(() => ({}));
  if (!/^[0-9a-f-]{36}$/i.test(id ?? '')) return responder({error: 'solicitud no válida'}, 400);

  // Se lee con el token del usuario: RLS impide ver movimientos ajenos
  const r = await fetch(`${env('SUPABASE_URL')}/rest/v1/movements?id=eq.${id}&select=*`, {headers: {
    Authorization: req.headers.get('Authorization') ?? '', apikey: req.headers.get('apikey') ?? '',
  }});
  const [m] = r.ok ? await r.json() : [];
  if (!m) return responder({error: 'no encontrado'}, 404);

  const datos = [m.type, `S/ ${Number(m.amount).toFixed(2)}`, m.category,
    m.account_to ? `${m.account} a ${m.account_to}` : m.account, m.date.split('-').reverse().join('/')];
  const plantilla = env('WHATSAPP_PLANTILLA');
  const mensaje = plantilla
    ? {type: 'template', template: {name: plantilla, language: {code: 'es'}, components: [
        {type: 'body', parameters: datos.map(text => ({type: 'text', text}))}]}}
    : {type: 'text', text: {body: `✅ Registro guardado\nTipo: ${datos[0]}\nMonto: ${datos[1]}\n` +
        `Categoría: ${datos[2]}\nCuenta: ${datos[3]}\nFecha: ${datos[4]}\nDetalle: ${m.detail}`}};

  const envio = await fetch(`https://graph.facebook.com/v23.0/${env('WHATSAPP_PHONE_ID')}/messages`, {
    method: 'POST',
    headers: {Authorization: `Bearer ${env('WHATSAPP_TOKEN')}`, 'Content-Type': 'application/json'},
    body: JSON.stringify({messaging_product: 'whatsapp', to: env('WHATSAPP_DESTINO'), ...mensaje}),
  });
  if (!envio.ok) {
    console.error(envio.status, await envio.text());
    return responder({error: 'WhatsApp rechazó el envío'}, 502);
  }
  return responder({ok: true});
});
