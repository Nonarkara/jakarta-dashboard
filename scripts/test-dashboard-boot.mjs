// The dashboard client must boot. A top-level ReferenceError aborts the whole
// script: on 3 Nov 2026 an undefined `dedupeMasthead` reached production and the
// page lost its clock, its source status and every data section. Syntax checks
// passed; nothing had ever RUN the file. This does: every browser object is a
// permissive stand-in, so only a name the code never defined can fail it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const stub = () => new Proxy(function () {}, {
  get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : k === Symbol.iterator ? function* () {} : k === 'length' ? 0 : stub(),
  apply: () => stub(),
  construct: () => stub(),
  has: () => true,
});
const BROWSER = ['window', 'self', 'document', 'navigator', 'location', 'history', 'localStorage', 'sessionStorage',
  'fetch', 'MutationObserver', 'ResizeObserver', 'IntersectionObserver', 'matchMedia', 'getComputedStyle',
  'requestAnimationFrame', 'cancelAnimationFrame', 'CustomEvent', 'Event', 'AbortController', 'Image', 'Blob',
  'FormData', 'Headers', 'Request', 'Response', 'addEventListener', 'removeEventListener', 'dispatchEvent',
  'innerWidth', 'innerHeight', 'devicePixelRatio', 'performance', 'crypto', 'screen', 'HTMLElement', 'Element',
  'Node', 'DOMParser', 'XMLSerializer', 'CSS', 'queueMicrotask', 'structuredClone', 'alert', 'open', 'scrollTo',
  'visualViewport', 'BroadcastChannel', 'Worker', 'caches', 'indexedDB', 'Notification', 'EventSource', 'WebSocket'];
const globals = { console: { log() {}, warn() {}, error() {}, info() {} }, setTimeout: () => 0, clearTimeout() {},
  setInterval: () => 0, clearInterval() {} };
for (const name of BROWSER) globals[name] = stub();
const context = vm.createContext(globals);
const source = readFileSync(new URL('../public/dashboard.js', import.meta.url), 'utf8');
let failure = null;
try { vm.runInContext(source, context, { filename: 'dashboard.js' }); } catch (e) { failure = e; }
// A TypeError from a stand-in is the harness, not the client. An undefined name is the client.
const fatal = failure && failure.name === 'ReferenceError' ? failure : null;
assert.equal(fatal, null, `dashboard.js boots without an undefined name: ${fatal && fatal.message}`);

// The check must bite: the shipped defect, re-introduced, is refused.
let bite = null;
try { vm.runInContext(source + '\nnew MutationObserver(dedupeMasthead);', vm.createContext({ ...globals }), { filename: 'mutant.js' }); } catch (e) { bite = e; }
assert.equal(bite && bite.name, 'ReferenceError', 'the boot check refuses an undefined top-level name');
console.log('PASS dashboard boot: the client runs top to bottom, and an undefined name is refused');
// BMKG earthquake rows: shown verbatim under a label, and a "-" or empty field renders nothing.
assert.equal(typeof context.sourceRow, 'function', 'sourceRow is defined');
assert.equal(context.sourceRow('BMKG', '-'), '', 'a "-" field renders no row');
assert.equal(context.sourceRow('BMKG', '  '), '', 'an empty field renders no row');
assert.equal(context.sourceRow('BMKG', undefined), '', 'a missing field renders no row');
assert.match(context.sourceRow('BMKG', '71 km TimurLaut MALUKUBRTDAYA'), /BMKG: 71 km TimurLaut MALUKUBRTDAYA/, 'the source string is kept verbatim');
console.log('PASS earthquake rows: verbatim under a label, no row for "-" or empty');
// An outage names its feed (and since when, once a failure was recorded); a
// note that says only "data unavailable" leaves "Data 4/5" untraceable.
{
  const note = vm.runInContext("unavailable('/api/jakarta/alerts?lang=id')", context);
  assert.match(note, /BMKG peringatan: tidak tersedia\./, 'the outage names the feed: ' + note);
  vm.runInContext("failedSince.set('/api/jakarta/alerts', Date.parse('2026-12-09T07:05:00Z'))", context);
  const since = vm.runInContext("unavailable('/api/jakarta/alerts?lang=id')", context);
  assert.match(since, /BMKG peringatan: tidak tersedia sejak 14[.:]05 WIB\./, 'and since when, in WIB: ' + since);
  assert.match(vm.runInContext("unavailable()", context), /Data tidak tersedia/, 'a block with no feed keeps the generic note');
  console.log('PASS outage notes name the feed and the time it went down');
}


// The controller also needs real nodes: permissive browser stand-ins cannot
// detect a repair that deletes its inputs or breaks a disclosure's tag.
const html=readFileSync(new URL('../public/dashboard.html',import.meta.url),'utf8');
function dashboardMarkup(markup){
 const required=['language','atlas-theme','city-navigation','source-status','source-status-line','source-status-overview','source-status-rows','refresh','map-heading','map-status','city-map','basemap','clear-overlay'];
 for(const id of required)assert.equal((markup.match(new RegExp(' id="'+id+'"','g'))||[]).length,1,'one required controller node: '+id);
 assert.equal((markup.match(/<header\b[^>]*class="masthead"/g)||[]).length,1,'one source-owned masthead');
 assert.match(markup,/<details id="city-navigation"/,'Menu is a native disclosure');
 assert.doesNotMatch(markup,/class="city-version"/,'the version lives in the footer only, not beside JKTx');
}
dashboardMarkup(html);
for(const id of ['language','source-status','map-status'])assert.throws(()=>dashboardMarkup(html.replace(' id="'+id+'"','')),/required controller node/,'deleted controller node must fail');
assert.throws(()=>dashboardMarkup(html.replace('<details id="city-navigation"','<nav id="city-navigation"')),/native disclosure/);
assert.throws(()=>dashboardMarkup(html.replace('<main>','<header class="masthead"></header><main>')),/source-owned masthead/,'a real duplicate is refused at its source, not deleted at runtime');
console.log('PASS dashboard DOM contract: single header, valid Menu and all controller/source/map controls retained; original removals falsified');
