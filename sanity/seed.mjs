// Pasa los proyectos actuales (data/projects.json + fotos) a Sanity.
// Uso, desde la carpeta del Studio:  node ../site/sanity/seed.mjs ../site > seed.ndjson
//                                    npx sanity dataset import seed.ndjson production --replace
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const site = path.resolve(process.argv[2] || '.')
const { projects } = JSON.parse(fs.readFileSync(path.join(site, 'data/projects.json'), 'utf8'))
const S = JSON.parse(fs.readFileSync(path.join(site, 'data/settings.json'), 'utf8'))
const slugify = (t) => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const out = []

out.push({
  _id: 'siteSettings', _type: 'siteSettings',
  seo_description: S.seo_description,
  about: S.about?.paragraphs, address: S.about?.address, city: S.about?.city,
  phone_display: S.phone_display, whatsapp_number: S.whatsapp_number, email: S.email,
  instagram_url: S.instagram_url, instagram_handle: S.instagram_handle
})

// solo proyectos con fotos propias (los de demo que reutilizan fotos se pueden saltear con --solo-reales)
const onlyReal = process.argv.includes('--solo-reales')
projects.forEach((p, i) => {
  const s = p.slug || slugify(p.title)
  if (onlyReal && !(p.images || []).some((im) => im.includes('/proyectos/'))) return
  out.push({
    _id: 'project-' + s, _type: 'project',
    title: p.title, slug: { _type: 'slug', current: s }, featured: !!p.featured, order: i + 1,
    year: p.year ? String(p.year) : undefined, category: p.category, location: p.location, area: p.area,
    status: p.status, team: p.team, materials: p.materials, description: p.description,
    images: (p.images || []).map((im, k) => ({
      _key: 'img' + k, _type: 'image', categoria: (p.cats || [])[k] || 'Foto',
      _sanityAsset: 'image@' + pathToFileURL(path.join(site, im)).href
    }))
  })
})
process.stdout.write(out.map((d) => JSON.stringify(d)).join('\n') + '\n')
