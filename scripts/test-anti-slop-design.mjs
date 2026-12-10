// Objective contracts only. Responsive screenshot + independent review is a separate gate.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {currentResearchField,createResearchSession,researchFires} from '../public/research-session.js';
import {labelPosition} from '../public/research-labels.js';
// research.js imports the atlas synoptic module; the sandbox strips import
// statements, so the real module is injected here rather than stubbed. Without
// it, drawing the shared contour interval throws ISOBAR_STEP_HPA is not defined.
// The shared refusal reader is injected for the same reason: the sandbox has
// no module loader, and a stripped import must not read as a failed source.
import * as synoptic from '../public/synoptic.js';
import {readJson,isRefusalError,refusalMessage} from '../public/refusal.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=read('public/research.html'), css=read('public/jakarta-design.css'), js=read('public/research.js');
const style=html.match(/<style>([\s\S]*?)<\/style>/)[1];
assert.match(html,/href="\/jakarta-design\.css\?v=/,'Research shares the actual city design');
assert.match(html,/src="\/theme\.js\?v=/,'Research shares saved reading conditions');
const faces=[...css.matchAll(/@font-face\s*\{\s*font-family:\s*"([^"]+)"/g)].map(m=>m[1]);
assert.deepEqual(faces,['Universa Civic','Source Sans 3'],'two authored font families');
assert.match(style,/--sans:var\(--font-sans\)/,'body uses the shared reading family');
assert.match(style,/h1\{[^}]*var\(--font-display\)/,'Bayer face remains the display choice');
assert.doesNotMatch(style,/system-ui|-apple-system|BlinkMacSystemFont|border-radius|box-shadow|gradient/,'no isolated system design or depth ornaments');
assert.match(style,/html\{scroll-padding-top:52px\}/,'section anchors clear the sticky bar');
assert.doesNotMatch(js,/ui-monospace|Menlo|-apple-system/,'canvas text uses the same authored fonts');
assert.match(style,/p\{max-width:65ch\}/,'all Research prose has a reading measure');
assert.doesNotMatch(style,/repeat\(7/,'no seven narrow process columns');
// The metrics row must wrap to its contents and must not become a grid of
// equal framed tiles. The rule used to be checked for a `.status` class the
// page had already stopped using — a rule that governs nothing, guarded as
// if it were live. Each selector is now required to appear in the markup too,
// so a rule cannot pass by outliving the element it styles.
for(const selector of ['figures']) {
 const rule=style.match(new RegExp('\\.'+selector+'\\{([^}]+)'))[1];
 assert.match(html,new RegExp('class="[^"]*\\b'+selector+'\\b'),selector+' is styled by a rule it actually uses');
 assert.match(rule,/display:flex;flex-wrap:wrap/,'metrics wrap to their contents');
 assert.doesNotMatch(rule,/border-left|grid-template-columns/,'metrics are not equal framed tiles');
}
// A free-width wrap ends in an orphan. The narrow measure needs a column count
// that divides the item count, so the last row is never one thing alone.
const narrow=style.match(/@media \(max-width:760px\)\{([\s\S]*?)\n\}/)[1];
assert.match(narrow,/\.figures\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/,'four metrics become two columns, never 3 + 1');
assert.match(narrow,/\.contents\{display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/,'eight index entries become four columns, never 7 + 1');
assert.match(style,/\.maths\{display:grid;gap:24px\}/,'maths retain a sequential reading order');
assert.match(read('public/dashboard.css'),/\.warning p\{max-width:65ch\}/,'warning text no longer owns a nested scrollbar');
for(const id of ['field','flow','height-bars','figures','src-status','src-licence','src-licence-detail']) assert.match(html,new RegExp('id="'+id+'"'),'earned visual '+id+' remains');
for(const id of ['h-live','h-pipe','h-sat','h-height','h-maths','h-rules','h-src']) assert.match(html,new RegExp('id="'+id+'"'),'earned section '+id+' remains');
// The field's frame keeps its place whether or not the model answered. The old
// rule hid the whole stage, which left the reading column standing alone
// beside half a screen of nothing whenever the model did not answer. The
// frame now stays, says why it is empty, and draws nothing into it.
assert.match(html,/class="stage"/,'the field frame is present');
assert.doesNotMatch(html,/class="stage" hidden/,'the frame is reserved rather than removed when the model does not answer');
assert.match(html,/class="stage-note" id="field-note"/,'an empty frame says why it is empty');
assert.match(html,/<canvas id="field"[^>]*hidden/,'nothing is drawn into the frame until the model answers');
assert.match(js,/showField\(true\)/,'valid data restores the diagram');
assert.match(js,/if \(document.hidden \|\| !ctx \|\| !playing \|\| reduced\(\)\) return/,'animation is gated by intent and reduced motion');

// Execute the real Research client with one failed and one indefinitely slow source.
// A stalled file must not block other figures; a missing catalogue must never become 0.
const nodes=new Map();
const node=()=>({children:[],textContent:'',hidden:false,disabled:false,style:{},attributes:{},dataset:{},className:'',parentElement:{hidden:true},append(...n){this.children.push(...n)},replaceChildren(...n){this.children=n},setAttribute(k,v){this.attributes[k]=v},addEventListener(k,f){this[k]=f}});
const get=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)};
const links=[{href:'https://jakarta.nonarkara.org/atlas?lens=rain'}];
const root={dataset:{},lang:'id'};
const source=js.replace(/^import .* from .*;\n/gm,'');
const meta=node();
const doc={documentElement:root,getElementById:get,querySelectorAll:()=>links,querySelector:s=>s==='meta[name="description"]'?meta:null,createElement:()=>node(),createTextNode:text=>({textContent:text}),addEventListener(){}};
const fixture={count:123,height:{estimated:123}};
const context=vm.createContext({...synoptic,readJson,isRefusalError,refusalMessage,document:doc,currentResearchField,createResearchSession,researchFires,researchFires,location:{search:'?lang=en',href:'https://jakarta.nonarkara.org/research?lang=en'},localStorage:{getItem(){return null},setItem(){}},URL,URLSearchParams,AbortSignal,Date,console,window:{addEventListener(){}},getComputedStyle:()=>({getPropertyValue:()=> '#123747'}),fetch:async url=> {
 if(url.includes('transit'))return new Promise(()=>{});
 return {ok:!url.includes('source-catalog'),json:async()=>url.includes('buildings-stats')?fixture:null};
}});
vm.runInContext(source,context);
await new Promise(resolve=>setImmediate(resolve));
assert.equal(get('fig-buildings').textContent,'123','slow transit does not hold the building figure hostage');
assert.equal(get('figures').children[2].children[0].textContent,'—','failed catalogue is unknown, not 0 integrated');
assert.equal(get('figures').children[3].children[0].textContent,'—','failed catalogue is unknown, not 0 assessed');
assert.equal(get('field').hidden,true,'model outage draws nothing');
assert.equal(get('field-note').hidden,false,'the reserved frame says why it is empty');
assert.equal(get('field-motion').hidden,true,'no play control for an unavailable field');
assert.match(links[0].href,/lens=rain&lang=en/,'cross-page links retain lens and language');
assert.match(get('live-caption').textContent,/did not answer/,'outage is visible');

// Repeated slow-wind points must not overlap their time labels or leave the canvas.
const occupied=[{x:230,y:210,width:100,height:36}];
for(const [x,y] of [[220,210],[225,212],[230,214],[235,216]]) {
 const box=labelPosition(x,y,60,36,{width:1080,height:1080},occupied);
 assert.ok(box,'all four nearby time labels get a slot');
 assert.ok(!occupied.some(b=>box.x<b.x+b.width+6&&box.x+box.width+6>b.x&&box.y<b.y+b.height+6&&box.y+box.height+6>b.y),'label rectangles do not overlap');
 occupied.push(box);
}
assert.equal(labelPosition(0,0,100,100,{width:20,height:20},[]),null,'too small is explicitly unplaceable');
const edge=labelPosition(1070,1070,60,36,{width:1080,height:1080},[]);
assert.ok(edge.x+edge.width<=1076&&edge.y+edge.height<=1076,'edge labels stay inside');
const pkg=JSON.parse(read('package.json'));
assert.equal(pkg.scripts.test,'node scripts/run-tests.mjs','package.json delegates test suite to run-tests.mjs');
assert.match(read('scripts/run-tests.mjs'),/npm run audit:design/,'design contracts run in every full test/release');
assert.match(read('AGENTS.md'),/ANTI-SLOP-DESIGN/,'instructions travel with the repository');
console.log('PASS anti-slop contracts, preserved visuals, independent loading, truthful unknowns, motion and language continuity');

// ── A containing block on an ancestor silently hides the lens panel ────────
// .atlas-lens-popup is position:fixed and lives INSIDE the .atlas-lenses
// scroller. Any mask, filter, transform, perspective or contain on that
// ancestor establishes a containing block, which clips the panel to the 36px
// strip and makes it vanish from the page. This shipped once and every
// computed-style check still passed; only a screenshot caught it.
{
  const traps = /(^|[;\s])(?:-webkit-)?mask(?:-image)?\s*:|(^|[;\s])filter\s*:|(^|[;\s])transform\s*:|(^|[;\s])perspective\s*:|(^|[;\s])contain\s*:/;
  for (const block of css.split('}')) {
    const head = block.split('{')[0];
    if (!/\.atlas-lenses\b|#atlas-lens-evidence\b/.test(head)) continue;
    assert.doesNotMatch(block, traps,
      `no containing-block property on "${head.trim().slice(0, 60)}" — it would trap the fixed lens panel`);
  }
  console.log('PASS no ancestor of the fixed lens panel establishes a containing block');
}

// ── The evidence rail must state an order, not just sizes ─────────────────
// It once ran 13 / 12 / 12 / 11 — lens name, values, controls and caveats all
// within two pixels. Nothing could win, so the eye had no order to follow. A
// flat scale is not a quiet design; it is a missing hierarchy.
{
  // Match a selector as a whole token. Splitting the selector list on commas
  // means `.synoptic-toggles button` resolves to that rule, and `.synoptic-facts
  // dt` is never mistaken for `.synoptic-facts`.
  const rule = (sel, prop) => {
    let found = null;
    for (const block of css.split('}')) {
      const i = block.lastIndexOf('{');
      if (i < 0) continue;
      const sels = block.slice(0, i).split(',').map((x) => x.trim());
      if (!sels.some((x) => x === sel || x.endsWith(' ' + sel))) continue;
      const body = block.slice(i + 1);
      if (new RegExp(`${prop}\\s*:`).test(body)) found = body;
    }
    assert.ok(found, `the rail states ${prop} for ${sel}`);
    return found;
  };
  // Sizes are named tokens now (jakarta-design.css :root); resolve a token to
  // its first (root) definition so the ranks are still compared in px.
  const token = {};
  for (const m of css.matchAll(/(--type-[a-z]+)\s*:\s*(\d+)px/g)) if (!(m[1] in token)) token[m[1]] = +m[2];
  const px = (body, prop) => { const m = body.match(new RegExp(`${prop}\\s*:\\s*(?:(\\d+)px|var\\((--type-[a-z]+)\\))`)); return m ? (m[1] ? +m[1] : token[m[2]] ?? null) : null; };

  const title = rule('.synoptic-title', 'font-size');
  const facts = px(rule('.synoptic-facts', 'font-size'), 'font-size');
  const note  = px(rule('.synoptic-note', 'font-size'), 'font-size');
  const btn   = px(rule('.synoptic-toggles button', 'font-size'), 'font-size');

  const scale = [px(title, 'font-size'), facts, btn, note];
  for (const v of scale) assert.equal(typeof v, 'number', 'every rank resolves to a px size');
  for (let i = 1; i < scale.length; i++) {
    assert.ok(scale[i] < scale[i - 1], `rank ${i} (${scale[i]}px) sits below rank ${i - 1} (${scale[i - 1]}px)`);
  }
  assert.ok(scale[0] - scale[3] >= 3, `the rail states an order: ${scale.join(' / ')}`);

  // Labels sit below the values they name, or a number and its label arrive as
  // one undifferentiated block of grey.
  const dt = rule('.synoptic-facts dt', 'font-size');
  assert.ok(px(dt, 'font-size') < facts, 'a label is smaller than the value it names');
  console.log(`PASS evidence rail states an order (${scale.join(' / ')}), labels below their values`);
}

// ── An index that hides sections is a missing hierarchy ───────────────────
// The research page carried eight sections and its own contents nav linked
// five. The three it dropped included the height-provenance section, which
// holds the only graphic that renders without a network call. The guard above
// only ever asked whether an id existed, so it stayed green while a third of
// the page was unreachable from its own table of contents. Presence is not
// reachability: assert that every section answers to a link.
{
  const nav = html.match(/<nav class="contents"[\s\S]*?<\/nav>/)[0];
  const linked = new Set([...nav.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]));
  const sections = [...html.matchAll(/<section[^>]*aria-labelledby="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(sections.length >= 8, `the page keeps its sections (${sections.length} found)`);
  const orphans = sections.filter((id) => !linked.has(id));
  assert.deepEqual(orphans, [], `every section is reachable from the contents nav; orphans: ${orphans.join(', ')}`);
  const dead = [...linked].filter((id) => !sections.includes(id));
  assert.deepEqual(dead, [], `every contents link points at a real section; dangling: ${dead.join(', ')}`);

  // Both languages carry the same index, or the page is half navigable.
  const navIds = [...nav.matchAll(/<a href="#[^"]+"><span lang="id">[^<]*<\/span><span lang="en">[^<]*<\/span><\/a>/g)];
  assert.equal(navIds.length, sections.length, 'each contents entry carries both languages');
  console.log(`PASS research index reaches all ${sections.length} sections, bilingual`);
}

// ── The research page must be reachable from the map ──────────────────────
// It existed behind two clicks and was the one page nobody could get to from
// the atlas. This runs the real drawer block out of the layout script and
// inspects the tree it builds, so removing the link — or burying it inside a
// collapsed <details> — fails here rather than on someone's screen.
//
// The block lives in public/atlas-layout.js, not in the deferred client: the
// page's assembly runs before the first paint, so the reader's DOM is the DOM
// that was painted. A guard that reads the client instead would be guarding a
// file that no longer assembles anything.
{
  const app = read('public/atlas-layout.js');
  const block = app.slice(app.indexOf('const embedded = window.parent'), app.indexOf("document.getElementById('atlas-lens-evidence').append(lensPopup)"));
  assert.ok(block.length > 200, 'the atlas page-tools block is present');

  const made = [];
  const mk = (tag) => {
    // The real DOM reports tagName upper-case for HTML elements.
    const n = { tagName: String(tag).toUpperCase(), children: [], attrs: {}, className: '', textContent: '', dataset: {},
      append(...k) { this.children.push(...k); }, replaceChildren(...k) { this.children = k; } };
    Object.defineProperty(n, 'classList', { value: { add() {} } });
    made.push(n);
    return n;
  };
  const mapWrap = { children: [], append(...k) { this.children.push(...k); } };
  const body = { classList: { add() {} } };
  const host = {
    document: {
      body,
      documentElement: { classList: { add() {} } },
      createElement: mk,
      getElementById: (id) => ({ append() {}, style: {} }),
      querySelector: (s) => (s === '.atlas-map-wrap' ? mapWrap : null),
      querySelectorAll: () => [],
      addEventListener() {},
    },
    window: { parent: {}, addEventListener() {} },
  };
  vm.createContext(host);
  vm.runInContext(block, host);

  assert.equal(mapWrap.children.length, 1, 'the page-tools row is mounted once');
  const tools = mapWrap.children[0];
  assert.equal(tools.className, 'atlas-page-tools', 'the row carries its own hook');
  const link = tools.children.find((n) => n.tagName === 'A');
  assert.ok(link, 'the atlas offers a link out to the research page');
  assert.equal(link.attrs.href ?? link.href, '/research', 'the research link points at the research page');
  assert.equal(link.className, 'atlas-research-link', 'the research link is styleable as chrome');
  assert.ok(!link.closest, 'the link is built directly, not inherited from a collapsed control');
  const drawer = tools.children.find((n) => n.tagName === 'DETAILS');
  assert.ok(drawer, 'the existing evidence drawer still ships beside it');
  assert.equal(link.textContent, 'Research', 'the research page has exactly one name');
  assert.match(read('public/translations.js'), /"Research": "Riset"/, 'the research link is translated');
  console.log('PASS the atlas mounts a research door beside the evidence drawer, in both languages');
}

// ── A review's verdict must be read, not just its fixes applied ──────────
// An independent review returned DO NOT SHIP on 19 October. Its findings were
// fixed within the hour; its report was never opened again, so no finding was
// ever dispositioned and the ship decision was taken with the verdict unread.
// This guard makes the disposition a thing that exists, makes an unanswered
// finding a thing that fails, and keeps the receipt's numbers honest by
// checking them against the source they describe.
{
  const law = read('docs/ANTI-SLOP-DESIGN.md');
  assert.match(law, /A verdict must be read, not just its fixes applied/, 'the design law carries the rule about closing a review');

  let receipt = '';
  try {
    receipt = readFileSync(new URL('../docs/REVIEW-DISPOSITION-2026-10-19.md', import.meta.url), 'utf8');
  } catch {
    receipt = '';
  }
  assert.ok(receipt.length > 0, 'the review disposition receipt exists');

  // Every finding row must carry a disposition in its "Now" column. A row
  // that is blank, a dash, or a placeholder is an unanswered finding.
  const rows = receipt.split('\n').filter((l) => /^\|\s*\d+\s*\|/.test(l));
  assert.ok(rows.length >= 10, `the receipt answers every finding the review raised (${rows.length} rows)`);
  const SETTLED = /^(Fixed|Judged|Moot|Noted|Verified)/;
  const unanswered = rows.filter((l) => {
    const cells = l.split('|').map((c) => c.trim());
    // ['', '#', 'Finding', 'Verdict then', 'Now', 'Evidence', '']
    if (cells.length < 7) return true;
    return !SETTLED.test(cells[4].replace(/[*_`]/g, ''));
  });
  assert.deepEqual(
    unanswered.map((l) => l.split('|')[1].trim()),
    [],
    'no finding may be left unanswered or undispositioned',
  );

  // The receipt must name the build it was verified against, in the canonical
  // form. It is deliberately not required to equal the current build: a later
  // release re-stamps, and a receipt is a record of the build it measured.
  assert.match(receipt, /jakarta-atlas-\d{8}-\d+-[0-9a-f]{7}/, 'the receipt names the build it verified');

  // The receipt's numbers must still be true of the source they describe.
  // If the lede goes back to 65ch, "58 characters" becomes a lie and this
  // guard fails rather than letting the receipt rot.
  assert.match(style, /\.lede\{[^}]*max-width:55ch/, 'the lede is still capped at 55ch');
  assert.match(receipt, /58 characters/, 'the receipt records the lede measure it measured');
  assert.match(style, /h1\{[^}]*clamp\(26px,2\.3vw,32px\)/, 'the h1 clamp is unchanged');
  assert.match(style, /h2\{[^}]*clamp\(19px,1\.5vw,21px\)/, 'the h2 clamp is unchanged');
  assert.match(style, /\.big\{[^}]*clamp\(32px,3\.5vw,48px\)/, 'the hero clamp is unchanged');
  assert.match(receipt, /48px[\s\S]{0,40}32px[\s\S]{0,40}21px/, 'the receipt records the hierarchy it measured');
  assert.match(read('public/style.css'), /\.atlas-data p \{ max-width: 55ch; \}/, 'the data panel prose is still capped at 55ch');

  // The receipt must show its work: a verdict that was never answered in
  // writing is the exact failure this guard exists to prevent.
  assert.match(receipt, /Verdict then/, 'the receipt records the verdict it is answering');
  assert.match(receipt, /A fix without a disposition is not a closed review/, 'the receipt states the rule it enforces');
  console.log(`PASS a review verdict is answered: ${rows.length} findings dispositioned, none left unanswered, and its numbers still match the source`);
}

// ── House law across EVERY page and stylesheet (added 9 December 2026) ──────
// The checks above guard named surfaces. These guard the whole of public/, so a
// rounded corner, a gradient or a starter-pack font cannot land in a file no
// one thought to name. The counted ones are ratchets: the ceiling is today's
// number and may only go DOWN. Lower it in the same commit that removes one.
{
  const { readdirSync } = await import('node:fs');
  const names = readdirSync(new URL('../public/', import.meta.url));
  const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
  const sheets = names.filter((f) => /\.(css|html)$/.test(f)).map((f) => [f, strip(read('public/' + f))]);
  const all = sheets.map(([, s]) => s).join('\n');
  const values = (prop) => [...all.matchAll(new RegExp(prop + '\\s*:\\s*([^;}"]+)', 'g'))]
    .map((m) => m[1].replace(/!important/, '').trim());

  const radius = values('border-radius').filter((v) => !/^(0|0px|50%|none)$/.test(v));
  assert.deepEqual(radius, [], `radius is 0 except true circles (50%); found ${radius.join(', ')}`);
  assert.doesNotMatch(all, /gradient\(/, 'no gradient fills anywhere in public/');
  const shadows = values('box-shadow').filter((v) => !/^none$/.test(v) && !/\binset\b/.test(v));
  assert.deepEqual(shadows, [], `no drop shadows (inset hairlines only); found ${shadows.join(', ')}`);
  assert.doesNotMatch(all, /\b(Inter|Roboto|Poppins|Montserrat|Open Sans|Lato|Josefin Sans|Fraunces|Playfair)\b/,
    'no starter-pack or rejected font anywhere in public/');
  const families = [...new Set(values('font-family'))].filter((v) => v && !/^var\(--(font-sans|font-display|font-mono|mono)\b/.test(v));
  assert.deepEqual(families, [], `font-family goes through the font tokens only; found ${families.join(', ')}`);

  const code = names.filter((f) => /\.(html|js)$/.test(f)).map((f) => read('public/' + f)).join('\n');
  assert.doesNotMatch(code, /\p{Emoji_Presentation}/u, 'no emoji used as icons in public/');

  const ceiling = (label, n, max) => assert.ok(n <= max,
    `${label}: ${n} is above the ceiling of ${max}. Use a token instead, or remove one elsewhere.`);
  const sizes = new Set(values('font-size').filter((v) => !v.startsWith('var(')));
  ceiling('distinct literal font-size values (sizes are named in jakarta-design.css :root; only 0 may stay literal)', sizes.size, 1);
  const layers = new Set(values('z-index').filter((v) => /^-?\d+$/.test(v)));
  ceiling('distinct literal z-index values (layers are named in jakarta-design.css :root)', layers.size, 0);
  ceiling('!important declarations', (all.match(/!important/g) || []).length, 28);
  const looseHex = sheets.filter(([f]) => f.endsWith('.css'))
    .map(([, s]) => s.replace(/[^{}]*(:root|\[data-theme)[^{}]*\{[^{}]*\}/g, ''))
    .join('\n').match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  ceiling('hex colours outside the token blocks', looseHex.length, 11);
  console.log(`PASS house law across public/: radius 0, no gradient, no drop shadow, token fonts only, no emoji; ceilings font-size ${sizes.size}/1, z-index ${layers.size}/0, !important ${(all.match(/!important/g) || []).length}/28, loose hex ${looseHex.length}/11`);
}
