export type AiError = "limit_reached" | "timeout" | "model_failed" | "invalid_output" | "unreadable_document";

export type AiResult<T> = { ok: true; data: T } | { ok: false; error: { code: AiError; message: string } };
