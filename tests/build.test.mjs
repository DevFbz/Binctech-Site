import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdir, readFile, stat } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

async function treeFiles(directory, base = directory) {
  const result = [];
  for (const entry of await readdir(directory)) {
    const full = join(directory, entry);
    if ((await stat(full)).isDirectory()) result.push(...await treeFiles(full, base));
    else result.push(relative(base, full).split(sep).join('/'));
  }
  return result.sort();
}

test('Vercel uses the static output build', async () => {
  const config = JSON.parse(await readFile(join(root, 'vercel.json'), 'utf8'));
  assert.equal(config.framework, null);
  assert.equal(config.buildCommand, 'npm run build');
  assert.equal(config.outputDirectory, 'dist');
});

test('build contains only the site and all local asset references resolve', async () => {
  execFileSync(process.execPath, ['scripts/build.mjs'], { cwd: root, stdio: 'pipe' });
  const expected = await treeFiles(root).then(files => files.filter(path => path === 'index.html' || path.startsWith('assets/')));
  const actual = await treeFiles(join(root, 'dist'));
  assert.deepEqual(actual, expected);

  const html = await readFile(join(root, 'dist', 'index.html'), 'utf8');
  const refs = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)].map(match => match[1]);
  const local = refs.filter(ref => !/^(?:https?:|#|mailto:|tel:)/i.test(ref));
  for (const ref of local) assert.ok((await stat(join(root, 'dist', ref))).isFile(), `Missing local asset: ${ref}`);
});
