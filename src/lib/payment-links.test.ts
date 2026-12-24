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

  it("takes the links PayPal and Monzo share themselves", () => {
    expect(normaliseHandle("https://www.paypal.com/paypalme/sam", "paypal")).toBe("sam");
    expect(normaliseHandle("https://paypal.com/uk/paypalme/sam/20", "paypal")).toBe("sam");
    expect(normaliseHandle("https://paypal.me/sam?country.x=GB&locale.x=en_GB", "paypal")).toBe("sam");
    expect(normaliseHandle("www.monzo.me/sam/10.00?d=Poker", "monzo")).toBe("sam");
  });

  it("won't take a link to somewhere else for a name", () => {
    expect(normaliseHandle("https://monzo.me/sam", "paypal")).toBeNull();
    expect(normaliseHandle("https://www.paypal.com/myaccount/home", "paypal")).toBeNull();
    expect(normaliseHandle("monzo.me/", "monzo")).toBeNull();
    expect(normaliseHandle("www.paypal.com", "paypal")).toBeNull();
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
