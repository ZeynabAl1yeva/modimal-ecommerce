import { describe, it, expect, vi } from "vitest";
import { AxiosError, CanceledError } from "axios";
import { api, client, message, allTaxonomy } from "../services/api";
import { retryQuery } from "../services/queryClient";
import { isProductId, productDetailPath } from "../utils/productRoute";
describe("request and retry safety", () => {
  it("does not automatically retry HTTP failures including database outages", () => {
    for (const status of [400, 401, 403, 404, 429, 500, 503])
      expect(retryQuery(0, { isAxiosError: true, response: { status } })).toBe(
        false,
      );
  });
  it("retries a network failure at most once and never retries cancellation", () => {
    const e = new AxiosError("network", "ERR_NETWORK");
    expect(retryQuery(0, e)).toBe(true);
    expect(retryQuery(1, e)).toBe(false);
    expect(retryQuery(0, new CanceledError())).toBe(false);
  });
  it.each([undefined, null, "undefined", "null", "new", "bad-id"])(
    "rejects invalid product IDs without building a request: %s",
    (id) => {
      expect(isProductId(id)).toBe(false);
      expect(() => productDetailPath(id)).toThrow("valid product ID");
    },
  );
  it("rejects invalid product paths before Axios runs", async () => {
    const send = vi.spyOn(client, "request");
    await expect(api("/products/undefined")).rejects.toThrow(
      "valid product ID",
    );
    expect(send).not.toHaveBeenCalled();
    send.mockRestore();
  });
  it("passes query cancellation signals to Axios", async () => {
    const abort = new AbortController();
    const send = vi
      .spyOn(client, "request")
      .mockResolvedValue({ data: { success: true, data: [] } });
    await api("/products", "GET", undefined, abort.signal);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ signal: abort.signal }),
    );
    send.mockRestore();
  });
  it("preserves the safe outage message and request identifier", () => {
    const requestId = "550e8400-e29b-41d4-a716-446655440000";
    expect(
      message({
        isAxiosError: true,
        response: {
          status: 503,
          data: { message: "Database temporarily unavailable", requestId },
        },
      }),
    ).toBe("Database temporarily unavailable Request ID: " + requestId);
  });
  it("stops pagination immediately on an outage", async () => {
    const send = vi
      .spyOn(client, "request")
      .mockRejectedValue(new AxiosError("unavailable", "ERR_BAD_RESPONSE"));
    await expect(allTaxonomy("categories")).rejects.toThrow("unavailable");
    expect(send).toHaveBeenCalledTimes(1);
    send.mockRestore();
  });
});

it("accepts MongoDB identifiers as primary editor routes while preserving legacy bookmarked routes", () => {
  const id = "507f1f77bcf86cd799439011";
  expect(isProductId(id)).toBe(true);
  expect(productDetailPath(id)).toBe("/products/" + id);
  expect(productDetailPath("MOD-001")).toBe("/products/MOD-001");
});
