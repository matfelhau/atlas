// electron-builder-oppsett for «Atlas Preview»: en egen app som bygges fra main ved hver
// endring og publiseres som forhåndsutgivelse (prerelease) til atlas-releases.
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
  directories: { ...base.directories, output: 'release/preview/${version}' },
  nsis: {
    ...base.nsis,
    artifactName: 'Atlas-Preview-Setup-${version}.${ext}',
    shortcutName: 'Atlas Preview',
  },
  publish: base.publish.map((p) => ({ ...p, releaseType: 'prerelease', channel: 'preview' })),
};
