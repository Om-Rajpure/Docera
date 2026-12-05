import { describe, expect, it } from "vitest";
import { doceraColors, doceraSpacing } from "@docera/design-tokens";
import { ApiClientError, createIdempotencyKey } from "./api-client";

describe("design tokens & api-client", () => {
  it("exposes approved OS7 Docera brand tokens", () => {
    expect(doceraColors.brand.primary).toBe("#C65D25");
    expect(doceraColors.brand.hover).toBe("#A94B1C");
    expect(doceraColors.bg.default).toBe("#FAF8F5");
    expect(doceraColors.text.primary).toBe("#202020");
    expect(doceraSpacing[4]).toBe(16);
  });

  it("generates unique idempotency keys", () => {
    const k1 = createIdempotencyKey();
    const k2 = createIdempotencyKey();
    expect(k1.length).toBeGreaterThan(10);
    expect(k1).not.toBe(k2);
  });

  it("constructs ApiClientError cleanly", () => {
    const err = new ApiClientError("Closed", "QUEUE_SESSION_CLOSED", 409, { session_id: "1" }, "req_1");
    expect(err.code).toBe("QUEUE_SESSION_CLOSED");
    expect(err.status).toBe(409);
    expect(err.requestId).toBe("req_1");
  });
});
