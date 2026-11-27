import { useEffect, useState } from "react";
import "./Admin.css";

const CLAVE_STORAGE = "persiana-admin-key";

function leerClave() {
  try {
    return sessionStorage.getItem(CLAVE_STORAGE) ?? "";
  } catch {
    return "";
  }
}
function guardarClave(v) {
  try {
    sessionStorage.setItem(CLAVE_STORAGE, v);
  } catch {
    /* sin storage: no pasa nada */
  }
}

const etiqueta = (c) => [c.nombre, c.region, c.pais].filter(Boolean).join(", ");

export default function Admin() {
  const [clave, setClave] = useState(leerClave);
  const [ciudadActual, setCiudadActual] = useState(null);
  const [seleccion, setSeleccion] = useState(null);
  const [busqueda, setBusqueda] = useState("");
  const [resultados, setResultados] = useState([]);
  const [buscando, setBuscando] = useState(false);
  const [errorBusqueda, setErrorBusqueda] = useState(null);
  const [notas, setNotas] = useState("");
  const [guardando, setGuardando] = useState(null); // null | "ciudad" | "notas"
  const [mensaje, setMensaje] = useState(null); // { tipo: "ok" | "error", texto }

  // Cargar configuración actual
  useEffect(() => {
    fetch("/api/config")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        setCiudadActual(d.ciudad);
        setNotas((d.notas ?? []).join("\n"));
      })
      .catch(() => setMensaje({ tipo: "error", texto: "No se pudo leer la configuración actual." }));
  }, []);

  // Buscar ciudades mientras escribes (con espera de 350 ms)
  useEffect(() => {
    const q = busqueda.trim();
    if (q.length < 2) {
      setResultados([]);
      return;
    }
    setBuscando(true);
    setErrorBusqueda(null);
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/ciudades?q=${encodeURIComponent(q)}`, { signal: ctrl.signal })
        .then(async (r) => {
          const d = await r.json().catch(() => {
            throw new Error("El servidor no respondió con datos (¿están activas las funciones /api?)");
          });
          if (!r.ok || !Array.isArray(d)) throw new Error(d?.error ?? `Error ${r.status}`);
          setResultados(d);
        })
        .catch((e) => {
          if (e.name === "AbortError") return;
          setResultados([]);
          setErrorBusqueda(e.message);
        })
        .finally(() => setBuscando(false));
    }, 350);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [busqueda]);

  async function enviar(body, conClave) {
    const headers = { "Content-Type": "application/json" };
    if (conClave) headers["x-admin-key"] = clave;
    const r = await fetch("/api/config", { method: "POST", headers, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error ?? `Error ${r.status}`);
    return d;
  }

  // Guardar ciudad: NO pide clave
  async function guardarCiudad() {
    if (!seleccion) return;
    setMensaje(null);
    setGuardando("ciudad");
    try {
      const d = await enviar({ ciudad: seleccion }, false);
      setCiudadActual(d.ciudad);
      setSeleccion(null);
      setBusqueda("");
      setMensaje({
        tipo: "ok",
        texto: d.climaActualizado
          ? `Ciudad guardada. Clima: ${d.clima.icono} ${d.clima.temperatura}° en ${d.clima.ciudad}.`
          : "Ciudad guardada. El clima se actualizará en el próximo ciclo del agente.",
      });
    } catch (err) {
      setMensaje({ tipo: "error", texto: err.message });
    } finally {
      setGuardando(null);
    }
  }

  // Guardar notas: SÍ pide clave
  async function guardarNotas(e) {
    e.preventDefault();
    setMensaje(null);
    if (!clave) {
      setMensaje({ tipo: "error", texto: "Para guardar notas ingresa la clave de administrador." });
      return;
    }
    setGuardando("notas");
    guardarClave(clave);
    try {
      await enviar({ notas: notas.split("\n").map((n) => n.trim()).filter(Boolean) }, true);
      setMensaje({ tipo: "ok", texto: "Notas guardadas." });
    } catch (err) {
      setMensaje({ tipo: "error", texto: err.message });
    } finally {
      setGuardando(null);
    }
  }

  return (
    <main className="admin">
      <a href="/" className="volver">← Volver a la página</a>
      <h1>Configurar persiana</h1>

      <section className="tarjeta">
        <fieldset>
          <legend>Ciudad del clima</legend>
          <p className="actual">
            Actual: <strong>{ciudadActual ? etiqueta(ciudadActual) : "la ciudad por defecto del agente"}</strong>
          </p>

          {seleccion ? (
            <div className="seleccion">
              <span>Nueva: <strong>{etiqueta(seleccion)}</strong></span>
              <button type="button" className="secundario" onClick={() => setSeleccion(null)}>
                Cambiar
              </button>
            </div>
          ) : null}
          {seleccion ? (
            <button
              type="button"
              className="primario"
              onClick={guardarCiudad}
              disabled={guardando === "ciudad"}
            >
              {guardando === "ciudad" ? "Guardando…" : "Guardar ciudad"}
            </button>
          ) : (
            <>
              <input
                type="search"
                placeholder="Escribe una ciudad (ej. Valparaíso)"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                aria-label="Buscar ciudad"
              />
              {buscando && <p className="tenue">Buscando…</p>}
              {resultados.length > 0 && (
                <ul className="resultados" role="listbox">
                  {resultados.map((c) => (
                    <li key={`${c.lat},${c.lon}`}>
                      <button type="button" onClick={() => setSeleccion(c)}>
                        {etiqueta(c)}
                        <span className="tz">{c.tz}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {errorBusqueda && <p className="mensaje error">{errorBusqueda}</p>}
              {!buscando && !errorBusqueda && busqueda.trim().length >= 2 && resultados.length === 0 && (
                <p className="tenue">Sin resultados.</p>
              )}
            </>
          )}
        </fieldset>
      </section>

      <form onSubmit={guardarNotas}>
        <fieldset>
          <legend>Notas (una por línea, máx. 10)</legend>
          <textarea rows={5} value={notas} onChange={(e) => setNotas(e.target.value)} />
        </fieldset>

        <fieldset>
          <legend>Clave de administrador (solo para notas)</legend>
          <input
            type="password"
            value={clave}
            onChange={(e) => setClave(e.target.value)}
            autoComplete="current-password"
            aria-label="Clave de administrador"
          />
        </fieldset>

        <button type="submit" className="primario" disabled={guardando === "notas"}>
          {guardando === "notas" ? "Guardando…" : "Guardar notas"}
        </button>
      </form>

      {mensaje && <p className={`mensaje ${mensaje.tipo}`}>{mensaje.texto}</p>}
    </main>
  );
}
