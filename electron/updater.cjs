// Automatiske oppdateringer (electron-updater). Aktiveres bare i den pakkede appen
// når det finnes en publiseringskilde (app-update.yml lages av electron-builder ved "publish").
const { app } = require('electron');
const fs = require('fs');
const path = require('path');

const EVERY = 4 * 3_600_000; // sjekk hver 4. time

class Updater {
  constructor(onChange) {
    this.onChange = onChange;
    this.state = { status: 'off', version: null, error: null };
    this.enabled = app.isPackaged && fs.existsSync(path.join(process.resourcesPath, 'app-update.yml'));
    if (!this.enabled) return;
    const { autoUpdater } = require('electron-updater');
    this.au = autoUpdater;
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('checking-for-update', () => this.set({ status: 'checking' }));
    autoUpdater.on('update-not-available', () => this.set({ status: 'current' }));
    autoUpdater.on('update-available', (i) => this.set({ status: 'downloading', version: i.version }));
    autoUpdater.on('update-downloaded', (i) => this.set({ status: 'ready', version: i.version }));
    autoUpdater.on('error', (e) => this.set({ status: 'error', error: String(e?.message || e).slice(0, 200) }));
    this.state.status = 'idle';
  }
  set(patch) {
    this.state = { ...this.state, ...patch };
    this.onChange();
  }
  start() {
    if (!this.enabled) return;
    setTimeout(() => this.check(), 30_000); // ikke forsinke oppstart
    setInterval(() => this.check(), EVERY);
  }
  check() {
    if (this.enabled && this.state.status !== 'downloading' && this.state.status !== 'ready') this.au.checkForUpdates().catch(() => {});
  }
  install() {
    if (this.state.status === 'ready') this.au.quitAndInstall(true, true);
  }
}

module.exports = Updater;
