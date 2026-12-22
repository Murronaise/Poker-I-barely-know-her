import { describe, expect, it, vi } from "vitest";
import { createSharedLookup } from "./shared-lookup";

function setup() {
  let send: (v: string | null) => void = () => {};
  const stop = vi.fn();
  const start = vi.fn((set: (v: string | null) => void) => {
    send = set;
    return stop;
  });
  return { lookup: createSharedLookup<string | null>(null, start), start, stop, send: (v: string | null) => send(v) };
}

describe("createSharedLookup", () => {
  it("does the work once, however many components ask", () => {
    const { lookup, start, stop, send } = setup();
    const a = vi.fn();
    const b = vi.fn();
    const offA = lookup.subscribe(a);
    const offB = lookup.subscribe(b);
    expect(start).toHaveBeenCalledTimes(1);

    send("g1");
    expect(lookup.get()).toBe("g1");
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);

    offA();
    expect(stop).not.toHaveBeenCalled();
    offB();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it("only tells anyone when the answer changes", () => {
    const { lookup, send } = setup();
    const a = vi.fn();
    lookup.subscribe(a);
    send("g1");
    send("g1");
    expect(a).toHaveBeenCalledTimes(1);
  });

  it("starts again for the next component, and ignores a late answer from before", () => {
    const { lookup, start } = setup();
    const off = lookup.subscribe(() => {});
    const late = start.mock.calls[0][0];
    off();
    late("old");
    expect(lookup.get()).toBeNull();

    lookup.subscribe(() => {});
    expect(start).toHaveBeenCalledTimes(2);
    start.mock.calls[1][0]("new");
    expect(lookup.get()).toBe("new");
  });
});
