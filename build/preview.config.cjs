// electron-builder-oppsett for «Atlas Preview»: en egen app som bygges fra main ved hver
// endring og publiseres til atlas-releases. electron-builder laster opp til et utkast (draft), og
// workflowen gjør det om til en forhåndsutgivelse (prerelease) først når alle filene er oppe.
// Å publisere direkte gir 422 når to filer lastes opp samtidig, og halve releaser.
// Den har egen appId, eget navn og egen datamappe, så den installeres ved siden av den
// offisielle Atlas og aldri erstatter den. Versjonen settes av workflowen (x.y.z-preview.N),
// og electron-builder lager da preview.yml, som bare Preview-appen leser.
const base = require('../package.json').build;

module.exports = {
  ...base,
  appId: 'app.atlas.preview',
  productName: 'Atlas Preview',
  // Navnet i den pakkede package.json bestemmer app.getName() og dermed datamappen
  // (%APPDATA%\Atlas Preview), så Preview aldri skriver i den offisielle appens data.
  extraMetadata: { name: 'atlas-preview', productName: 'Atlas Preview' },
  win: { ...base.win, icon: 'public/icon-preview.png' },
  directories: { ...base.directories, output: 'release/preview/${version}' },
  nsis: {
    ...base.nsis,
    artifactName: 'Atlas-Preview-Setup-${version}.${ext}',
    shortcutName: 'Atlas Preview',
  },
  // Release notes (scripts/release.cjs preview-notes) havner i preview.yml, så appen kan vise
  // «What's new» i oppdateringsstripen. Workflowen setter ATLAS_NOTES_FILE.
  ...(process.env.ATLAS_NOTES_FILE ? { releaseInfo: { releaseNotesFile: process.env.ATLAS_NOTES_FILE } } : {}),
  publish: base.publish.map((p) => ({ ...p, releaseType: 'draft', channel: 'preview' })),
};
