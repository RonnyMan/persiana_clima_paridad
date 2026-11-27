# Persiana del día ☀️

Una página en React con una **persiana desplegable**: al hacer click en una imagen o mensaje se abre un panel con **hora actual**, **clima** y **notas**.
Un **agente** (Cloudflare Worker con cron) consulta cada 30 minutos el clima (Open-Meteo) y el dólar, la UF y la UTM (mindicador.cl), y guarda los resultados.
En **`/admin`** eliges la ciudad (con buscador) y escribes las notas.

```
[agente-clima (Worker)] --cada 30 min--> Open-Meteo (clima) + mindicador.cl (dólar, UF, UTM)
        │ guarda
        ▼
   [KV: PERSIANA]  ◄── ciudad y notas (formulario /admin)
        ▲ lee                       │ al cambiar ciudad, pide
[web: Pages Function /api/persiana] │ actualizar al agente (Service Binding)
        ▲ fetch al abrir
[<Persiana/> en React]
```

## Requisitos
- Node.js 20.19 o superior (recomendado: la versión LTS). Verifica con `node -v`.

## Estructura

```
persiana-clima/
├── agente-clima/          ← Worker con cron (el agente)
│   ├── src/index.js
│   └── wrangler.toml      ← ciudad, coordenadas y cron
└── web/                   ← Sitio para Cloudflare Pages (React + Vite)
    ├── functions/api/
    │   ├── persiana.js    ← GET  /api/persiana  (datos de la persiana)
    │   ├── config.js      ← GET/POST /api/config (ciudad y notas)
    │   └── ciudades.js    ← GET  /api/ciudades?q= (buscador)
    ├── src/
    │   ├── App.jsx        ← la página (aquí cambias la imagen/mensaje)
    │   ├── Admin.jsx      ← formulario /admin
    │   ├── Persiana.jsx   ← el componente
    │   └── Persiana.css
    └── wrangler.toml      ← binding KV de la página
```

## Despliegue (paso a paso)

### 1. Subir a GitHub
```bash
git init
git add .
git commit -m "Persiana del día"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/persiana-clima.git
git push -u origin main
```

### 2. Crear el KV (una sola vez)
Panel de Cloudflare → **Storage & Databases → KV → Create** → nombre `PERSIANA`.
Copia el **ID** y pégalo en los **dos** archivos:
- `agente-clima/wrangler.toml`
- `web/wrangler.toml`

Haz commit y push de ese cambio.

### 3. Desplegar el agente (Worker) — primero, porque la página se conecta a él
**Workers & Pages → Create → Worker → Import a repository** → mismo repo.
- **Root directory:** `agente-clima`
- Deploy command: `npx wrangler deploy`

En el Worker → **Settings → Variables and Secrets**, agrega un secreto `ADMIN_KEY` con una clave que inventes.


### 4. Desplegar la página (Pages)
**Workers & Pages → Create → Pages → Connect to Git** → elige el repo.
- Framework preset: `React (Vite)`
- **Root directory:** `web`
- Build command: `npm run build`
- Build output: `dist`

Luego, en **Settings → Variables and Secrets**, agrega un secreto `ADMIN_KEY` con una clave tuya (la **misma** clave del agente) y vuelve a desplegar.

### 5. Elegir ciudad y notas
Abre **`https://TU_SITIO.pages.dev/admin`**, busca la ciudad, escribe tus notas (una por línea), ingresa tu `ADMIN_KEY` y guarda.
Al cambiar la ciudad, el agente actualiza el clima al instante; después sigue solo cada 30 minutos.

## Personalizar
- **Ciudad:** desde `/admin`. Los valores de `agente-clima/wrangler.toml` (`CIUDAD`, `LAT`, `LON`, `TZ`) se usan solo mientras no elijas una.
- **Frecuencia:** `crons = ["*/30 * * * *"]` (cada 30 min). Ej.: `"0 * * * *"` = cada hora.
- **Trigger de la persiana:** en `web/src/App.jsx`, cambia lo que va en `trigger={...}` por cualquier imagen o texto.

## Desarrollo local
```bash
cd web
npm install
npm run dev     # http://localhost:5173  y  http://localhost:5173/admin
```
`npm run dev` simula Cloudflare: ejecuta las funciones `/api`, el agente y un KV en memoria
(se borra al reiniciar). Necesita internet para consultar Open-Meteo.
En local, la clave de administrador para las notas es **`local`**.
# persiana_clima_paridad

Fin comentarios