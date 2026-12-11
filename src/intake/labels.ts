import type { DraftField } from "./draft";

export type Tone = "ok" | "check" | "bad" | "own";

// What the rule card says about where a field's value stands.
export function statusOf(field: DraftField): { text: string; tone: Tone } {
  switch (field.status) {
    case "verified":
      return { text: "Found in the circular", tone: "ok" };
    case "user":
      return { text: "Entered or confirmed by you", tone: "own" };
    case "transcribed":
      return { text: "Read from the picture. Check it against the picture.", tone: "check" };
    case "unverified":
      return {
        text:
          field.problem === "value_not_in_quote"
            ? "The quoted words do not state this value"
            : field.problem === "no_text"
              ? "There is no text to check this against"
              : "The quoted words are not in the circular",
        tone: "bad",
      };
  }
}
