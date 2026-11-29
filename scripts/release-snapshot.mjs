// Fail if a shared checkout changes after the stamped deploy inputs are frozen.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

export function snapshotInputs(root, paths) {
  return Object.fromEntries(paths.map(path=>[path,createHash('sha256').update(readFileSync(resolve(root,path))).digest('hex')]));
}
export function changedInputs(root, snapshot) {
  return Object.entries(snapshot).flatMap(([path,expected])=>{
    try {return snapshotInputs(root,[path])[path]===expected?[]:[path];}
    catch {return [path];}
  });
}
function pathsForRelease(root) {
  const gitFiles = args => execFileSync('git', ['ls-files', '-z', ...args], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
  const tracked = gitFiles(['--', 'public', 'src', 'scripts', 'package.json', 'package-lock.json', 'wrangler.toml', 'wrangler.jsonc']);
  const untrackedAssets = gitFiles(['--others', '--', 'public', 'src']);
  return [...new Set([...tracked, ...untrackedAssets])].sort();
}

export function snapshotRelease(root) {
  return snapshotInputs(root, pathsForRelease(root));
}
export function changedReleaseInputs(root, snapshot) {
  const known = new Set(Object.keys(snapshot));
  return [...changedInputs(root, snapshot), ...pathsForRelease(root).filter(path => !known.has(path))].sort();
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const [mode,file]=process.argv.slice(2);
  if (!['write','check','check-index'].includes(mode)||!file) throw new Error('usage: release-snapshot.mjs write|check|check-index FILE [PATH ...]');
  if (mode==='write') {
    writeFileSync(file,JSON.stringify(snapshotRelease(process.cwd())),{flag:'wx'});
  } else {
    const frozen = JSON.parse(readFileSync(file, 'utf8'));
    const changed = mode === 'check-index'
      ? process.argv.slice(4).filter(path => createHash('sha256').update(execFileSync('git', ['show', ':' + path])).digest('hex') !== frozen[path])
      : changedReleaseInputs(process.cwd(), frozen);
    if(changed.length) throw new Error('Release inputs changed after stamping; do not commit a false deploy receipt: '+changed.join(', '));
  }
}
