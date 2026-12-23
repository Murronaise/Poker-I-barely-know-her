// Did a cron run really succeed? (pure, no I/O)
//
// The crons catch their own step failures and still return a summary, so the
// "Last run" status has to be worked out from that summary. "Nothing to do"
// and "nobody subscribed" (nothing sent, no errors) are not failures.

import type { CronRunResult } from "@/lib/cron-run";

type SendStep = {
  skipped?: boolean;
  reason?: string;
  error?: string;
  sent?: number;
  errors?: string[];
};

type ConfirmResult = {
  ok: boolean;
  date?: string;
  yes?: { recipients?: number; sent?: number };
  others?: { recipients?: number; sent?: number };
  errors?: string[];
};

function outcome(failures: string[]): CronRunResult {
  return failures.length === 0 ? { ok: true } : { ok: false, error: failures.join("; ") };
}

/** A reminder step failed outright, or hit errors and delivered nothing. */
function sendStepFailures(name: string, step: SendStep): string[] {
  if (step.reason === "error") return [`${name}: ${step.error ?? "failed"}`];
  if (step.errors?.length && !step.sent) return [`${name}: ${step.errors.join(", ")}`];
  return [];
}

export function housekeepingOutcome(summary: {
  calendar?: { error?: string };
  autoConfirm: { errors: string[]; results: ConfirmResult[] };
  reminders: SendStep;
  gameDay: SendStep;
  unfinished?: SendStep;
  dropOuts?: { error?: string };
}): CronRunResult {
  const failures = summary.autoConfirm.errors.map((e) => `auto-confirm: ${e}`);
  for (const r of summary.autoConfirm.results) {
    // !r.ok is already listed in autoConfirm.errors.
    if (r.ok && r.errors?.length && !r.yes?.sent && !r.others?.sent) {
      failures.push(`auto-confirm ${r.date}: ${r.errors.join(", ")}`);
    }
  }
  if (summary.calendar?.error) failures.push(`calendar: ${summary.calendar.error}`);
  failures.push(...sendStepFailures("weekend reminder", summary.reminders));
  failures.push(...sendStepFailures("game day", summary.gameDay));
  if (summary.unfinished) failures.push(...sendStepFailures("unfinished game", summary.unfinished));
  if (summary.dropOuts?.error) failures.push(`drop-outs: ${summary.dropOuts.error}`);
  return outcome(failures);
}

export function settlementOutcome(summary: {
  ok: boolean;
  errors: string[];
  webhook?: { ok?: unknown; reason?: unknown };
}): CronRunResult {
  const failures: string[] = [];
  if (summary.ok === false) failures.push(...(summary.errors.length ? summary.errors : ["failed"]));
  if (summary.webhook?.ok === false) failures.push(`webhook: ${String(summary.webhook.reason ?? "failed")}`);
  return outcome(failures);
}
