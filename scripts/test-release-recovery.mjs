import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = mkdtempSync(join(tmpdir(), 'jakarta-release-recovery-'));
let tag;
const log = join(root, 'trace');
const run = (cmd,args,env={}) => spawnSync(cmd,args,{cwd:root,encoding:'utf8',env:{...process.env,...env}});
const git = (...args) => {
 const r = run('git',args);
 assert.equal(r.status,0,r.stderr);
 return r.stdout.trim();
};
const write = (path,contents) => writeFileSync(join(root,path),contents);
const trace = () => readFileSync(log,'utf8').trim().split('\n');
const local = name => new URL('./'+name,import.meta.url);
const release = (requested,mode) => run('bash',['scripts/deploy-live.sh','--verify-live',requested],{
 RELEASE_TEST_TRACE:log, RELEASE_TEST_MODE:mode, RELEASE_TEST_TAG:tag, RELEASE_AGENT:'test',
});

try {
 for (const path of ['public','scripts','docs/msh']) mkdirSync(join(root,path),{recursive:true});
 for (const name of ['deploy-live.sh','release-snapshot.mjs','is-browser-transport-error.mjs']) copyFileSync(local(name),join(root,'scripts',name));
 write('public/app.js','const ATLAS_BUILD_TAG = "previous";\n');
 write('package.json',JSON.stringify({scripts:Object.fromEntries(['smoke','smoke:api','smoke:dashboard'].map(n=>[n,'node scripts/mark.mjs '+n]))}));
 write('scripts/mark.mjs',"import {appendFileSync} from 'node:fs'; appendFileSync(process.env.RELEASE_TEST_TRACE,process.argv[2]+'\\n');");
 for (const name of ['smoke-official-networks','smoke-water-context','smoke-haze']) write('scripts/'+name+'.mjs',"process.argv[2]="+JSON.stringify(name)+"; await import('./mark.mjs');");
 write('scripts/verify-deployed-bytes.mjs',`
  process.argv[2]='deployed-bytes'; await import('./mark.mjs');
  if (process.env.EXPECTED_BUILD!==process.env.RELEASE_TEST_TAG || process.env.RELEASE_TEST_MODE==='wrong-edge') process.exit(4);
 `);
 write('scripts/audit-rendered.mjs',`
  import {readFileSync} from 'node:fs';
  process.argv[2]='rendered'; await import('./mark.mjs');
  const count=readFileSync(process.env.RELEASE_TEST_TRACE,'utf8').split('rendered').length-1;
  if (process.env.RELEASE_TEST_MODE==='product-failure') { console.error('AssertionError: controls missing'); process.exit(3); }
  if (process.env.RELEASE_TEST_MODE==='chrome-loss' && count===1) { console.error('page.goto: Target page, context or browser has been closed'); process.exit(1); }
 `);
 write('scripts/msh-evidence.mjs',`
  import {mkdirSync,writeFileSync} from 'node:fs';
  const dest=process.argv[3];
  process.argv[2]='capture'; await import('./mark.mjs');
  mkdirSync(dest,{recursive:true});
  writeFileSync(dest+'/MSH-EVIDENCE.md',process.env.EXPECTED_BUILD+'\\n');
  if (process.env.RELEASE_TEST_MODE==='interrupted') process.exit(1);
 `);
 write('docs/msh/MSH-EVIDENCE.md','previous evidence\n');
 write('.gitignore','trace\n');
 git('init','-q','-b','main');
 git('config','user.name','Test');
 git('config','user.email','test@example.invalid');
 git('add','.');
 git('commit','-qm','release source');
 tag = 'jakarta-atlas-20261211-1000000000-'+git('rev-parse','--short=7','HEAD');
 const stamp = () => write('public/app.js','const ATLAS_BUILD_TAG = "'+tag+'";\n');
 git('switch','-qc','body-only');
 stamp();
 git('commit','-qam','docs: mention a stamp','-m','chore: stamp build '+tag);
 write('trace','');
 assert.notEqual(release(tag,'ok').status,0,'a stamp mention in the body is insufficient');
 assert.equal(readFileSync(log,'utf8'),'');
 git('switch','-q','main');
 stamp();
 git('commit','-qam','chore: stamp build '+tag);
 assert.notEqual(release(tag.replace('1000000000','1000000001'),'ok').status,0,'a mismatch at checkout refuses all tests and deployment');
 assert.equal(readFileSync(log,'utf8'),'');
 assert.notEqual(release(tag,'wrong-edge').status,0);
 assert.deepEqual(trace(),['deployed-bytes'],'an edge mismatch prevents evidence publication');
 write('trace','');
 assert.notEqual(release(tag,'product-failure').status,0);
 assert.equal(trace().filter(line=>line==='rendered').length,1,'a semantic failure is not retried');
 write('trace','');
 assert.notEqual(release(tag,'interrupted').status,0);
 assert.equal(readFileSync(join(root,'docs/msh/MSH-EVIDENCE.md'),'utf8'),'previous evidence\n','interrupted capture leaves previous evidence intact');
 assert.equal(existsSync(join(root,'.git/jakarta-deploy.lock')),false,'recovery clears the lock');
 write('trace','');
 const retry=release(tag,'chrome-loss');
 assert.equal(retry.status,0,retry.stderr+retry.stdout);
 assert.equal(trace().filter(line=>line==='rendered').length,2);
 assert.equal(readFileSync(join(root,'docs/msh/MSH-EVIDENCE.md'),'utf8'),tag+'\n');
 assert.equal(git('status','--porcelain'),'');
 const evidenceHead = git('rev-parse','HEAD');
 assert.equal(release(tag,'ok').status,0,'repeated recovery with identical evidence is successful');
 assert.equal(git('rev-parse','HEAD'),evidenceHead,'identical evidence does not create another commit');
 console.log('PASS release recovery: same-build guard, edge mismatch, preserved previous capture, infrastructure retry and no deployment');
} finally {
 rmSync(root,{recursive:true,force:true});
}
