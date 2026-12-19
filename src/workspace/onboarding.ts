// What a distributor has already done, as stored facts. Never a flag the page sets by itself:
// every step is derived from records, so a person who leaves and returns resumes where they were.
export type WorkspaceFacts = {
  skuCount: number;
  confirmedSchemeCount: number;
  invoiceLineCount: number;
  hasRun: boolean;
  claimCount: number;
};

export type SetupStep = {
  key: "workspace" | "catalogue" | "circular" | "register" | "evaluation" | "claim";
  title: string;
  hint: string;
  done: boolean;
  href: string;
  action: string;
};

export type Onboarding = { steps: SetupStep[]; next: SetupStep | null; complete: boolean; doneCount: number };

export function deriveOnboarding(f: WorkspaceFacts): Onboarding {
  const steps: SetupStep[] = [
    { key: "workspace", title: "Create your workspace", hint: "Your distributor name and account.", done: true, href: "/dashboard", action: "Open overview" },
    { key: "catalogue", title: "Import your item catalogue", hint: "The SKUs and brands the schemes refer to.", done: f.skuCount > 0, href: "/catalogue", action: "Import catalogue" },
    { key: "circular", title: "Confirm a scheme circular", hint: "Upload a circular, check each rule against its source and confirm it.", done: f.confirmedSchemeCount > 0, href: "/schemes", action: "Upload a circular" },
    { key: "register", title: "Import your sales register", hint: "A Tally or Excel export, matched to your catalogue.", done: f.invoiceLineCount > 0, href: "/invoices", action: "Import sales register" },
    { key: "evaluation", title: "Run your first check", hint: "Every invoice line is compared with the confirmed schemes.", done: f.hasRun, href: "/results", action: "Run the check" },
    { key: "claim", title: "Prepare your first claim", hint: "Build a claim with supporting evidence for each brand.", done: f.claimCount > 0, href: "/claims", action: "Prepare claims" },
  ];
  const next = steps.find((s) => !s.done) ?? null;
  return { steps, next, complete: next === null, doneCount: steps.filter((s) => s.done).length };
}
