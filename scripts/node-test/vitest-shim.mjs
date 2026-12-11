// Minimal stand-in for the parts of vitest the tests use.
import { isDeepStrictEqual, inspect } from "node:util";
export const tests = [];
const stack = [];
export function describe(name, fn) { stack.push(name); try { fn(); } finally { stack.pop(); } }
export function it(name, fn) { tests.push({ name: [...stack, name].join(" > "), fn }); }
export const test = it;
it.each = test.each = (rows) => (name, fn) => rows.forEach((r, i) => it(`${name} [${i}]`, () => fn(...(Array.isArray(r) ? r : [r]))));
const show = (v) => inspect(v, { depth: 6 });
function matchObj(a, e) {
  if (e && typeof e === "object" && !Array.isArray(e)) {
    if (!a || typeof a !== "object") return false;
    return Object.keys(e).every((k) => matchObj(a[k], e[k]));
  }
  if (Array.isArray(e)) return Array.isArray(a) && a.length === e.length && e.every((x, i) => matchObj(a[i], x));
  return isDeepStrictEqual(a, e);
}
function strip(v) { return v === undefined ? v : JSON.parse(JSON.stringify(v, (k, x) => x === undefined ? undefined : x)); }
export function expect(actual) {
  const make = (neg) => {
    const ok = (cond, msg) => { if (neg ? cond : !cond) throw new Error((neg ? "NOT " : "") + msg); };
    return {
      toBe: (e) => ok(Object.is(actual, e), `expected ${show(actual)} toBe ${show(e)}`),
      toEqual: (e) => ok(isDeepStrictEqual(strip(actual), strip(e)), `expected ${show(actual)} toEqual ${show(e)}`),
      toStrictEqual: (e) => ok(isDeepStrictEqual(actual, e), `expected ${show(actual)} toStrictEqual ${show(e)}`),
      toBeNull: () => ok(actual === null, `expected ${show(actual)} toBeNull`),
      toBeUndefined: () => ok(actual === undefined, `expected ${show(actual)} toBeUndefined`),
      toBeDefined: () => ok(actual !== undefined, `expected defined`),
      toBeTruthy: () => ok(!!actual, `expected ${show(actual)} truthy`),
      toBeFalsy: () => ok(!actual, `expected ${show(actual)} falsy`),
      toContain: (e) => ok(actual?.includes?.(e), `expected ${show(actual)} toContain ${show(e)}`),
      toHaveLength: (n) => ok(actual?.length === n, `expected length ${actual?.length} toBe ${n}`),
      toMatchObject: (e) => ok(matchObj(actual, e), `expected ${show(actual)} toMatchObject ${show(e)}`),
      toMatch: (r) => ok(typeof r === "string" ? actual.includes(r) : r.test(actual), `expected ${show(actual)} toMatch ${r}`),
      toBeGreaterThan: (n) => ok(actual > n, `expected ${actual} > ${n}`),
      toBeGreaterThanOrEqual: (n) => ok(actual >= n, `expected ${actual} >= ${n}`),
      toBeLessThan: (n) => ok(actual < n, `expected ${actual} < ${n}`),
      toBeLessThanOrEqual: (n) => ok(actual <= n, `expected ${actual} <= ${n}`),
      toBeCloseTo: (n, d = 2) => ok(Math.abs(actual - n) < Math.pow(10, -d) / 2, `expected ${actual} closeTo ${n}`),
      toThrow: (m) => { let t = false, err; try { actual(); } catch (e) { t = true; err = e; }
        ok(t && (!m || (typeof m === "string" ? String(err?.message).includes(m) : m.test?.(err?.message) ?? true)), `expected function to throw ${m ?? ""}`); },
    };
  };
  const m = make(false); m.not = make(true); return m;
}
export const vi = new Proxy({}, { get: (_, k) => { throw new Error(`vi.${String(k)} is not supported by the node test shim`); } });
export const beforeEach = () => { throw new Error("beforeEach not supported by shim"); };
