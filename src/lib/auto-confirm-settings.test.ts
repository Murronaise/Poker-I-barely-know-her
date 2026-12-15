import { describe, expect, it } from "vitest";
import {
  AUTO_CONFIRM_DEFAULTS,
  resolveAutoConfirmSettings,
  validateAutoConfirmSettings,
} from "./auto-confirm-settings";

describe("auto-confirm settings", () => {
  it("defaults are the original 4 votes / 7 days", () => {
    expect(AUTO_CONFIRM_DEFAULTS).toEqual({ quorum: 4, windowDays: 7 });
  });

  it("falls back to defaults when nothing is saved", () => {
    expect(resolveAutoConfirmSettings(null)).toEqual(AUTO_CONFIRM_DEFAULTS);
    expect(resolveAutoConfirmSettings(undefined)).toEqual(AUTO_CONFIRM_DEFAULTS);
    expect(resolveAutoConfirmSettings("junk")).toEqual(AUTO_CONFIRM_DEFAULTS);
  });

  it("uses saved values and repairs bad fields individually", () => {
    expect(resolveAutoConfirmSettings({ quorum: 5, windowDays: 10 })).toEqual({ quorum: 5, windowDays: 10 });
    expect(resolveAutoConfirmSettings({ quorum: 99, windowDays: 10 })).toEqual({ quorum: 4, windowDays: 10 });
    expect(resolveAutoConfirmSettings({ quorum: 5 })).toEqual({ quorum: 5, windowDays: 7 });
  });

  it("validates whole numbers inside the limits only", () => {
    expect(validateAutoConfirmSettings({ quorum: 6, windowDays: 14 })).toEqual({ quorum: 6, windowDays: 14 });
    expect(validateAutoConfirmSettings({ quorum: 1, windowDays: 7 })).toBeNull();
    expect(validateAutoConfirmSettings({ quorum: 4, windowDays: 0 })).toBeNull();
    expect(validateAutoConfirmSettings({ quorum: 4, windowDays: 31 })).toBeNull();
    expect(validateAutoConfirmSettings({ quorum: 4.5, windowDays: 7 })).toBeNull();
    expect(validateAutoConfirmSettings({ quorum: "4", windowDays: 7 })).toBeNull();
    expect(validateAutoConfirmSettings(null)).toBeNull();
  });
});
