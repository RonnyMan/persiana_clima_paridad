import { useEffect, useRef, useState } from "react";
import "./Persiana.css";

const ZONA_POR_DEFECTO = "America/Santiago";

// Datos de ejemplo para `npm run dev` (Vite no ejecuta las Pages Functions)
const DEMO = {
  clima: {
    ciudad: "Santiago (demo)",
    zonaHoraria: ZONA_POR_DEFECTO,
    temperatura: 27,
    sensacion: 28,
    humedad: 35,
    viento: 12,
    descripcion: "Despejado",
    icono: "☀️",
    maxima: 30,
    minima: 13,
    probLluvia: 0,
    actualizado: new Date().toISOString(),
  },
  indicadores: {
    dolar: { nombre: "Dólar", valor: 935.4, fecha: new Date().toISOString() },
    uf: { nombre: "UF", valor: 40950.12, fecha: new Date().toISOString() },
    utm: { nombre: "UTM", valor: 71800, fecha: new Date().toISOString() },
    actualizado: new Date().toISOString(),
  },
  notas: ["Esta es una nota de ejemplo.", "Edítalas en /admin."],
};

const pesos = (v, decimales) =>
  new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  }).format(v);

const fechaCorta = (iso) =>
  new Date(iso).toLocaleDateString("es-CL", { timeZone: "UTC", day: "numeric", month: "short" });

function useReloj(zona, activo) {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    if (!activo) return;
    setAhora(new Date());
    const id = setInterval(() => setAhora(new Date()), 1000);
    return () => clearInterval(id);
  }, [activo]);

  return {
    hora: ahora.toLocaleTimeString("es-CL", { timeZone: zona, hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    fecha: ahora.toLocaleDateString("es-CL", { timeZone: zona, weekday: "long", day: "numeric", month: "long" }),
  };
}

function haceCuanto(iso) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "recién";
  if (min < 60) return `hace ${min} min`;
  return `hace ${Math.round(min / 60)} h`;
}

export default function Persiana({ trigger, endpoint = "/api/persiana" }) {
  const [abierta, setAbierta] = useState(false);
  const [datos, setDatos] = useState(null);
  const [estado, setEstado] = useState("inicial"); // inicial | cargando | listo | error
  const ref = useRef(null);

  const zona = datos?.clima?.zonaHoraria ?? ZONA_POR_DEFECTO;
  const { hora, fecha } = useReloj(zona, abierta);

  // Carga los datos la primera vez que se abre
  useEffect(() => {
    if (!abierta || estado !== "inicial") return;
    setEstado("cargando");
    fetch(endpoint)
      .then((r) => {
        if (!r.ok) throw new Error(r.status);
        return r.json();
      })
      .then((d) => {
        setDatos(d);
        setEstado("listo");
      })
      .catch(() => {
        if (import.meta.env.DEV) {
          setDatos(DEMO);
          setEstado("listo");
        } else {
          setEstado("error");
        }
      });
  }, [abierta, estado, endpoint]);

  // Cerrar con Escape o click fuera
  useEffect(() => {
    if (!abierta) return;
    const onKey = (e) => e.key === "Escape" && setAbierta(false);
    const onClick = (e) => ref.current && !ref.current.contains(e.target) && setAbierta(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [abierta]);

  const c = datos?.clima;
  const ind = datos?.indicadores;
  const listaIndicadores = ind
    ? [
        ind.dolar && { ...ind.dolar, texto: pesos(ind.dolar.valor, 2) },
        ind.uf && { ...ind.uf, texto: pesos(ind.uf.valor, 2) },
        ind.utm && { ...ind.utm, texto: pesos(ind.utm.valor, 0) },
      ].filter(Boolean)
    : [];

  return (
    <div className="persiana" ref={ref}>
      <button
        type="button"
        className="persiana-trigger"
        aria-expanded={abierta}
        aria-controls="persiana-panel"
        onClick={() => setAbierta((v) => !v)}
      >
        {trigger}
      </button>

      <div id="persiana-panel" className={`persiana-panel ${abierta ? "abierta" : ""}`} aria-hidden={!abierta}>
        <div className="persiana-interior">
          <div className="persiana-contenido">
            {/* Hora */}
            <section className="bloque bloque-hora">
              <div className="hora">{hora}</div>
              <div className="fecha">{fecha}</div>
            </section>

            {/* Clima */}
            <section className="bloque">
              {estado === "cargando" && <p className="tenue">Cargando clima…</p>}
              {estado === "error" && <p className="tenue">No se pudo cargar el clima.</p>}
              {estado === "listo" && !c && <p className="tenue">El agente aún no ha generado datos.</p>}
              {c && (
                <>
                  <div className="clima-principal">
                    <span className="clima-icono" aria-hidden="true">{c.icono}</span>
                    <div>
                      <div className="clima-temp">{c.temperatura}°</div>
                      <div className="clima-desc">
                        {c.descripcion} · {c.ciudad}
                      </div>
                    </div>
                  </div>
                  <ul className="clima-detalles">
                    <li>↑ {c.maxima}° ↓ {c.minima}°</li>
                    <li>Sensación {c.sensacion}°</li>
                    <li>Humedad {c.humedad}%</li>
                    <li>Viento {c.viento} km/h</li>
                    {c.probLluvia != null && <li>Lluvia {c.probLluvia}%</li>}
                  </ul>
                  <div className="actualizado">Actualizado {haceCuanto(c.actualizado)}</div>
                </>
              )}
            </section>

            {/* Indicadores económicos */}
            {listaIndicadores.length > 0 && (
              <section className="bloque">
                <h2>Indicadores</h2>
                <ul className="indicadores">
                  {listaIndicadores.map((i) => (
                    <li key={i.nombre}>
                      <span className="ind-nombre">{i.nombre}</span>
                      <span className="ind-valor">{i.texto}</span>
                      <span className="ind-fecha">{fechaCorta(i.fecha)}</span>
                    </li>
                  ))}
                </ul>
                <div className="actualizado">Fuente: Banco Central / SII vía mindicador.cl</div>
              </section>
            )}

            {/* Notas */}
            {datos?.notas?.length > 0 && (
              <section className="bloque">
                <h2>Notas</h2>
                <ul className="notas">
                  {datos.notas.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
