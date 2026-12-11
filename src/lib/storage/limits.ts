export const ALLOWED_CONTENT_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
] as const;

export type AllowedContentType = (typeof ALLOWED_CONTENT_TYPES)[number];

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

// Page count can't be known before extraction; the extractor enforces it.
export const MAX_PAGES = 60;

export type UploadCheck =
  | { ok: true; contentType: AllowedContentType }
  | { ok: false; code: "type" | "empty" | "too_large"; reason: string };

export function isAllowedContentType(value: string): value is AllowedContentType {
  return (ALLOWED_CONTENT_TYPES as readonly string[]).includes(value);
}

export function validateUpload(input: {
  contentType: string;
  size: number;
}): UploadCheck {
  const contentType = input.contentType.trim().toLowerCase();
  if (!isAllowedContentType(contentType)) {
    return {
      ok: false,
      code: "type",
      reason: "Upload a PDF, or a JPEG or PNG photo.",
    };
  }
  if (!Number.isInteger(input.size) || input.size <= 0) {
    return { ok: false, code: "empty", reason: "That file is empty." };
  }
  if (input.size > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      code: "too_large",
      reason: `That file is larger than ${MAX_UPLOAD_BYTES / 1024 / 1024} MB. Try a smaller scan or a lower-resolution photo.`,
    };
  }
  return { ok: true, contentType };
}
