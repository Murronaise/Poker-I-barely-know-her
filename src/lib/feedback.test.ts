import { describe, expect, it } from "vitest";
import {
  FEEDBACK_MAX_LENGTH,
  feedbackPushCopy,
  isMissingFeedbackTable,
  validateFeedback,
  validateStatusChange,
} from "./feedback";

describe("validateFeedback", () => {
  it("accepts a message with no category and trims it", () => {
    expect(validateFeedback({ message: "  hello  " })).toEqual({ message: "hello", category: null });
  });
  it("accepts each category and an explicit null", () => {
    expect(validateFeedback({ message: "x", category: "bug" })?.category).toBe("bug");
    expect(validateFeedback({ message: "x", category: "idea" })?.category).toBe("idea");
    expect(validateFeedback({ message: "x", category: "other" })?.category).toBe("other");
    expect(validateFeedback({ message: "x", category: null })?.category).toBeNull();
  });
  it("rejects empty, whitespace-only, too long and non-string messages", () => {
    expect(validateFeedback({ message: "" })).toBeNull();
    expect(validateFeedback({ message: "   \n " })).toBeNull();
    expect(validateFeedback({ message: "a".repeat(FEEDBACK_MAX_LENGTH + 1) })).toBeNull();
    expect(validateFeedback({ message: "a".repeat(FEEDBACK_MAX_LENGTH) })).not.toBeNull();
    expect(validateFeedback({ message: 5 })).toBeNull();
    expect(validateFeedback(null)).toBeNull();
    expect(validateFeedback("hi")).toBeNull();
  });
  it("rejects an unknown category", () => {
    expect(validateFeedback({ message: "x", category: "rant" })).toBeNull();
  });
});

describe("validateStatusChange", () => {
  const id = "11111111-2222-3333-4444-555555555555";
  it("accepts the three statuses", () => {
    for (const status of ["new", "seen", "done"]) {
      expect(validateStatusChange({ id, status })).toEqual({ id, status });
    }
  });
  it("rejects bad ids and statuses", () => {
    expect(validateStatusChange({ id: "short", status: "seen" })).toBeNull();
    expect(validateStatusChange({ id, status: "closed" })).toBeNull();
    expect(validateStatusChange({ id })).toBeNull();
    expect(validateStatusChange(undefined)).toBeNull();
  });
});

describe("feedbackPushCopy", () => {
  it("names the sender and the kind", () => {
    expect(feedbackPushCopy("Sam", "The timer froze", "bug")).toEqual({
      title: "New feedback from Sam (bug)",
      body: "The timer froze",
    });
  });
  it("omits the kind when there isn't one and collapses whitespace", () => {
    const c = feedbackPushCopy("Sam", "line one\n\n  line two", null);
    expect(c.title).toBe("New feedback from Sam");
    expect(c.body).toBe("line one line two");
  });
  it("shortens a long message", () => {
    const c = feedbackPushCopy("Sam", "a".repeat(500), "idea");
    expect(c.body.length).toBeLessThanOrEqual(110);
    expect(c.body.endsWith("\u2026")).toBe(true);
  });
});

describe("isMissingFeedbackTable", () => {
  it("spots the not-yet-migrated errors", () => {
    expect(isMissingFeedbackTable({ code: "42P01" })).toBe(true);
    expect(isMissingFeedbackTable({ code: "PGRST205", message: "x" })).toBe(true);
    expect(isMissingFeedbackTable({ message: 'relation "public.feedback" does not exist' })).toBe(true);
  });
  it("ignores other errors and no error", () => {
    expect(isMissingFeedbackTable({ code: "23505", message: "dup" })).toBe(false);
    expect(isMissingFeedbackTable(null)).toBe(false);
  });
});
