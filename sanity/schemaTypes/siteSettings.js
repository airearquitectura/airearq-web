// Ajustes del sitio: un único documento (id "siteSettings"). Lo que quede vacío se toma de data/settings.json.
import { defineType, defineField } from 'sanity'

export const siteSettings = defineType({
  name: 'siteSettings',
  title: 'Ajustes del sitio',
  type: 'document',
  fields: [
    defineField({ name: 'studio', title: 'Nombre corto del estudio', type: 'string' }),
    defineField({ name: 'studio_full', title: 'Nombre completo del estudio', type: 'string' }),
    defineField({ name: 'hero_word', title: 'Palabra grande de la portada', type: 'string' }),
    defineField({ name: 'contact_intro', title: 'Contacto: descripción para Google', type: 'text', rows: 3 }),
    defineField({ name: 'seo_description', title: 'Descripción para Google', type: 'text', rows: 2, validation: (r) => r.max(160) }),
    defineField({ name: 'about', title: 'Texto de Info (párrafos)', type: 'array', of: [{ type: 'text', rows: 4 }] }),
    defineField({ name: 'address', title: 'Dirección', type: 'string' }),
    defineField({ name: 'city', title: 'Ciudad', type: 'string' }),
    defineField({ name: 'phones', title: 'Teléfonos / WhatsApp', type: 'array', of: [{ type: 'object', fields: [
      { name: 'name', title: 'Nombre', type: 'string' },
      { name: 'display', title: 'Teléfono (como se muestra)', type: 'string' },
      { name: 'number', title: 'WhatsApp (solo números, con 549)', type: 'string' },
    ] }] }),
    defineField({ name: 'phone_display', title: 'Teléfono (como se muestra)', type: 'string' }),
    defineField({ name: 'whatsapp_number', title: 'WhatsApp (solo números, con 549)', type: 'string', validation: (r) => r.regex(/^\d{8,15}$/) }),
    defineField({ name: 'email', title: 'Email', type: 'string' }),
    defineField({ name: 'instagram_url', title: 'Instagram (link)', type: 'url' }),
    defineField({ name: 'instagram_handle', title: 'Instagram (@usuario)', type: 'string' })
  ]
})
