// Copiá esto sobre el sanity.config.js que crea `npm create sanity` (dejá tu projectId).
import { defineConfig } from 'sanity'
import { structureTool } from 'sanity/structure'
import { schemaTypes } from './schemaTypes'
import { structure } from './structure'

export default defineConfig({
  name: 'aire',
  title: 'AIRE',
  projectId: 'TU_PROJECT_ID',
  dataset: 'production',
  plugins: [structureTool({ structure })],
  schema: {
    types: schemaTypes,
    // "Ajustes del sitio" es único: no se puede crear otro ni duplicar
    templates: (t) => t.filter((x) => x.schemaType !== 'siteSettings')
  },
  document: {
    actions: (prev, ctx) => (ctx.schemaType === 'siteSettings' ? prev.filter((a) => !['duplicate', 'delete', 'unpublish'].includes(a.action)) : prev)
  }
})
