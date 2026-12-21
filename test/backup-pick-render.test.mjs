// Velgeren under Settings › Data › Restore a backup: ingen tom meny uten kopier (DESIGN §4.2 regel 22).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render } from './helpers/render.mjs';

const view = (props) => render('../../src/settingsParts.jsx', props, 'BackupPick');
const backups = [{ name: 'atlas-2026-12-20.json', at: new Date(2026, 11, 20, 4, 0).getTime(), size: 1000 }];

test('no backups: one muted line and no select', async () => {
  const html = await view({ backups: [], chosen: '', gone: false, onPick() {} });
  assert.equal(html, '<span class="muted">No backups yet</span>');
});

test('with backups: the shared select with one option per backup', async () => {
  const html = await view({ backups, chosen: backups[0].name, gone: false, onPick() {} });
  assert.match(html, /^<select class="btn" aria-label="Backup to restore">/);
  assert.equal(html.match(/<option/g).length, 1);
  assert.doesNotMatch(html, /Choose a backup/);
});

test('a previewed backup that is gone asks you to choose again', async () => {
  const html = await view({ backups, chosen: '', gone: true, onPick() {} });
  assert.match(html, /<option value="" selected="">Choose a backup<\/option>/);
});
