/**
 * STYLE.md's escape hatch, made real — and now testable.
 *
 * The allowlist was verified but never read for the first week of its life,
 * which made it decorative: a named choice that the checker still reported.
 * This module is the whole of the reading, so the tests can drive it without
 * launching a browser.
 *
 * Three rules, and they are not negotiable:
 *
 *   - S0 is never suppressible. Geometry that is actually broken is not a
 *     matter of taste, and a suppression that could hide it would make the gate
 *     a lie.
 *   - A suppression is listed, never silent. Every finding it swallows comes
 *     back in `suppressed` with the line that excused it.
 *   - A row may narrow itself by route, by VIEWPORT, by selector, by
 *     EVIDENCE, and by a measured FLOOR (evidenceMin). The last two exist because a coarse row hides more than it
 *     excuses: "MSH-03 on /research" would swallow every future hole on that
 *     page, and "MP-01 on /" would swallow a phone regression — the dashboard's
 *     map is 58% at 1440 and 90% at 390, and only the first is a decision.
 */
export function suppress(findings, route, entries, viewport) {
  const today = new Date().toISOString().slice(0, 10);
  const activeEntries = (entries || []).filter(({ expires }) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expires) || expires <= today) return false;
    const date = new Date(expires);
    return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === expires;
  });
  const kept = [];
  const suppressed = [];
  for (const f of findings) {
    const hit = activeEntries.find((e) => {
      if (f.severity === 'S0') return false;
      if (!(e.pattern || '').split(',').map((s) => s.trim()).includes(f.pattern)) return false;
      if (e.route && e.route !== route) return false;
      if (e.viewport !== undefined && Number(e.viewport) !== Number(viewport)) return false;
      if (e.selectorIncludes && !String(f.selector).includes(e.selectorIncludes)) return false;
      if (e.evidenceIncludes && !JSON.stringify(f.evidence || {}).includes(e.evidenceIncludes)) return false;
      // A row that excuses a measured value excuses that value, not every
      // worse one: "58% at 1440" must not also excuse 30% at 1440.
      for (const [k, min] of Object.entries(e.evidenceMin || {})) {
        const value = f.evidence?.[k];
        if (!Number.isFinite(value) || !Number.isFinite(min) || value < min) return false;
      }
      return true;
    });
    if (hit) suppressed.push({ ...f, suppressedBy: hit.styleQuote || hit.reason });
    else kept.push(f);
  }
  return { kept, suppressed };
}

/** The allowlist file's entries, or none when it cannot be read. */
export function readEntries(readFile) {
  try {
    return JSON.parse(readFile()).entries || [];
  } catch {
    return [];
  }
}
