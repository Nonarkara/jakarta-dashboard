import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function isBrowserTransportError(log) {
  if (/\bAssertionError\b|^\s*(?:FAIL\b|Error:)|^\s*[1-9]\d* rendered defect/m.test(log)) return false;
  return /^(?:\w+\.\w+: (?:Target page, context or browser has been closed|Browser closed\.?|Protocol error \([^\n]+\): (?:Target closed|Connection closed))|FATAL: no Chrome at http:\/\/127\.0\.0\.1:\d+ and it would not start\. The audit cannot run\.)$/m.test(log);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = isBrowserTransportError(readFileSync(process.argv[2], 'utf8')) ? 0 : 1;
}
