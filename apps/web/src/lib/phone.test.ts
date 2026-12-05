import { describe, expect, it } from "vitest";
import { sanitizeIndianMobileInput, validateOptionalIndianMobile } from "./phone";

describe("Indian mobile validation helpers", () => {
  it("sanitizes non-digits and enforces max 10 digits", () => {
    expect(sanitizeIndianMobileInput("98-765 43210")).toBe("9876543210");
    expect(sanitizeIndianMobileInput("98AB543210")).toBe("98543210");
    expect(sanitizeIndianMobileInput("9876543210123")).toBe("9876543210");
    expect(sanitizeIndianMobileInput("+91 9876543210")).toBe("9198765432");
  });

  it("allows empty optional values", () => {
    expect(validateOptionalIndianMobile("")).toBeNull();
    expect(validateOptionalIndianMobile("   ")).toBeNull();
  });

  it("accepts valid 10-digit Indian mobile numbers starting with 6-9", () => {
    expect(validateOptionalIndianMobile("9876543210")).toBeNull();
    expect(validateOptionalIndianMobile("9123456789")).toBeNull();
    expect(validateOptionalIndianMobile("6000000000")).toBeNull();
    expect(validateOptionalIndianMobile("7123456789")).toBeNull();
    expect(validateOptionalIndianMobile("8123456789")).toBeNull();
  });

  it("rejects incomplete, overlong, non-numeric, or invalid-prefix numbers", () => {
    expect(validateOptionalIndianMobile("987654321")).not.toBeNull();
    expect(validateOptionalIndianMobile("98765432101")).not.toBeNull();
    expect(validateOptionalIndianMobile("1234567890")).not.toBeNull();
    expect(validateOptionalIndianMobile("5876543210")).not.toBeNull();
    expect(validateOptionalIndianMobile("98AB543210")).not.toBeNull();
  });
});
