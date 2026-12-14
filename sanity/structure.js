// Menú del panel: "Ajustes del sitio" como documento único + lista de proyectos.
export const structure = (S) =>
  S.list().title('AIRE').items([
    S.listItem().title('Ajustes del sitio').id('siteSettings')
      .child(S.document().schemaType('siteSettings').documentId('siteSettings')),
    S.divider(),
    S.documentTypeListItem('project').title('Proyectos')
  ])
