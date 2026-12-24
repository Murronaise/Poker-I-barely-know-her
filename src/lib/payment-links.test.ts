import { describe, expect, it } from "vitest";
import { buildPaymentLink, normaliseHandle, whereToLook } from "./payment-links";

describe("payment links", () => {
  it("cleans up whatever was pasted in", () => {
    expect(normaliseHandle("@sam")).toBe("sam");
    expect(normaliseHandle("https://monzo.me/sam/")).toBe("sam");
    expect(normaliseHandle("https://paypal.me/sam")).toBe("sam");
    expect(normaliseHandle("sam smith")).toBeNull();
    expect(normaliseHandle("")).toBeNull();
  });

  it("fills the amount in", () => {
    expect(buildPaymentLink("monzo", "sam", 1250)).toBe("https://monzo.me/sam/12.50");
    expect(buildPaymentLink("paypal", "@sam", 1205)).toBe("https://paypal.me/sam/12.05GBP");
    expect(buildPaymentLink("monzo", null, 1250)).toBeNull();
  });
});

describe("whereToLook", () => {
  it("names the one that was opened, and nothing else", () => {
    expect(whereToLook("monzo")).toBe(" Check your Monzo.");
    expect(whereToLook("paypal")).toBe(" Check your PayPal.");
    expect(whereToLook(undefined)).toBe("");
    expect(whereToLook("toString")).toBe("");
  });
});
