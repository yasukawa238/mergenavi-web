import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';

const root = fileURLToPath(new URL('../../', import.meta.url));
const python = execFileSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).trim();
const temp = mkdtempSync(join(tmpdir(), 'margenavi-zip-'));
const archive = join(temp, 'preview.zip');
const declared = '1234567890abcdef1234567890abcdef12345678';
before(() => execFileSync(python, ['-c', `
from pathlib import Path
from zipfile import ZipFile
import sys
with ZipFile(sys.argv[1], "w") as zip:
    for folder in ("merge", "common"):
        for p in Path(folder).rglob("*"):
            if p.is_file():
                zip.write(p)
    zip.write("tools/merge_preview.py")
    zip.write("start_merge_preview.bat")
`, archive], { cwd: root }));
after(() => rmSync(temp, { force: true, recursive: true }));

function extract(parent, name) {
  const dest = join(parent, name);
  mkdirSync(dest, { recursive: true });
  execFileSync(python, ['-m', 'zipfile', '-e', archive, dest]);
  return dest;
}

async function checkPreview(cwd, version, env = process.env, mapEnabled = false) {
  const args = ['tools/merge_preview.py', '--port', '0'];
  if (mapEnabled) args.push('--gsi-map');
  const child = spawn(python, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
  const exited = once(child, 'exit');
  try {
    const portLine = await Promise.race([
      once(child.stdout, 'data', { signal: AbortSignal.timeout(5000) }).then(([data]) => data.toString().split('\n')[0].trim()),
      exited.then(([code]) => { throw new Error(`Preview exited early (${code})`); }),
    ]);
    const origin = new URL(portLine).origin;
    assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
    const home = await fetch(origin + '/');
    assert.equal(home.status, 200);
    assert.match(home.headers.get('content-security-policy'), /connect-src 'none'/);
    assert.doesNotMatch(home.headers.get('content-security-policy'), /maps.gsi.go.jp/);
    assert.equal((await fetch(origin + '/merge/version.mjs')).status, 200);
    assert.equal(await (await fetch(origin + '/merge/version.mjs')).text(), `export default "${version}";`);
    const map = await fetch(origin + '/map');
    assert.equal(map.status, mapEnabled ? 200 : 404);
    if (mapEnabled) {
      assert.doesNotMatch(map.headers.get('content-security-policy'), /maps.gsi.go.jp/);
      assert.match(await map.text(), /data-gsi-tile-access="false"/);
    }
    assert.equal((await fetch(origin + '/supabase-config.js')).status, 404);
  } finally {
    child.kill();
    await exited;
  }
}

test('Z01 ZIP-01 starts from an extracted ZIP without .git', { timeout: 15000 }, async () => {
  const cwd = extract(temp, '日本語 空白 ZIP');
  await checkPreview(cwd, 'SHA unknown');
  await checkPreview(cwd, 'SHA unknown', process.env, true);
});
test('Z02 ZIP-02 starts with no Git in PATH and labels declared release metadata', { timeout: 15000 }, async () => {
  const cwd = extract(temp, 'no Git');
  writeFileSync(join(cwd, 'release-version.json'), JSON.stringify({ commit: declared }));
  await checkPreview(cwd, declared + ' (release-version.json)', { ...process.env, PATH: join(temp, 'no executables') });
});
test('Z03 ZIP-03 ignores a parent Git repo, bad metadata and Git errors', { timeout: 20000 }, async () => {
  const parent = join(temp, 'parent');
  mkdirSync(parent);
  execFileSync('git', ['init', '-q', parent]);
  const cwd = extract(parent, 'extracted');
  writeFileSync(join(cwd, 'release-version.json'), '{"commit":"invalid"}');
  await checkPreview(cwd, 'SHA unknown');
  writeFileSync(join(cwd, '.git'), 'not a gitdir');
  writeFileSync(join(cwd, 'release-version.json'), '{');
  await checkPreview(cwd, 'SHA unknown');
  await checkPreview(cwd, 'SHA unknown', { ...process.env, PATH: join(temp, 'no executables') });
});
test('Z04 ZIP-04 Git checkout identifies its own commit', { timeout: 15000 }, async () => {
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  await checkPreview(root, sha + ' (Git)');
});
