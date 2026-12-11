// Resolve hooks so plain Node (with --experimental-strip-types) can load the
// app's .ts tests: "vitest" -> local shim, "@/x" -> src/x, extensionless paths.
import { existsSync, statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const exts = [".ts", ".tsx", ".mts", ".js", ".mjs"];
function tryFile(p) {
  if (existsSync(p) && statSync(p).isFile()) return p;
  for (const e of exts) if (existsSync(p + e)) return p + e;
  for (const e of exts) if (existsSync(path.join(p, "index" + e))) return path.join(p, "index" + e);
  return null;
}
export async function resolve(spec, ctx, next) {
  if (spec === "vitest") return { url: pathToFileURL(path.join(here, "vitest-shim.mjs")).href, shortCircuit: true };
  let base = null;
  if (spec.startsWith("@/")) base = path.join(root, "src", spec.slice(2));
  else if ((spec.startsWith("./") || spec.startsWith("../")) && ctx.parentURL?.startsWith("file:"))
    base = path.resolve(path.dirname(fileURLToPath(ctx.parentURL)), spec);
  if (base) { const f = tryFile(base); if (f) return { url: pathToFileURL(f).href, shortCircuit: true }; }
  try { return await next(spec, ctx); }
  catch (e) { if (!spec.startsWith(".") && !spec.startsWith("/") && !spec.endsWith(".js")) return next(spec + ".js", ctx); throw e; }
}
