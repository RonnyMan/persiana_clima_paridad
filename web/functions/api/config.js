// GET  /api/config → ciudad y notas actuales
// POST /api/config → guarda ciudad y/o notas y pide al agente actualizar el clima
//   Body: { "ciudad": { nombre, lat, lon, tz }, "notas": ["..."] }
//   - Cambiar la CIUDAD no requiere clave (máx. un cambio cada 30 s).
//   - Cambiar las NOTAS sí requiere el header x-admin-key.
//   Para volver a exigir clave en la ciudad: CIUDAD_REQUIERE_CLAVE = true

const CIUDAD_REQUIERE_CLAVE = false;
const PAUSA_ENTRE_CAMBIOS_MS = 30_000;

export async function onRequestGet({ env }) {
  const [config, notas] = await Promise.all([
    env.PERSIANA.get("config", "json"),
    env.PERSIANA.get("notas", "json"),
  ]);
  return Response.json({ ciudad: config?.ciudad ?? null, notas: notas ?? [] });
}

function validarCiudad(c) {
  if (!c || typeof c !== "object") return null;
  const lat = Number(c.lat);
  const lon = Number(c.lon);
  const nombre = String(c.nombre ?? "").trim().slice(0, 80);
  const tz = String(c.tz ?? "").trim();
  if (!nombre || !tz || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) return null;
  try {
    new Intl.DateTimeFormat("es", { timeZone: tz }); // valida la zona horaria
  } catch {
    return null;
  }
  return { nombre, lat, lon, tz };
}

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "JSON inválido" }, { status: 400 });
  }

  const claveOk = Boolean(env.ADMIN_KEY) && request.headers.get("x-admin-key") === env.ADMIN_KEY;
  const necesitaClave = body.notas !== undefined || (body.ciudad !== undefined && CIUDAD_REQUIERE_CLAVE);
  if (necesitaClave && !claveOk) {
    return Response.json({ error: "Clave incorrecta" }, { status: 401 });
  }

  const resultado = { ok: true };

  if (body.notas !== undefined) {
    if (!Array.isArray(body.notas)) {
      return Response.json({ error: "notas debe ser una lista" }, { status: 400 });
    }
    const notas = body.notas.map((n) => String(n).trim()).filter(Boolean).slice(0, 10);
    await env.PERSIANA.put("notas", JSON.stringify(notas));
    resultado.notas = notas;
  }

  if (body.ciudad !== undefined) {
    const ciudad = validarCiudad(body.ciudad);
    if (!ciudad) return Response.json({ error: "Ciudad inválida" }, { status: 400 });

    // Pausa mínima entre cambios sin clave, para evitar abusos
    const anterior = await env.PERSIANA.get("config", "json");
    const espera = (anterior?.cambiadoEn ?? 0) + PAUSA_ENTRE_CAMBIOS_MS - Date.now();
    if (!claveOk && espera > 0) {
      return Response.json(
        { error: `Espera ${Math.ceil(espera / 1000)} s antes de cambiar la ciudad otra vez.` },
        { status: 429 }
      );
    }

    await env.PERSIANA.put("config", JSON.stringify({ ciudad, cambiadoEn: Date.now() }));
    resultado.ciudad = ciudad;

    // Pide al agente que actualice el clima ahora (Service Binding → Worker agente-clima)
    if (env.AGENTE) {
      const r = await env.AGENTE.fetch("https://agente/actualizar", {
        method: "POST",
        headers: { "x-admin-key": env.ADMIN_KEY },
      });
      resultado.climaActualizado = r.ok;
      if (r.ok) resultado.clima = await r.json();
    } else {
      resultado.climaActualizado = false;
    }
  }

  return Response.json(resultado);
}
