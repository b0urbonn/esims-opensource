import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const { createDesktopStorage } = createRequire(import.meta.url)('../electron/storage.cjs');

function tempStorage(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'esims-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return createDesktopStorage(dir);
}

test('saves and reloads a workspace', (t) => {
  const storage = tempStorage(t);
  storage.saveWorkspace({ students: [{ id: 'a' }] });
  assert.deepEqual(storage.loadWorkspace().data.students, [{ id: 'a' }]);
});

test('a damaged workspace file is set aside, not overwritten', (t) => {
  const storage = tempStorage(t);
  fs.writeFileSync(storage.workspacePath, '{"data": {"students": [');
  const loaded = storage.loadWorkspace();
  assert.equal(loaded.exists, false);
  storage.saveWorkspace({ students: [] });
  assert.equal(fs.readFileSync(loaded.corruptedPath, 'utf8'), '{"data": {"students": [');
});

test('automatic snapshots never evict manual ones', (t) => {
  const storage = tempStorage(t);
  const manual = storage.createManualBackup({ students: [] });
  fs.utimesSync(manual.fullPath, new Date(0), new Date(0));
  for (let day = 1; day <= 25; day += 1) {
    fs.writeFileSync(path.join(storage.backupsDir, `esims-auto-2000-01-${day}.json`), '{}');
  }
  storage.saveWorkspace({ students: [] });
  assert.ok(fs.existsSync(manual.fullPath));
  assert.equal(storage.listBackups().filter((item) => item.kind === 'auto').length, 20);
});

test('the daily snapshot holds the state from before the change', (t) => {
  const storage = tempStorage(t);
  storage.saveWorkspace({ students: [{ id: 'a' }] });
  fs.readdirSync(storage.backupsDir).forEach((name) => fs.rmSync(path.join(storage.backupsDir, name)));
  storage.saveWorkspace({ students: [] });
  const [snapshot] = storage.listBackups();
  assert.deepEqual(storage.restoreBackup(snapshot.filename).data.students, [{ id: 'a' }]);
});
