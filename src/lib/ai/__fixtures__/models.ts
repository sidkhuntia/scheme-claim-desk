import { APICallError, simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";

const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 20, text: 20, reasoning: undefined },
};

export type Step = string | Error | Record<string, unknown>;

const asText = (step: string | Record<string, unknown>) => (typeof step === "string" ? step : JSON.stringify(step));

// A model that answers call 1 with steps[0], call 2 with steps[1], and so on (the last one
// repeats). An Error step is thrown, an object step is returned as JSON.
export function scriptedModel(...steps: Step[]) {
  let call = 0;
  const next = () => steps[Math.min(call++, steps.length - 1)];
  return new MockLanguageModelV4({
    doGenerate: async () => {
      const step = next();
      if (step instanceof Error) throw step;
      return {
        content: [{ type: "text" as const, text: asText(step) }],
        finishReason: { unified: "stop" as const, raw: undefined },
        usage,
        warnings: [],
      };
    },
    doStream: async () => {
      const step = next();
      if (step instanceof Error) throw step;
      const words = asText(step).match(/\S+\s*/g) ?? [];
      return {
        stream: simulateReadableStream({
          chunks: [
            { type: "text-start" as const, id: "t1" },
            ...words.map((delta) => ({ type: "text-delta" as const, id: "t1", delta })),
            { type: "text-end" as const, id: "t1" },
            { type: "finish" as const, finishReason: { unified: "stop" as const, raw: undefined }, usage },
          ],
        }),
      };
    },
  });
}

// Never answers until aborted.
export function hangingModel() {
  return new MockLanguageModelV4({
    doGenerate: (options) =>
      new Promise((_, reject) => {
        options.abortSignal?.addEventListener("abort", () => reject(new Error("aborted")));
      }),
  });
}

export const transientError = () =>
  new APICallError({
    message: "Too many requests",
    url: "https://openrouter.test",
    requestBodyValues: {},
    statusCode: 429,
    isRetryable: true,
  });

export const permanentError = () =>
  new APICallError({
    message: "Access denied",
    url: "https://openrouter.test",
    requestBodyValues: {},
    statusCode: 403,
    isRetryable: false,
  });

// What the model was sent, flattened to text, for asserting on prompts.
export function promptText(model: MockLanguageModelV4, call = 0): string {
  return JSON.stringify(model.doGenerateCalls[call]?.prompt ?? model.doStreamCalls[call]?.prompt);
}
