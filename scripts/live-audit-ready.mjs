// One more navigation when the document itself does not arrive. The retry is
// only for Playwright's navigation timeout. An assertion failure is not retried.
export async function gotoLive(page, url, options = {}) {
  const attempt = () => page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000, ...options });
  try {
    return await attempt();
  } catch (error) {
    if (error?.name !== 'TimeoutError') throw error;
    return attempt();
  }
}

// Signals the live audits wait on. A pending signal is not a pass and not a
// defect: the request the product itself is still willing to wait for has not
// finished. A terminal signal means the product has stopped waiting and said
// why. Callers retry a terminal or a deadline once, then keep the original
// assertion — a budget that never computes, or a flow that never starts, stays
// unverified.

// Context join is 15s and the rain profile after it is 20s. A 25s audit
// deadline declared the budget missing while that second request was still
// the product's own in-flight work.
export const POLDER_DEADLINE_MS = 45000;

// The haze wind fetch is allowed 50s. Air is 12s and the rain field is 20s.
// The deadline is the product's own abort, plus a short render margin.
export const FLOW_DEADLINE_MS = { wind10: 20000, syn850: 30000, haze850: 55000 };

// Runs in the page. Returns 'ready', 'terminal', or null while the section is
// still the product's own in-flight work. aria-busy stays set across the
// synchronous paint that says the account is unavailable before the rain
// request has started, so that paint is not a finished answer.
export function readPolderBudget() {
  if (document.querySelector('.budget-total')) return 'ready';
  const host = document.querySelector('.polder-budget');
  if (!host) return null;
  if (host.getAttribute('aria-busy') === 'true') return null;
  const text = host.innerText || '';
  if (/Joining boundary|Menggabungkan batas|Loading current hourly rain|Memuat hujan per jam/i.test(text)) return null;
  if (/Rainfall account unavailable|Neraca hujan tidak tersedia|No complete current rain profile|Tidak ada profil hujan terkini|join unavailable|Gabungan batas/i.test(text)) return 'terminal';
  return null;
}

// Runs in the page. The flow label is the assertion. Loading copy anywhere in
// the panel outranks a refusal printed for a different feed, so an auxiliary
// 429 cannot end the wait while the wind request is still the product's own.
export function readFlow(expected) {
  const label = document.querySelector('.flow-canvas')?.dataset.flow || '';
  if (expected && label === expected) return 'ready';
  const body = document.querySelector('#atlas-lens-body');
  const text = body?.innerText || '';
  if (/Loading the wind model|Memuat model angin|Loading the pressure model|Memuat model tekanan/i.test(text)) return null;
  // Haze evidence uses the same note class for receptor refusals and for a
  // standing limitation ("tidak mencakup sebagian besar Kalimantan"). Those
  // are not the wind field. Only the transport panel can end that wait.
  const selector = expected === 'haze850' ? '.transport-panel .synoptic-note'
    : expected === 'wind10' ? '#wind-field-section .note'
    : '.synoptic-note';
  const notes = body ? [...body.querySelectorAll(selector)].map(node => node.innerText || '') : [];
  const wind = notes.join('\n');
  if (/Request rate limited|Permintaan dibatasi|returned no usable field|tidak mengembalikan medan|wind model is unavailable|Model angin tidak tersedia|did not answer|tidak menjawab|No current field is available|Tidak ada medan terkini|older than 10 minutes|lebih lama dari 10 menit|does not cover this hour|tidak mencakup jam ini|Nothing is drawn in its place|Tidak ada yang digambar sebagai gantinya/i.test(wind)) return 'terminal';
  return null;
}
