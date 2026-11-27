// GET /api/persiana → datos para la persiana (clima + indicadores + notas), leídos desde KV
export async function onRequestGet({ env }) {
  const [clima, indicadores, notas] = await Promise.all([
    env.PERSIANA.get("clima", "json"),
    env.PERSIANA.get("indicadores", "json"),
    env.PERSIANA.get("notas", "json"),
  ]);

  return Response.json(
    { clima, indicadores, notas: notas ?? [] },
    { headers: { "Cache-Control": "public, max-age=60" } }
  );
}
