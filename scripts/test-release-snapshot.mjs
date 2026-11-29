import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,writeFileSync,unlinkSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {snapshotInputs,changedInputs,snapshotRelease,changedReleaseInputs} from './release-snapshot.mjs';
const root=mkdtempSync(join(tmpdir(),'jakarta-release-inputs-'));
try {
  writeFileSync(join(root,'app.js'),'committed map');
  writeFileSync(join(root,'data.json'),'source evidence');
  const frozen=snapshotInputs(root,['app.js','data.json']);
  assert.deepEqual(changedInputs(root,frozen),[]);
  writeFileSync(join(root,'app.js'),'parallel agent edit');
  assert.deepEqual(changedInputs(root,frozen),['app.js'],'late client edits cannot be stamped as deployed');
  unlinkSync(join(root,'data.json'));
  assert.deepEqual(changedInputs(root,frozen),['app.js','data.json'],'deleted inputs also invalidate the receipt');
  const git = (...args) => execFileSync('git', args, {cwd:root,stdio:'ignore'});
  git('init');
  mkdirSync(join(root,'public'));
  writeFileSync(join(root,'public','atlas.js'),'committed atlas');
  writeFileSync(join(root,'.gitignore'),'local.json\n');
  git('add','public/atlas.js','.gitignore');
  const release = snapshotRelease(root);
  assert.deepEqual(changedReleaseInputs(root,release),[]);
  writeFileSync(join(root,'public','local.json'),'late ignored asset');
  assert.deepEqual(changedReleaseInputs(root,release),['public/local.json'],'ignored assets still reach the asset uploader');
  writeFileSync(join(root,'public','atlas.js'),'late map change');
  assert.deepEqual(changedReleaseInputs(root,release),['public/atlas.js','public/local.json']);

} finally {rmSync(root,{recursive:true,force:true});}
console.log('PASS release snapshot: unchanged bytes pass; late mutation and deletion fail');
