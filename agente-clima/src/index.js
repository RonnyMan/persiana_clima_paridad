/**
 * Agente del clima — Cloudflare Worker con Cron Trigger.
 *
 * Cada 30 minutos (ver wrangler.toml) consulta Open-Meteo (clima) y
 * mindicador.cl (dólar, UF, UTM) y guarda los resultados en KV bajo las
 * claves "clima" e "indicadores".
 * La página (Pages Function /api/persiana) solo lee ese valor.
 */

// Códigos WMO que usa Open-Meteo → texto e ícono
const WMO = {
  0: ["Despejado", "☀️"],
  1: ["Mayormente despejado", "🌤️"],
  2: ["Parcialmente nublado", "⛅"],
  3: ["Nublado", "☁️"],
  45: ["Niebla", "🌫️"],
  48: ["Niebla con escarcha", "🌫️"],
  51: ["Llovizna débil", "🌦️"],
  53: ["Llovizna", "🌦️"],
  55: ["Llovizna intensa", "🌧️"],
  56: ["Llovizna helada", "🌧️"],
  57: ["Llovizna helada intensa", "🌧️"],
  61: ["Lluvia débil", "🌦️"],
  63: ["Lluvia", "🌧️"],
  65: ["Lluvia intensa", "🌧️"],
  66: ["Lluvia helada", "🌧️"],
  67: ["Lluvia helada intensa", "🌧️"],
  71: ["Nevada débil", "🌨️"],
  73: ["Nevada", "🌨️"],
  75: ["Nevada intensa", "❄️"],
  77: ["Granizo fino", "🌨️"],
  80: ["Chubascos débiles", "🌦️"],
  81: ["Chubascos", "🌧️"],
  82: ["Chubascos fuertes", "⛈️"],
  85: ["Chubascos de nieve", "🌨️"],
  86: ["Chubascos de nieve fuertes", "❄️"],
  95: ["Tormenta", "⛈️"],
  96: ["Tormenta con granizo", "⛈️"],
  99: ["Tormenta fuerte con granizo", "⛈️"],
};

// Ubicación: la elegida en /admin (KV "config") o, si no hay, la de wrangler.toml
async function leerUbicacion(env) {
  const config = await env.PERSIANA.get("config", "json");
  if (config?.ciudad) return config.ciudad;
  return { nombre: env.CIUDAD, lat: env.LAT, lon: env.LON, tz: env.TZ };
}

export async function obtenerClima(u) {
  const params = new URLSearchParams({
    latitude: String(u.lat),
    longitude: String(u.lon),
    timezone: u.tz,
    forecast_days: "1",
    current:
      "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day",
    daily: "temperature_2m_max,temperature_2m_min,precipitation_probability_max",
  });

  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
  if (!res.ok) throw new Error(`Open-Meteo respondió ${res.status}`);
  const d = await res.json();

  const c = d.current;
  const [descripcion, icono] = WMO[c.weather_code] ?? ["Sin datos", "❔"];

  return {
    ciudad: u.nombre,
    zonaHoraria: u.tz,
    temperatura: Math.round(c.temperature_2m),
    sensacion: Math.round(c.apparent_temperature),
    humedad: c.relative_humidity_2m,
    viento: Math.round(c.wind_speed_10m),
    descripcion,
    icono: c.is_day === 0 && c.weather_code <= 1 ? "🌙" : icono,
    maxima: Math.round(d.daily.temperature_2m_max[0]),
    minima: Math.round(d.daily.temperature_2m_min[0]),
    probLluvia: d.daily.precipitation_probability_max?.[0] ?? null,
    actualizado: new Date().toISOString(),
  };
}

// Indicadores económicos de Chile (mindicador.cl → Banco Central / SII)
export async function obtenerIndicadores() {
  const res = await fetch("https://mindicador.cl/api", {
    headers: { "User-Agent": "persiana-clima/1.0" },
  });
  if (!res.ok) throw new Error(`mindicador.cl respondió ${res.status}`);
  const d = await res.json();

  const tomar = (codigo, nombre) =>
    d[codigo]?.valor != null ? { nombre, valor: d[codigo].valor, fecha: d[codigo].fecha } : null;

  const indicadores = {
    dolar: tomar("dolar", "Dólar"),
    uf: tomar("uf", "UF"),
    utm: tomar("utm", "UTM"),
    actualizado: new Date().toISOString(),
  };
  if (!indicadores.dolar && !indicadores.uf && !indicadores.utm) {
    throw new Error("mindicador.cl no devolvió valores");
  }
  return indicadores;
}

// Actualiza clima e indicadores por separado: si una fuente falla, la otra se guarda igual
async function actualizar(env) {
  const [clima, indicadores] = await Promise.allSettled([
    obtenerClima(await leerUbicacion(env)),
    obtenerIndicadores(),
  ]);

  if (clima.status === "fulfilled") {
    await env.PERSIANA.put("clima", JSON.stringify(clima.value));
  } else {
    console.error("[agente] clima:", clima.reason?.message);
  }
  if (indicadores.status === "fulfilled") {
    await env.PERSIANA.put("indicadores", JSON.stringify(indicadores.value));
  } else {
    console.error("[agente] indicadores:", indicadores.reason?.message);
  }

  if (clima.status === "rejected") throw clima.reason;
  return clima.value;
}

export default {
  // Ejecución automática (cron)
  async scheduled(event, env, ctx) {
    ctx.waitUntil(actualizar(env));
  },

  // GET  /           → muestra el último clima guardado
  // POST /actualizar → fuerza una actualización (requiere header x-admin-key)
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "POST" && url.pathname === "/actualizar") {
      if (!env.ADMIN_KEY || request.headers.get("x-admin-key") !== env.ADMIN_KEY) {
        return Response.json({ error: "No autorizado" }, { status: 401 });
      }
      try {
        return Response.json(await actualizar(env));
      } catch (e) {
        return Response.json({ error: e.message }, { status: 502 });
      }
    }

    const guardado = await env.PERSIANA.get("clima", "json");
    return Response.json(guardado ?? { mensaje: "Aún no hay datos. Espera al primer cron." });
  },
};
