import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

/**
 * Solo en `npm run dev`: simula Cloudflare para probar todo en local.
 * - Ejecuta las mismas funciones de /functions/api (ciudades, config, persiana)
 * - KV en memoria (se borra al reiniciar)
 * - El "agente" se ejecuta directamente (mismo código del Worker)
 * No afecta al build ni al despliegue.
 */
function cloudflareLocal() {
  return {
    name: "cloudflare-local",
    apply: "serve",
    async configureServer(server) {
      const memoria = new Map();
      const KV = {
        get: async (k, tipo) => (memoria.has(k) ? (tipo === "json" ? JSON.parse(memoria.get(k)) : memoria.get(k)) : null),
        put: async (k, v) => void memoria.set(k, v),
      };

      const rutaAgente = fileURLToPath(new URL("../agente-clima/src/index.js", import.meta.url));
      const agente = (await server.ssrLoadModule(rutaAgente)).default;
      const envAgente = {
        PERSIANA: KV,
        ADMIN_KEY: "local",
        CIUDAD: "Santiago",
        LAT: "-33.4489",
        LON: "-70.6693",
        TZ: "America/Santiago",
      };
      const env = {
        PERSIANA: KV,
        ADMIN_KEY: "local", // en local la clave es "local"
        AGENTE: { fetch: (url, init) => agente.fetch(new Request(url, init), envAgente) },
      };

      const rutas = {
        "/api/ciudades": "/functions/api/ciudades.js",
        "/api/config": "/functions/api/config.js",
        "/api/persiana": "/functions/api/persiana.js",
      };

      // Primera carga del clima al arrancar
      agente.scheduled({}, envAgente, { waitUntil: (p) => p.catch((e) => console.warn("[agente]", e.message)) });

      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url, "http://localhost");
        const archivo = rutas[url.pathname];
        if (!archivo) return next();

        try {
          const mod = await server.ssrLoadModule(archivo);
          const metodo = req.method === "POST" ? "onRequestPost" : "onRequestGet";
          if (!mod[metodo]) {
            res.statusCode = 405;
            return res.end();
          }

          let body;
          if (req.method === "POST") {
            const partes = [];
            for await (const p of req) partes.push(p);
            body = Buffer.concat(partes);
          }
          const request = new Request(url, { method: req.method, headers: req.headers, body });
          const respuesta = await mod[metodo]({ request, env });

          res.statusCode = respuesta.status;
          respuesta.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await respuesta.arrayBuffer()));
        } catch (e) {
          console.error("[api local]", e);
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: `Error local: ${e.message}` }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), cloudflareLocal()],
});
