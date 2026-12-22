import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

vi.mock("@/lib/bank-holidays", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./bank-holidays")>()),
  loadBankHolidays: vi.fn(),
}));

import { loadBankHolidays } from "@/lib/bank-holidays";
import { calendarNights } from "./calendar-nights";
import { topUpCalendars } from "./calendar-top-up";

const mockedHolidays = vi.mocked(loadBankHolidays);

type Night = { poll_id: string; game_date: string };
type Fail = { table: string; method: string; message: string };

/** Just enough of a database to add nights to: filters, and "ignore doubles". */
function makeSb(polls: { id: string; notes: string | null; weekend_start_date: string }[], nights: Night[], fail?: Fail) {
  const saved: Record<string, unknown>[] = [];
  const from = (table: string) => {
    let rows: Record<string, unknown>[] = table === "polls" ? [...polls] : [...nights];
    let method = "select";
    const q = {
      select: () => q,
      in: (col: string, values: unknown[]) => ((rows = rows.filter((r) => values.includes(r[col]))), q),
      eq: (col: string, value: unknown) => ((rows = rows.filter((r) => r[col] === value)), q),
      gte: (col: string, value: string) => ((rows = rows.filter((r) => String(r[col]) >= value)), q),
      upsert: (input: Record<string, unknown>[], options: { onConflict: string; ignoreDuplicates: boolean }) => {
        expect(options).toEqual({ onConflict: "poll_id,game_date", ignoreDuplicates: true });
        method = "upsert";
        if (fail?.method !== "upsert") saved.push(...input);
        return q;
      },
      then: (resolve: (v: unknown) => unknown) => {
        const failed = fail?.table === table && fail.method === method;
        return Promise.resolve(failed ? { data: null, error: { message: fail.message } } : { data: rows, error: null }).then(resolve);
      },
    };
    return q;
  };
  return { sb: { from } as unknown as SupabaseClient, saved };
}

const calendar = (year: number) => ({ id: `cal-${year}`, notes: `Yearly Calendar ${year}`, weekend_start_date: `${year}-01-01` });
const HOLIDAYS = new Map([
  ["2026-12-28", "Boxing Day"],
  ["2027-01-01", "New Year’s Day"],
  ["2027-01-04", "2nd January"],
  ["2027-08-02", "Summer bank holiday"],
]);
/** Both years as they'd be if only `without` had been missed. */
const filled = (...without: string[]): Night[] =>
  [2026, 2027].flatMap((year) =>
    calendarNights(year, HOLIDAYS)
      .filter((n) => !without.includes(n.game_date))
      .map((n) => ({ poll_id: `cal-${year}`, game_date: n.game_date })),
  );

beforeEach(() => {
  mockedHolidays.mockReset().mockResolvedValue(HOLIDAYS);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("topUpCalendars", () => {
  it("adds a night the calendar missed, ready to vote on", async () => {
    const { sb, saved } = makeSb([calendar(2026), calendar(2027)], filled("2027-01-03"));
    await expect(topUpCalendars(sb, "2026-12-22")).resolves.toEqual({ added: ["2027-01-03"] });
    expect(saved).toEqual([
      {
        poll_id: "cal-2027",
        game_date: "2027-01-03",
        start_time: "19:30:00",
        label: "Sunday (bank holiday Monday)",
        is_bank_holiday: true,
      },
    ]);
  });

  it("does nothing when no night is missing", async () => {
    const { sb, saved } = makeSb([calendar(2026), calendar(2027)], filled());
    await expect(topUpCalendars(sb, "2026-12-22")).resolves.toEqual({ added: [] });
    expect(saved).toEqual([]);
  });

  it("leaves out nights that have been, or are too close to plan for", async () => {
    const missed = filled("2026-12-04", "2026-12-26", "2026-12-27", "2026-12-31");
    const { sb } = makeSb([calendar(2026), calendar(2027)], missed);
    await expect(topUpCalendars(sb, "2026-12-24")).resolves.toEqual({ added: ["2026-12-27", "2026-12-31"] });
  });

  it("never touches an old weekend poll or a year nobody has set up", async () => {
    const old = { id: "old", notes: "First weekend", weekend_start_date: "2027-01-01" };
    const { sb, saved } = makeSb([calendar(2026), old], filled());
    await expect(topUpCalendars(sb, "2026-12-22")).resolves.toEqual({ added: [] });
    expect(saved).toEqual([]);
  });

  it("adds nothing when the list of bank holidays can't be read", async () => {
    mockedHolidays.mockResolvedValue(new Map());
    const { sb, saved } = makeSb([calendar(2027)], []);
    await expect(topUpCalendars(sb, "2026-12-22")).resolves.toEqual({ added: [], skipped: "bank holidays didn't load" });
    expect(saved).toEqual([]);
  });

  it("reports a database problem instead of stopping the rest of the morning's jobs", async () => {
    const broken = makeSb([calendar(2026), calendar(2027)], filled("2027-01-03"), {
      table: "poll_options",
      method: "upsert",
      message: "db down",
    });
    await expect(topUpCalendars(broken.sb, "2026-12-22")).resolves.toEqual({ added: [], error: "adding nights: db down" });
  });
});
