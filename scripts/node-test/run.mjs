// Runs src/**/*.test.ts with plain Node: node --experimental-strip-types --no-warnings --import ./scripts/node-test/register.mjs scripts/node-test/run.mjs [filter]
// For Linux sandboxes where vitest's Windows-only native parts can't load. vitest stays the real runner.
import { readdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const files = [];
(function walk(d) { for (const e of readdirSync(d, { withFileTypes: true })) {
  const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith(".test.ts")) files.push(p); } })(path.join(root, "src"));
const filter = process.argv[2];
const shim = await import(pathToFileURL(path.join(root, "scripts/node-test/vitest-shim.mjs")).href);
let pass = 0, fail = 0;
for (const f of files.sort()) {
  if (filter && !f.includes(filter)) continue;
  const start = shim.tests.length;
  try { await import(pathToFileURL(f).href); } catch (e) { fail++; console.log(`LOAD FAIL ${path.relative(root, f)}: ${e.message}`); continue; }
  for (const t of shim.tests.slice(start)) {
    try { await t.fn(); pass++; } catch (e) { fail++; console.log(`FAIL ${path.relative(root, f)} :: ${t.name}\n   ${e.message.split("\n")[0]}`); }
  }
}
console.log(`\n${pass} passed, ${fail} failed, ${files.length} files`);
process.exit(fail ? 1 : 0);
