# Sanity — contenido del sitio de AIRE

Cómo funciona: el estudio carga y edita proyectos en Sanity (desde el panel o pidiéndoselo a Claude con Sanity conectado). Al **publicar**, Sanity avisa a Netlify, Netlify corre `node build.js`, que trae los datos de Sanity y regenera todas las páginas y el sitemap. La web sigue siendo HTML estático (rápida y segura): no consulta Sanity en cada visita.

```
Sanity (publicar) → webhook → build hook de Netlify → build.js lee Sanity → sitio nuevo en airearq.com (~1 min)
```

Requisito: el sitio tiene que estar en GitHub y conectado a Netlify. Si se sube a mano (arrastrando el zip), Netlify no puede volver a construirlo solo.

## Estado actual
- Proyecto de Sanity de la cuenta del estudio: projectId `ksjgifw0`, dataset `production` (público).
- Panel: **https://aire-estudio.sanity.studio** (alojado por Sanity; no hace falta instalar nada).
- 10 proyectos cargados, con portadas, categorías de imagen y planos en PDF.
- `netlify.toml` ya le pasa a Netlify `SANITY_PROJECT_ID` y `SANITY_DATASET`: no hace falta cargar variables a mano.
- El esquema del panel se administra desde Claude (conector de Sanity). `schemaTypes/` queda como referencia.

## Conectar la publicación automática (una sola vez, después de conectar GitHub)
1. Netlify → sitio *airearq* → Build & deploy → **Build hooks** → Add build hook ("Sanity", rama `main`) → copiá la URL.
2. sanity.io/manage → proyecto *ksjgifw0* → API → **Webhooks** → Create:
   - URL: la del build hook · Dataset: `production` · HTTP method: POST
   - Trigger on: Create, Update, Delete
   - Filter: `_type in ["project", "siteSettings"]`
   - Drafts: apagado (solo dispara al publicar)
3. Publicá cualquier cambio y mirá Netlify → Deploys: en el log tiene que aparecer `Sanity: N proyectos`.

Si falla la lectura de Sanity, el build se corta y Netlify deja publicada la versión anterior: nunca queda la web vacía y no se gastan créditos.

## Cada publicación = 1 deploy = 15 créditos de Netlify
Plan gratis: 300 créditos/mes (≈ 19 deploys contando el tráfico). Al agotarse, el sitio se pausa hasta el mes siguiente. Conviene **hacer todos los cambios y publicar juntos**. Los borradores no disparan nada.

## Campos de cada proyecto
- **Estado**: con "En proceso", en Trabajos se muestra el nombre y un botón "En proceso" en lugar de la foto de la derecha, y en Contenido aparece el dibujo.
- **Portada horizontal (hero)**: foto del carrusel de la portada. Sin ella, el proyecto no aparece en la portada. "Mostrar en la portada" tiene que estar tildado.
- **Portada para celular**: opcional. Foto vertical para ese mismo carrusel en el teléfono. Sin ella se usa la horizontal, recortada.
- **Portada vertical**: va a la derecha en Trabajos y al pasar el mouse en Contenido. Si está vacía se usa la primera foto de Terminado.
- **Imágenes**: cada una con categoría Terminado, En obra, Render o Dibujo. En Trabajos, a la izquierda va el primer Dibujo (si no hay: Render, luego En obra).
- **Planos en PDF**: aparecen como descargas en la página del proyecto.
- **Ajustes del sitio**: textos de Info, dirección, teléfonos/WhatsApp, Instagram, mail.

## Invitar al estudio
sanity.io/manage → Members → Invite, con rol Administrator.
