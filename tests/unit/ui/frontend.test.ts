import { afterEach, describe, expect, it, vi } from "vitest";
import { buildPresetSplits } from "@/components/invoices/InstallmentSplitBuilder";
import { ApiClientError, apiRequest } from "@/hooks/useApiClient";
import { privateStorage } from "@/server/storage";
import { evaluatePasswordStrength } from "@/shared/password-strength";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("InstallmentSplitBuilder preset calculations", () => {
  it("preserves exact integer IDR sum on odd totals for 50/50 split", () => {
    const splits = buildPresetSplits(1_000_001, "2027-01-10", "50-50");
    expect(splits).toHaveLength(2);
    const sum = splits.reduce((acc, s) => acc + s.amountIdr, 0);
    expect(sum).toBe(1_000_001);
    expect(splits[0]?.dueDate).toBe("2027-01-10");
    expect(splits[1]?.dueDate).toBe("2027-01-24");
  });

  it("preserves exact integer IDR sum on odd totals for 30/40/30 split", () => {
    const splits = buildPresetSplits(3_333_335, "2027-02-01", "30-40-30");
    expect(splits).toHaveLength(3);
    const sum = splits.reduce((acc, s) => acc + s.amountIdr, 0);
    expect(sum).toBe(3_333_335);
    expect(splits.every((s) => Number.isInteger(s.amountIdr) && s.amountIdr > 0)).toBe(true);
  });
});

describe("apiRequest error recovery & idempotency", () => {
  it("attaches Idempotency-Key automatically on POST mutations", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: { ok: true } }), {
        status: 201,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await apiRequest<{ data: { ok: boolean } }>("/api/v1/clients", {
      method: "POST",
      body: { name: "Studio Uji" },
    });

    expect(res.data.ok).toBe(true);
    const callInit = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    const headers = new Headers(callInit?.headers);
    expect(headers.get("Idempotency-Key")).toBeTruthy();
    expect(headers.get("Content-Type")).toBe("application/json");
  });

  it("parses standard JSON error envelope into ApiClientError with field messages", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: "PLAN_LIMIT_REACHED",
            message: "Batas 3 invoice aktif/bulan tercapai.",
            fields: { items: ["Minimal 1 item"] },
            request_id: "req-123",
          },
        }),
        {
          status: 403,
          headers: { "content-type": "application/json" },
        },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    try {
      await apiRequest("/api/v1/invoices", { method: "POST", body: {} });
      expect.fail("Expected ApiClientError");
    } catch (err) {
      expect(err).toBeInstanceOf(ApiClientError);
      const apiErr = err as ApiClientError;
      expect(apiErr.status).toBe(403);
      expect(apiErr.code).toBe("PLAN_LIMIT_REACHED");
      expect(apiErr.fields.items).toEqual(["Minimal 1 item"]);
      expect(apiErr.requestId).toBe("req-123");
    }
  });

  it("returns actionable network error without crashing when fetch rejects", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));

    await expect(apiRequest("/api/v1/invoices")).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
      status: 0,
    });
  });
});

describe("Local storage signed read URL verification", () => {
  it("validates genuine signed URL params and rejects tampered or expired signatures", () => {
    const key = "proofs/ws1/inv1/sample.png";
    const { url } = privateStorage.getSignedReadUrl(key, 120);
    const parsed = new URL(url);
    const exp = parsed.searchParams.get("exp");
    const sig = parsed.searchParams.get("sig");

    expect(privateStorage.verifyLocalReadSignature(key, exp, sig)).toBe(true);
    expect(privateStorage.verifyLocalReadSignature(key, exp, "000000000000000000000000")).toBe(
      false,
    );
    expect(privateStorage.verifyLocalReadSignature(key, "1000", sig)).toBe(false);
  });
});

describe("Password strength evaluation", () => {
  it("scores empty, weak, fair, good, and strong passwords predictably", () => {
    expect(evaluatePasswordStrength("").level).toBe("empty");
    expect(evaluatePasswordStrength("Ab1!").score).toBe(1);
    expect(evaluatePasswordStrength("abcdefgh").score).toBe(1);
    expect(evaluatePasswordStrength("Abcdefgh").score).toBe(2);
    expect(evaluatePasswordStrength("Abcdefg1").score).toBe(3);

    const strong = evaluatePasswordStrength("KapanTransfer#2027");
    expect(strong.score).toBe(4);
    expect(strong.level).toBe("strong");
    expect(strong.criteria).toEqual({
      minLength: true,
      hasUpperAndLower: true,
      hasNumber: true,
      hasSymbol: true,
    });
  });
});

