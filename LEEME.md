# Aire — sitio web

## Cómo funciona (con GitHub conectado)
- **Contenido** (proyectos, fotos, portadas, textos, contacto) → vive en **Sanity**. Se edita desde el panel (aire-estudio.sanity.studio) o pidiéndoselo a Claude con Sanity conectado.
- **Código** (diseño, comportamiento) → vive en **GitHub**. Se cambia pidiéndoselo a Claude con GitHub conectado.
- **Netlify** publica el sitio. Hace un deploy automático cuando:
  1. alguien **publica** un cambio en Sanity (webhook de Sanity → build hook de Netlify), o
  2. alguien **sube un cambio de código** a la rama `main` de GitHub.
- En cada deploy, `build.js` lee Sanity y arma una página HTML por sección y por proyecto + `sitemap.xml` con la fecha real de última edición de cada proyecto (así Google sabe qué cambió).
- Si Sanity no responde, el deploy falla y queda publicada la versión anterior (no se rompe nada ni se gastan créditos).

## Qué gasta créditos de Netlify (plan gratis: 300/mes; al agotarse el sitio se pausa hasta el mes siguiente)
| Acción | Créditos |
|---|---|
| Cada deploy a producción (publicar en Sanity, subir código a `main`, arrastrar un zip) | 15 |
| Tráfico: ancho de banda | 20 por GB (el sitio pesa poco; las fotos salen de Sanity, no de Netlify) |
| Tráfico: visitas | 2 cada 10.000 pedidos |
| Deploy Previews y ramas que no son `main` | 0 |
| Editar en Sanity sin publicar (borradores) | 0 |

Consejos: hacer todos los cambios y **publicar juntos**; los cambios de código grandes, probarlos en una rama (gratis) y pasarlos a `main` una sola vez.

## Conectar (una sola vez)
1. **GitHub**: subir esta carpeta a un repositorio (sin `dist/` ni `node_modules/`, ya están en `.gitignore`).
2. **Netlify** → sitio *airearq* → Site configuration → Build & deploy → *Link repository* → elegir el repo, rama `main`. El comando y la carpeta ya están en `netlify.toml` (`node build.js` → `dist`).
3. **Netlify** → Build & deploy → *Build hooks* → *Add build hook* ("Sanity", rama `main`) → copiar la URL.
4. **Sanity** → sanity.io/manage → proyecto *ksjgifw0* → API → *Webhooks* → *Create webhook*:
   - URL: la del build hook · Dataset: `production` · Trigger on: Create, Update, Delete
   - Filter: `_type in ["project", "siteSettings"]` · HTTP method: POST · sin borradores (*Drafts* apagado).
5. **Google Search Console**: verificar airearq.com y enviar `https://airearq.com/sitemap.xml`. Para un cambio urgente: *Inspeccionar URL* → *Solicitar indexación*.

## Qué hay en esta carpeta
- `dist/` — **el sitio listo para publicar** (lo genera `build.js`). Es lo único que se sube a mano.
- `index.html` — plantilla base de todas las páginas (metadatos, tipografía).
- `aire.js` / `aire.css` — el sitio: portada, trabajos, index, info, contacto, página de proyecto, carrusel, 404 animada, cursor.
- `main.js` — arranque: carga los datos y elige el tamaño de cada foto (Image CDN de Netlify o CDN de Sanity).
- `data/projects.json` — copia local de respaldo de los trabajos. **El contenido real vive en Sanity**: en Netlify el build siempre lee Sanity (`SANITY_PROJECT_ID` en `netlify.toml`).
- `data/settings.json` — textos y datos del estudio, descripción para Google, dominio (`site_url`), `noindex` (demo) e `image_cdn`.
- `build.js` — genera `dist/`: una página HTML real por sección y por proyecto (`/proyecto/casa-cenital/`, `/info/`, etc.), `404.html`, `sitemap.xml` (con imágenes), `robots.txt`, `llms.txt` y `_headers` (seguridad y caché). Si existe `SANITY_PROJECT_ID`, toma el contenido de Sanity.
- `sanity/` — esquemas del panel de Sanity, migración y **GUIA-SANITY.md** (paso a paso).
- `netlify.toml` — le dice a Netlify que corra `node build.js` y publique `dist/`.

## Publicar a mano (solo mientras no esté conectado GitHub)
Arrastrar la carpeta `dist` (o el zip) en Netlify → Deploys. Una vez conectado GitHub, no hacerlo: Netlify ya publica solo.

## Probar en tu compu
`node build.js` y después servir `dist/` (por ejemplo `npx serve dist`). Las direcciones tipo `/proyecto/...` necesitan un servidor; no abre con doble click.

## Qué incluye (técnico)
- **Rendimiento**: el efecto de AIRE solo redibuja las celdas que se mueven; el carrusel se pausa fuera de pantalla; imágenes lazy y, en Netlify, redimensionadas y en WebP/AVIF automáticamente (Image CDN). JS y CSS con caché larga y versión automática.
- **SEO**: una URL real por proyecto, título y descripción por página, canonical, Open Graph, datos estructurados (estudio, proyecto, migas), sitemap y robots, HTML real en cada página que buscadores e IA (ChatGPT, Claude, Perplexity) leen sin ejecutar JS, `llms.txt`, robots con acceso explícito a esos bots cuando el sitio sea indexable.
- **Accesibilidad**: contraste AA, foco visible, "saltar al contenido", títulos jerárquicos, textos alternativos, menú y carrusel navegables con teclado, respeta "reducir movimiento" (verificado con axe: sin errores).
- **Seguridad**: Content Security Policy (en `_headers`), anti-iframe (frame-ancestors), HSTS, nosniff, anti-iframe, Referrer y Permissions Policy; los datos del CMS se escapan y los links se validan.
- **404**: página propia animada, con estado 404 real.

## Panel de contenido (Sanity)
Ver `sanity/GUIA-SANITY.md`. Una vez que la clienta carga desde Sanity, no subas `dist/` a mano: pisarías sus cambios.

## Dominio
Ya en producción: `noindex: false` y `site_url: "https://airearq.com"` en `data/settings.json`.
