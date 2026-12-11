// THE ATLAS LAYOUT — assembled before the first paint.
//
// This block used to run at the end of app.js, which is a DEFERRED script:
// it ran after the HTML was parsed and after the map's client had begun, a
// third of a second after the page had already been painted. The atlas
// therefore existed in two states. The first state was the static markup —
// the City watch section where the markup put it, no tools row, no lens
// popup, the environment and data sections still standing below the map.
// The second state was the real page: one right-hand row of page-level
// doors over the map, the evidence popup on the lens strip, and every
// section carried into the "Data & sources" drawer.
//
// Two things were wrong with that, and both were measured rather than
// argued about.
//
// One: the reader saw the first state. For a quarter of a second the map
// had its own column of chrome that it does not have a moment later, and the
// page grew and shrank under them.
//
// Two: the spatial gate measured whichever state it happened to catch. The
// same build, swept twice, reported the City watch as a hole in one run and
// the tools row as a hole in the next, and a gate whose verdict flips on a
// coin is a gate nobody can read.
//
// So the layout is assembled here, in a classic script at the end of the
// body: it blocks parsing, runs before the first paint, and the page has
// exactly one state. The DOM it builds is the DOM a reader gets.
//
// The script is deliberately small and has no dependencies: it moves nodes
// and creates two of them. The map, the data and the translations are not
// its business, and none of them are its prerequisites.
(function () {
  'use strict';
  const embedded = window.parent !== window;
  document.body.classList.add('atlas-workbench');
  if (embedded) {
    document.body.classList.add('atlas-embedded');
    document.documentElement.classList.add('atlas-embedded-root');
  }
  // The three sections below the map live in the drawer from the first
  // paint; the stylesheet hides them where they stand until they are moved.
  const drawer = document.createElement('details');
  drawer.className = 'atlas-embedded-drawer';
  const summary = document.createElement('summary');
  summary.textContent = 'Data & sources';
  const body = document.createElement('div');
  body.className = 'atlas-embedded-evidence';
  for (const selector of (embedded ? ['.atlas-menu-body', '#atlas-environment', '#atlas-data', '.atlas-footer'] : ['#atlas-environment', '#atlas-data', '.atlas-footer'])) {
    const node = document.querySelector(selector);
    if (node) body.append(node);
  }
  drawer.append(summary, body);
  // The research page existed behind two clicks (Controls → How it is built) and
  // was the only page in the product nobody could reach from the map. It shares
  // the drawer's corner: one right-hand row, two page-level doors, and the row
  // was already occupied, so the map loses no height to it.
  const tools = document.createElement('div');
  tools.className = 'atlas-page-tools';
  const watch = document.getElementById('atlas-watch');
  if (watch) tools.append(watch);
  const researchLink = document.createElement('a');
  researchLink.className = 'atlas-research-link';
  researchLink.dataset.atlasResearch = '';
  researchLink.href = '/research';
  researchLink.textContent = 'Research';
  // Embedded, the dashboard masthead (and its phone Menu) already links the
  // research page; a second door on the map would open the same page twice.
  researchLink.hidden = embedded;
  tools.append(researchLink, drawer);
  document.querySelector('.atlas-map-wrap').append(tools);
  // On a phone the standalone atlas had three control clusters over the map on
  // load. At 430px and below the city watch moves to the top of the Controls
  // menu, and the floating research door steps aside because that menu already
  // links the research page. Embedded, the dashboard owns its own menu, so
  // nothing moves there.
  const menuBody = document.querySelector('#atlas-menu .atlas-menu-body');
  if (!embedded && watch && menuBody) {
    const phone = window.matchMedia('(max-width: 430px)');
    const place = () => {
      if (phone.matches) menuBody.prepend(watch); else tools.prepend(watch);
      researchLink.hidden = phone.matches;
    };
    place();
    phone.addEventListener('change', place);
  }
  const context = document.createElement('div');
  context.className = 'atlas-lens-context';
  context.append(document.getElementById('atlas-lens-title'), document.getElementById('atlas-lens-description'));
  const lensPopup = document.createElement('div');
  lensPopup.className = 'atlas-lens-popup';
  lensPopup.append(context, document.getElementById('atlas-lens-body'));
  document.getElementById('atlas-lens-evidence').append(lensPopup);
  // The lens strip scrolls; the "‹ ›" pair beside it says so. Each half shows only
  // when there is more strip in its direction, and the pressed lens is always
  // brought into the strip (never scrollIntoView: inside the dashboard's iframe
  // that would scroll the parent page too).
  const strip = document.querySelector('.atlas-lenses');
  const cue = strip && strip.parentElement.querySelector('.lens-scroll');
  if (cue) {
    const [back, next] = cue.querySelectorAll('button');
    const update = () => {
      const max = strip.scrollWidth - strip.clientWidth;
      back.hidden = strip.scrollLeft <= 1;
      next.hidden = max <= 1 || strip.scrollLeft >= max - 1;
    };
    const reveal = (button) => {
      const left = button.offsetLeft, right = left + button.offsetWidth;
      const evidenceWidth = document.querySelector('#atlas-lens-evidence > summary').offsetWidth;
      if (left < strip.scrollLeft + evidenceWidth || right > strip.scrollLeft + strip.clientWidth) {
        strip.scrollLeft = left - evidenceWidth - (strip.clientWidth - evidenceWidth - button.offsetWidth) / 2;
      }
      update();
    };
    cue.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-scroll]');
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (button) strip.scrollBy({ left: Number(button.dataset.scroll) * strip.clientWidth * 0.8, behavior: reduced ? 'instant' : 'smooth' });
    });
    const lenses = [...strip.querySelectorAll('button[data-lens]')];
    strip.addEventListener('focusin', ({ target }) => {
      if (lenses.includes(target)) reveal(target);
    });
    strip.addEventListener('keydown', (event) => {
      const index = lenses.indexOf(event.target);
      if (index < 0 || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const step = event.key === 'ArrowLeft' ? -1 : 1;
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? lenses.length - 1
        : (index + step + lenses.length) % lenses.length;
      lenses[next].focus({ preventScroll: true });
    });
    const revealPressed = () => {
      const pressed = strip.querySelector('button[data-lens][aria-pressed="true"]');
      if (pressed) reveal(pressed);
      else update();
    };
    window.addEventListener('atlas:air-reflow', () => requestAnimationFrame(revealPressed));
    strip.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', () => requestAnimationFrame(revealPressed));
    window.addEventListener('atlas:language', () => requestAnimationFrame(update));
    new MutationObserver((records) => {
      for (const record of records) if (record.target.getAttribute('aria-pressed') === 'true') reveal(record.target);
    }).observe(strip, { subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
    requestAnimationFrame(() => { const pressed = strip.querySelector('button[data-lens][aria-pressed="true"]'); pressed ? reveal(pressed) : update(); });
    if (document.fonts) document.fonts.ready.then(update);
  }
  // Enlarged mobile text needs a single scrollable Air evidence panel.
  if (typeof ResizeObserver !== 'undefined') {
    const evidence = document.getElementById('atlas-lens-evidence');
    const summary = evidence?.querySelector('summary');
    const quick = document.getElementById('atlas-areas');
    const layers = document.querySelector('.atlas-layers summary');
    const sources = document.querySelector('.atlas-embedded-drawer > summary');
    const narrow = window.matchMedia('(max-width: 700px)');
    function fitAirEvidence() {
      if (!summary || !quick) return;
      const style = getComputedStyle(summary);
      // Mobile text enlargement changes the rendered size; the authored token
      // still gives the size at which the ordinary map-edge readouts fit.
      const reflow = narrow.matches && parseFloat(style.fontSize) > 1.4 * parseFloat(style.getPropertyValue('--type-small'));
      const changed = reflow !== document.body.hasAttribute('data-air-reflow');
      document.body.toggleAttribute('data-air-reflow', reflow);
      if (reflow && document.body.dataset.lens === 'air') {
        document.body.style.setProperty('--air-evidence-width', Math.ceil(summary.getBoundingClientRect().width) + 'px');
        const observation = document.querySelector('#atlas-observation-hud summary');
        const top = Math.max(...[summary, layers, sources, observation].filter(node => node?.checkVisibility())
          .map(node => node.getBoundingClientRect().bottom));
        document.body.style.setProperty('--air-evidence-top', Math.ceil(top + 4) + 'px');
        document.body.style.setProperty('--air-evidence-bottom', Math.ceil(innerHeight - quick.getBoundingClientRect().top + 4) + 'px');
      }
      if (changed) window.dispatchEvent(new Event('atlas:air-reflow'));
    }
    const observer = new ResizeObserver(fitAirEvidence);
    for (const node of [summary, quick, layers, sources, document.getElementById('atlas-observation-hud')]) {
      if (node) observer.observe(node);
    }
    const activeAir = () => document.body.hasAttribute('data-air-reflow') && document.body.dataset.lens === 'air';
    document.addEventListener('toggle', ({ target }) => {
      if (!activeAir() || !target.open) return;
      const drawers = [evidence, quick?.querySelector('details'), layers?.parentElement, sources?.parentElement,
        document.querySelector('#atlas-observation-hud details')];
      if (!drawers.includes(target)) return;
      for (const sibling of drawers) if (sibling && sibling !== target) sibling.open = false;
      fitAirEvidence();
    }, true);
    narrow.addEventListener('change', fitAirEvidence);
    new MutationObserver(fitAirEvidence).observe(document.body, { attributes:true, attributeFilter:['data-lens'] });
  }
})();
