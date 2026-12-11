import {
  APICallError,
  JSONParseError,
  NoObjectGeneratedError,
  NoOutputGeneratedError,
  TypeValidationError,
} from "ai";
import type { AiError, AiResult } from "./result";

// The compute function timeout is 60 s (aws-amplify skill, troubleshooting-runtime.md), so every
// AI step must finish well inside one request. These are total budgets across the retry.
export const TIMEOUTS_MS = { circular: 50_000, mapping: 40_000 } as const;

const MESSAGES: Record<AiError, string> = {
  limit_reached: "You have used today's AI runs. Try again tomorrow, or enter the details by hand.",
  timeout: "The AI took too long to answer. You can enter the details by hand.",
  model_failed: "The AI service is not available right now. Try again in a moment, or enter the details by hand.",
  invalid_output: "The AI returned something we could not use. You can enter the details by hand.",
  unreadable_document: "We could not read that document. Try a clearer scan, or enter the details by hand.",
};

export const messageFor = (code: AiError): string => MESSAGES[code];

// Thrown by our own code inside a guarded call to choose the error code. Messages are fixed
// strings: nothing from a model response or a document ever ends up in an error.
export class AiFailure extends Error {
  constructor(
    readonly code: AiError,
    message: string = MESSAGES[code],
  ) {
    super(message);
    this.name = "AiFailure";
  }
}

export const failure = (code: AiError, message: string = MESSAGES[code]): AiResult<never> => ({
  ok: false,
  error: { code, message },
});

const NETWORK_CODES = new Set(["ECONNRESET", "ETIMEDOUT", "ECONNREFUSED", "EAI_AGAIN", "EPIPE", "UND_ERR_SOCKET"]);

export function isTransient(error: unknown): boolean {
  if (APICallError.isInstance(error)) return error.isRetryable;
  if (error instanceof AiFailure) return false;
  const code = (error as { code?: unknown; cause?: { code?: unknown } } | null)?.code
    ?? (error as { cause?: { code?: unknown } } | null)?.cause?.code;
  if (typeof code === "string" && NETWORK_CODES.has(code)) return true;
  return error instanceof TypeError && /fetch failed|network/i.test(error.message);
}

export function toAiError(error: unknown): { code: AiError; message: string } {
  if (error instanceof AiFailure) return { code: error.code, message: error.message };
  if (
    NoObjectGeneratedError.isInstance(error) ||
    NoOutputGeneratedError.isInstance(error) ||
    JSONParseError.isInstance(error) ||
    TypeValidationError.isInstance(error)
  ) {
    return { code: "invalid_output", message: MESSAGES.invalid_output };
  }
  const name = (error as { name?: unknown } | null)?.name;
  if (name === "TimeoutError" || name === "AbortError") return { code: "timeout", message: MESSAGES.timeout };
  return { code: "model_failed", message: MESSAGES.model_failed };
}

export type GuardOptions = {
  timeoutMs: number;
  // One retry, only for transient provider or network errors. Never for a timeout (the next
  // attempt would only run out of the same budget) or for output we could not use.
  retries?: number;
  backoffMs?: number;
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// Runs fn with an abort signal and a total deadline, retries once on a transient error and
// turns everything that can go wrong into an AiResult. It never throws.
export async function withGuards<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  { timeoutMs, retries = 1, backoffMs = 400 }: GuardOptions,
): Promise<AiResult<T>> {
  const deadline = Date.now() + timeoutMs;

  for (let attempt = 0; ; attempt++) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) return failure("timeout");

    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const expired = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new AiFailure("timeout"));
      }, remaining);
    });

    try {
      const data = await Promise.race([fn(controller.signal), expired]);
      return { ok: true, data };
    } catch (error) {
      if (attempt < retries && isTransient(error)) {
        await sleep(Math.min(backoffMs, Math.max(deadline - Date.now(), 0)));
        continue;
      }
      return { ok: false, error: toAiError(error) };
    } finally {
      clearTimeout(timer);
      // a pending fn that lost the race must not keep running
      controller.abort();
    }
  }
}
