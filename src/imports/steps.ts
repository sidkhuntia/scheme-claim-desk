// The four steps of bringing a file in. The step is derived from what the check found, never kept
// as a flag, so it cannot disagree with the screen's data.
export const IMPORT_STEPS = ["Upload", "Match columns", "Validate", "Confirm"] as const;
export type ImportStep = (typeof IMPORT_STEPS)[number];

export type StepFacts = {
  // The file was read and a summary came back.
  checked: boolean;
  // A required column could not be matched.
  mappingProblem: boolean;
  // Rows or items the import cannot take as they are.
  needsFixing: boolean;
  ready: boolean;
  imported: boolean;
};

export type StepState = { current: number; done: boolean };

// current is the index into IMPORT_STEPS the person is on. done is true once the import has saved.
export function importStep(f: StepFacts): StepState {
  if (f.imported) return { current: IMPORT_STEPS.length - 1, done: true };
  if (!f.checked) return { current: 0, done: false };
  if (f.mappingProblem) return { current: 1, done: false };
  if (f.needsFixing || !f.ready) return { current: 2, done: false };
  return { current: 3, done: false };
}
