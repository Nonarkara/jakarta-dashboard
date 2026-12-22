import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FLOW_DEADLINE_MS, POLDER_DEADLINE_MS, gotoLive, readFlow, readPolderBudget } from './live-audit-ready.mjs';

function node(text, extras = {}) {
  return {
    innerText: text,
    textContent: text,
    dataset: extras.dataset || {},
    getAttribute: name => extras.attrs?.[name] ?? null,
    querySelectorAll: selector => (extras.notes || []).filter(note => !note.selector || note.selector === selector),
  };
}

function install(root) {
  globalThis.document = {
    querySelector: selector => root[selector] || null,
    querySelectorAll: () => [],
  };
}

const saved = globalThis.document;
try {
  install({ '.budget-total': node('11,196 m³'), '.polder-budget': node('Neraca hujan tidak tersedia', { attrs: { 'aria-busy': 'false' } }) });
  assert.equal(readPolderBudget(), 'ready', 'a computed total is the budget, including when an older unavailable sentence is still in the section');

  install({ '.polder-budget': node('Neraca hujan tidak tersedia', { attrs: { 'aria-busy': 'true' } }) });
  assert.equal(readPolderBudget(), null, 'the unavailable sentence painted while the rain request is still busy is not a finished answer');

  install({ '.polder-budget': node('Memuat hujan per jam terkini…', { attrs: { 'aria-busy': 'false' } }) });
  assert.equal(readPolderBudget(), null, 'the product\'s own loading copy keeps the budget pending');

  install({ '.polder-budget': node('Neraca hujan tidak tersedia. Tidak ada profil hujan terkini lengkap dalam 20 km.', { attrs: { 'aria-busy': 'false' } }) });
  assert.equal(readPolderBudget(), 'terminal', 'a settled section with no rain profile is terminal, not a zero budget');

  install({ '.polder-budget': node('Gabungan batas/konteks lahan tidak tersedia.', { attrs: { 'aria-busy': 'false' } }) });
  assert.equal(readPolderBudget(), 'terminal', 'a failed context join is terminal');

  install({});
  assert.equal(readPolderBudget(), null, 'a section that has not mounted is still pending');

  const flowCanvas = node('', { dataset: { flow: 'haze850' } });
  const refused = node('Request rate limited. Server retry interval: 47 seconds.');
  install({
    '.flow-canvas': flowCanvas,
    '#atlas-lens-body': node('Loading the wind model…\n' + refused.innerText, { notes: [refused] }),
  });
  assert.equal(readFlow('haze850'), 'ready', 'the flow label is the ready signal even while a refusal sentence remains');

  flowCanvas.dataset.flow = '';
  assert.equal(readFlow('haze850'), null, 'wind loading copy outranks an auxiliary refusal elsewhere in the panel');

  const windNote = node('The wind model returned no usable field. No path is drawn and no transport is implied.');
  windNote.selector = '.transport-panel .synoptic-note';
  const receptorNote = node('Permintaan dibatasi. Jeda coba ulang dari server: 47 detik.');
  receptorNote.selector = '.synoptic-note';
  globalThis.document.querySelector = selector => {
    if (selector === '.flow-canvas') return node('', { dataset: { flow: '' } });
    if (selector === '#atlas-lens-body') return node('98 detections', { notes: [windNote, receptorNote] });
    return null;
  };
  assert.equal(readFlow('haze850'), 'terminal', 'a wind section that has stopped without a field is terminal');
  windNote.innerText = 'Ke mana angin akan membawanya';
  assert.equal(readFlow('haze850'), null, 'a receptor refusal outside the transport panel does not end the haze flow wait');

  globalThis.document.querySelector = selector => {
    if (selector === '.flow-canvas') return node('', { dataset: { flow: 'wind10' } });
    if (selector === '#atlas-lens-body') return node('Request rate limited in the air summary', { notes: [] });
    return null;
  };
  assert.equal(readFlow('haze850'), null, 'a refusal outside the wind notes does not end a different flow\'s wait');

  assert.ok(FLOW_DEADLINE_MS.haze850 >= 50000, 'the haze wait covers the product\'s 50s synoptic abort');
  assert.ok(FLOW_DEADLINE_MS.syn850 >= 20000, 'the rain-field wait covers the product\'s 20s synoptic abort');
  assert.ok(FLOW_DEADLINE_MS.wind10 >= 12000, 'the air-field wait covers the product\'s 12s wind abort');
  assert.ok(POLDER_DEADLINE_MS >= 35000, 'the polder wait covers the 15s context join plus the 20s rain abort');

  const geometry = readFileSync(new URL('./geometry-audit.mjs', import.meta.url), 'utf8');
  assert.match(geometry, /polder budget did not compute/);
  assert.match(geometry, /flow "\$\{flow\}" did not start/);
  assert.match(geometry, /const settled = await page\.evaluate\(panelReadiness,\{expand:false\}\)/);
  assert.doesNotMatch(geometry, /waitForTimeout\(600\)/);
  assert.match(geometry, /retry polder budget/);
  assert.match(geometry, /retry flow/);

  const warning = readFileSync(new URL('./warning-browser-audit.mjs', import.meta.url), 'utf8');
  const capture = warning.slice(warning.indexOf('async function captureExport'), warning.indexOf('async function exportDownload'));
  const listener = capture.indexOf("page.waitForEvent('download'");
  const click = capture.indexOf('button.click()');
  assert.ok(listener > -1 && click > listener, 'the download listener is registered before the export click');
  assert.match(capture, /Promise\.all\(\[/);
  assert.match(capture, /page\.clock\.runFor\(26000\)/);
  assert.match(capture, /timeout: 45000/);
  assert.match(warning, /evidence\.warningStatus\.activeCount, 0/);
  assert.match(warning, /evidence\.selectedOverlay, null/);
  assert.match(warning, /return captureExport\(page\)/);

  const mapEdge = readFileSync(new URL('./map-edge-audit.mjs', import.meta.url), 'utf8');
  assert.ok(mapEdge.indexOf('const scaleClear') < mapEdge.indexOf("assert.equal(measured.scaleOverlap,0,'Quick jump leaves the scale clear')"), 'scale clearance is waited on before the overlap assertion');
  assert.match(mapEdge, /--atlas-scale-clearance/);
  assert.match(mapEdge, /Quick jump leaves the scale clear/);

  const rendered = readFileSync(new URL('./audit-rendered.mjs', import.meta.url), 'utf8');
  assert.match(rendered, /--use-angle=swiftshader/);
  assert.match(rendered, /--enable-unsafe-swiftshader/);
  assert.match(rendered, /no WebGL2/);
  assert.match(rendered, /no refusal paragraph to lengthen/);
  assert.doesNotMatch(rendered, /p\.dataset\.original=p\.textContent;p\.textContent=/);
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(app, /The 3D map is unavailable, so this lens cannot load mapped evidence/);
  assert.match(app, /if \(!mapInstance\) \{ renderLensEvidence\(\); return; \}/);

  let calls = 0;
  const flaky = { async goto() { calls += 1; if (calls === 1) { const error = new Error('navigation timed out'); error.name = 'TimeoutError'; throw error; } return 'arrived'; } };
  assert.equal(await gotoLive(flaky, 'https://jakarta.nonarkara.org'), 'arrived');
  assert.equal(calls, 2, 'a timed-out document load is tried once more');
  const broken = { async goto() { const error = new Error('certificate'); error.name = 'Error'; throw error; } };
  await assert.rejects(() => gotoLive(broken, 'https://jakarta.nonarkara.org'), /certificate/);

  console.log('PASS live audit ready: polder and flow phases, product deadlines, download listener before click, one navigation retry, assertions kept');
} finally {
  globalThis.document = saved;
}
