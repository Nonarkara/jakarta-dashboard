// Playwright, resolved once.
//
// Four browser gates used to name an absolute path into a sibling checkout's
// node_modules. That works on the machine that wrote them and nowhere else:
// CI has no such checkout, so the chrome census could not run in CI at all,
// and a fresh clone could not run the browser gates either.
//
// Playwright is a devDependency of this repository now, and this file is the
// only place that decides where it comes from. playwright-core is enough:
// the gates drive the Chrome that is already installed on the machine, so
// nothing needs to download a browser.
import { existsSync } from 'node:fs';

const CANDIDATES = [
  process.env.PLAYWRIGHT_MODULE,
  process.env.PLAYWRIGHT_PATH,
  'playwright-core',
].filter(Boolean);

/**
 * The chromium object, from wherever Playwright turns out to live.
 * Throws with every place it looked, so a missing install says where it
 * looked instead of "cannot find module".
 */
export async function loadChromium() {
  const tried = [];
  for (const candidate of CANDIDATES) {
    try {
      const module = await import(candidate);
      if (module?.chromium) return module.chromium;
      tried.push(`${candidate} — loaded, but it exports no chromium`);
    } catch (error) {
      tried.push(`${candidate} — ${String(error?.message || error).split('\n')[0]}`);
    }
  }
  throw new Error(
    'no Playwright found. Looked in:\n  ' + tried.join('\n  ') +
    '\nInstall it with: npm i --save-dev playwright-core' +
    '\n(or point PLAYWRIGHT_MODULE at an existing install)',
  );
}

export function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ].filter(Boolean);
  const executable = candidates.find(candidate => existsSync(candidate));
  if (!executable) throw new Error('Chrome is unavailable. Set CHROME_PATH to an installed Chrome or Chromium.');
  return executable;
}
