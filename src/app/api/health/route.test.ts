import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("@/lib/admin", () => ({ adminClient: vi.fn() }));

import { adminClient } from "@/lib/admin";
import { GET } from "./route";

describe("GET /api/health", () => {
  let mockLimit: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockLimit = vi.fn();
    const mockSelect = vi.fn().mockReturnValue({ limit: mockLimit });
    const mockFrom = vi.fn().mockReturnValue({ select: mockSelect });
    vi.mocked(adminClient).mockReturnValue({ from: mockFrom } as unknown as ReturnType<typeof adminClient>);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("returns 200 {ok:true} with no-store on fast success", async () => {
    mockLimit.mockResolvedValue({ error: null });

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("returns 503 {ok:false} with no-store within 16 seconds when both probes hang", async () => {
    vi.useFakeTimers();
    mockLimit.mockReturnValue(new Promise(() => {}));

    const responsePromise = GET();
    await vi.advanceTimersByTimeAsync(16_000);
    expect(mockLimit).toHaveBeenCalledTimes(2);
    const response = await responsePromise;
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body).toEqual({ ok: false });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("returns 200 when first probe hangs but second succeeds", async () => {
    vi.useFakeTimers();
    mockLimit
      .mockReturnValueOnce(new Promise(() => {}))
      .mockResolvedValueOnce({ error: null });

    const responsePromise = GET();
    await vi.advanceTimersByTimeAsync(8_000);
    expect(mockLimit).toHaveBeenCalledTimes(2);
    const response = await responsePromise;
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("reports a database error even when the SDK resolves the query", async () => {
    mockLimit.mockResolvedValue({ error: { message: "unavailable" } });
    expect((await GET()).status).toBe(503);
  });

  it("returns sanitized 503 on repeated rejection without leaking error details", async () => {
    mockLimit.mockRejectedValue(new Error("pg_internal: relation not found"));

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body).toEqual({ ok: false });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});
