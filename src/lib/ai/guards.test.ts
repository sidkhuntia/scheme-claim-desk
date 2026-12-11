import { describe, expect, it } from "vitest";
import { permanentError, transientError } from "./__fixtures__/models";
import { AiFailure, isTransient, toAiError, withGuards } from "./guards";

const opts = { timeoutMs: 200, backoffMs: 0 };

describe("withGuards", () => {
  it("returns the value", async () => {
    expect(await withGuards(async () => 42, opts)).toEqual({ ok: true, data: 42 });
  });

  it("aborts the signal and reports timeout when the call is too slow", async () => {
    let aborted = false;
    const res = await withGuards(
      (signal) =>
        new Promise((resolve) => {
          signal.addEventListener("abort", () => (aborted = true));
          setTimeout(resolve, 500);
        }),
      { ...opts, timeoutMs: 30 },
    );
    expect(res).toMatchObject({ ok: false, error: { code: "timeout" } });
    expect(aborted).toBe(true);
  });

  it("retries a transient error once and no more", async () => {
    let calls = 0;
    const res = await withGuards(async () => {
      calls++;
      throw transientError();
    }, opts);
    expect(calls).toBe(2);
    expect(res).toMatchObject({ ok: false, error: { code: "model_failed" } });
  });

  it("recovers when the retry works", async () => {
    let calls = 0;
    const res = await withGuards(async () => {
      if (++calls === 1) throw transientError();
      return "fine";
    }, opts);
    expect(res).toEqual({ ok: true, data: "fine" });
  });

  it("does not retry permanent errors or our own failures", async () => {
    let calls = 0;
    await withGuards(async () => {
      calls++;
      throw permanentError();
    }, opts);
    await withGuards(async () => {
      calls++;
      throw new AiFailure("invalid_output");
    }, opts);
    expect(calls).toBe(2);
  });

  it("does not let the retry run past the total deadline", async () => {
    const started = Date.now();
    const res = await withGuards(
      async () => {
        await new Promise((r) => setTimeout(r, 40));
        throw transientError();
      },
      { timeoutMs: 60, backoffMs: 0 },
    );
    expect(Date.now() - started).toBeLessThan(250);
    expect(res.ok).toBe(false);
  });

  it("never throws", async () => {
    const res = await withGuards(async () => {
      throw "a string";
    }, opts);
    expect(res).toMatchObject({ ok: false, error: { code: "model_failed" } });
  });
});

describe("error mapping", () => {
  it("recognises network errors as transient", () => {
    expect(isTransient(Object.assign(new Error("x"), { code: "ECONNRESET" }))).toBe(true);
    expect(isTransient(new TypeError("fetch failed"))).toBe(true);
    expect(isTransient(new Error("nope"))).toBe(false);
  });

  it("maps abort and timeout errors to timeout", () => {
    expect(toAiError(Object.assign(new Error("x"), { name: "TimeoutError" })).code).toBe("timeout");
    expect(toAiError(Object.assign(new Error("x"), { name: "AbortError" })).code).toBe("timeout");
  });

  it("uses fixed messages", () => {
    expect(toAiError(new Error("secret document text")).message).not.toMatch(/secret/);
  });
});
