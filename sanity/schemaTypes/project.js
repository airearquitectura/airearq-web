// Proyecto: una ficha por obra. Los nombres de campo coinciden con lo que lee build.js.
import { defineType, defineField, defineArrayMember } from 'sanity'

export const project = defineType({
  name: 'project',
  title: 'Proyecto',
  type: 'document',
  fields: [
    defineField({ name: 'title', title: 'Nombre', type: 'string', validation: (r) => r.required() }),
    defineField({ name: 'slug', title: 'URL', type: 'slug', description: 'Se arma solo desde el nombre. No cambiarlo una vez publicado (rompe links).', options: { source: 'title', maxLength: 80 }, validation: (r) => r.required() }),
    defineField({ name: 'featured', title: 'Mostrar en la portada', type: 'boolean', initialValue: false }),
    defineField({ name: 'order', title: 'Orden', type: 'number', description: 'Menor número = aparece primero.' }),
    defineField({ name: 'year', title: 'Año', type: 'string' }),
    defineField({ name: 'category', title: 'Tipo', type: 'string', options: { list: ['Residencial', 'Institucional', 'Interiorismo', 'Comercial', 'Instalación', 'Objeto', 'Concurso'] } }),
    defineField({ name: 'location', title: 'Ubicación', type: 'string' }),
    defineField({ name: 'area', title: 'Superficie', type: 'string', description: 'Ej: 180 m²' }),
    defineField({ name: 'status', title: 'Estado', type: 'string', options: { list: ['Obra terminada', 'En obra', 'En proceso', 'Proyecto', 'Propuesta', 'Efímero', 'Producción propia'] } }),
    defineField({ name: 'portadaHorizontal', title: 'Portada horizontal (hero)', type: 'image', options: { hotspot: true }, description: 'Foto horizontal para el carrusel de la portada. Si está vacía, el proyecto no aparece en la portada.' }),
    defineField({ name: 'portadaCelular', title: 'Portada para celular', type: 'image', options: { hotspot: true }, description: 'Opcional. Foto vertical para el carrusel de la portada en celular. Si está vacía se usa la portada horizontal, recortada.' }),
    defineField({ name: 'portadaVertical', title: 'Portada vertical', type: 'image', options: { hotspot: true }, description: 'Foto vertical: va a la derecha en Trabajos y al pasar el mouse en Contenido. Si está vacía se usa la primera foto de Terminado.' }),
    defineField({ name: 'team', title: 'Equipo', type: 'string' }),
    defineField({ name: 'description', title: 'Descripción', type: 'text', rows: 5, description: 'Las primeras ~150 letras se usan como descripción en Google.' }),
    defineField({
      name: 'images',
      title: 'Imágenes',
      type: 'array',
      description: 'Arrastrá para ordenar. Marcá cada imagen como Terminado, En obra, Render o Dibujo. En Trabajos se muestra el primer Dibujo a la izquierda y la primera de Terminado a la derecha; la portada usa la primera de Terminado. Subí JPG o PNG de 2000–3000 px; Sanity las optimiza solo.',
      of: [defineArrayMember({
        type: 'image',
        options: { hotspot: true },
        fields: [defineField({ name: 'categoria', title: 'Categoría', type: 'string', options: { list: ['Terminado', 'En obra', 'Render', 'Dibujo'], layout: 'radio', direction: 'horizontal' }, initialValue: 'Terminado', validation: (r) => r.required() })]
      })],
      options: { layout: 'grid' },
      validation: (r) => r.min(1)
    }),
    defineField({
      name: 'antes', title: 'Fotos de antes de la obra', type: 'array',
      description: 'Opcional. Se ven solo al tocar el filtro "Antes" del proyecto; nunca en Todo ni en las portadas. Arrastrá para ordenar. Usar solo fotos previas (no de demolición ni de obra), sin personas.',
      of: [defineArrayMember({ type: 'image', options: { hotspot: true } })],
      options: { layout: 'grid' }
    }),
    defineField({
      name: 'planos', title: 'Planos en PDF (descargables)', type: 'array',
      description: 'Opcional. Se muestran como links de descarga en la página del proyecto.',
      of: [{ type: 'file', options: { accept: 'application/pdf' }, fields: [{ name: 'title', title: 'Nombre', type: 'string' }] }]
    })
  ],
  orderings: [{ title: 'Orden', name: 'orderAsc', by: [{ field: 'order', direction: 'asc' }] }],
  preview: { select: { title: 'title', subtitle: 'year', media: 'images.0' } }
})
