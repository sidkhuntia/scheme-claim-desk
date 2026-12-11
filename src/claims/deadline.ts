import type { ClaimStatus } from "./types";

export type DeadlineState =
  | { kind: "none" }
  | { kind: "ok"; days: number }
  | { kind: "soon"; days: number }
  | { kind: "passed"; days: number };

export const SOON_DAYS = 14;

const dayNumber = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
};

// Days left until the last day to file, counting that day. Only a draft claim is still waiting to
// be filed; a filed claim has met its deadline.
export function deadlineState(deadline: string | null, status: ClaimStatus, today: string): DeadlineState {
  if (!deadline || status !== "draft") return { kind: "none" };
  const days = dayNumber(deadline) - dayNumber(today);
  if (days < 0) return { kind: "passed", days: -days };
  return { kind: days <= SOON_DAYS ? "soon" : "ok", days };
}

export function deadlineText(state: DeadlineState): string | null {
  const plural = (n: number) => `${n} day${n === 1 ? "" : "s"}`;
  switch (state.kind) {
    case "none":
      return null;
    case "passed":
      return `Deadline passed ${plural(state.days)} ago`;
    case "soon":
      return state.days === 0 ? "Last day to file is today" : `${plural(state.days)} left to file`;
    case "ok":
      return `${plural(state.days)} left to file`;
  }
}
