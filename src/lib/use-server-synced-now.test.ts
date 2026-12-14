import { describe, expect, it } from "vitest";
import { computeClockOffset } from "./use-server-synced-now";

describe("computeClockOffset", () => {
  it("is 0 when there's no latency and no drift", () => {
    expect(computeClockOffset(1_000, 1_000, 1_000)).toBe(0);
  });

  it("is 0 for symmetric latency and no actual clock drift", () => {
    // Sent at 1000, server's clock (agreeing with the client) read 1050
    // when the request arrived, response received at 1100: round trip was
    // 100ms, so the server's reading is exactly at the midpoint.
    expect(computeClockOffset(1_050, 1_000, 1_100)).toBe(0);
  });

  it("recovers a known offset under symmetric latency", () => {
    // Client clock is 30s behind the server. 200ms round trip, split
    // evenly: request sent at local t=0, received at local t=200, so the
    // midpoint is local t=100. The server, 30s ahead, reads 30_100 at that
    // instant.
    const requestSentAtMs = 0;
    const responseReceivedAtMs = 200;
    const serverNowMs = 30_100;
    expect(computeClockOffset(serverNowMs, requestSentAtMs, responseReceivedAtMs)).toBe(30_000);
  });

  it("recovers a known negative offset (client clock ahead of the server)", () => {
    const requestSentAtMs = 5_000;
    const responseReceivedAtMs = 5_100; // midpoint 5_050
    const serverNowMs = 4_950; // server is 100ms "behind" the midpoint
    expect(computeClockOffset(serverNowMs, requestSentAtMs, responseReceivedAtMs)).toBe(-100);
  });

  it("still produces the documented midpoint estimate under asymmetric latency", () => {
    // Nothing in the function can detect asymmetry; it always assumes the
    // midpoint, by construction. With true one-way latencies of 10ms out
    // and 90ms back (round trip 100ms, sent at t=0, received at t=100), if
    // the server's clock exactly agrees with the client's, it would have
    // read 10 at the moment the request arrived — but the function has no
    // way to know that and reports the midpoint-based estimate instead.
    const requestSentAtMs = 0;
    const responseReceivedAtMs = 100;
    const serverNowAtArrival = 10; // "true" server time when the request actually arrived
    const midpointEstimate = (requestSentAtMs + responseReceivedAtMs) / 2; // 50
    expect(computeClockOffset(serverNowAtArrival, requestSentAtMs, responseReceivedAtMs)).toBe(
      serverNowAtArrival - midpointEstimate,
    );
    // i.e. -40, not 10 — the documented (imperfect, latency-assuming) estimate.
    expect(computeClockOffset(serverNowAtArrival, requestSentAtMs, responseReceivedAtMs)).toBe(-40);
  });

  it("handles non-integer midpoints (odd round-trip ms)", () => {
    expect(computeClockOffset(1_000, 0, 1)).toBe(999.5);
  });
});
