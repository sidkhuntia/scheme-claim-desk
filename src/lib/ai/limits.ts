// Upload limits (10 MB, 60 pages) live in src/lib/storage/limits.ts. These are the smaller limits
// of what the model API accepts in one request. Unverified until the first live call: too strict
// only costs a manual entry, too lax comes back as model_failed.
export const MAX_MODEL_DOCUMENT_BYTES = 4.5 * 1024 * 1024;
export const MAX_MODEL_IMAGE_BYTES = 3.75 * 1024 * 1024;

// Circular text sent to the model. Circulars are a page or two; this only stops a huge file.
export const MAX_CIRCULAR_CHARS = 60_000;
