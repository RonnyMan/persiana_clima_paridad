// GET /api/ciudades?q=valpa → busca ciudades con el geocodificador de Open-Meteo
export async function onRequestGet({ request }) {
  const q = new URL(request.url).searchParams.get("q")?.trim();
  if (!q || q.length < 2) return Response.json([]);

  const params = new URLSearchParams({ name: q, count: "8", language: "es", format: "json" });
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params}`);
  if (!res.ok) return Response.json({ error: "Error al buscar ciudades" }, { status: 502 });

  const data = await res.json();
  const ciudades = (data.results ?? []).map((r) => ({
    nombre: r.name,
    region: r.admin1 ?? "",
    pais: r.country ?? "",
    lat: r.latitude,
    lon: r.longitude,
    tz: r.timezone,
  }));

  return Response.json(ciudades, { headers: { "Cache-Control": "public, max-age=86400" } });
}
