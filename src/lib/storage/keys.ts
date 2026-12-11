const PREFIX = "uploads";
const SEGMENT = /^[A-Za-z0-9_-]{1,64}$/;

export type ObjectKeyParts = {
  ownerId: string;
  caseId: string;
  documentId: string;
};

function segment(name: string, value: string): string {
  if (!SEGMENT.test(value)) {
    throw new Error(`Invalid ${name} for object key`);
  }
  return value;
}

export function buildObjectKey(parts: ObjectKeyParts): string {
  return [
    PREFIX,
    segment("ownerId", parts.ownerId),
    segment("caseId", parts.caseId),
    segment("documentId", parts.documentId),
  ].join("/");
}

export function parseObjectKey(key: string): ObjectKeyParts | null {
  const [prefix, ownerId, caseId, documentId, ...rest] = key.split("/");
  if (prefix !== PREFIX || rest.length > 0) return null;
  if (![ownerId, caseId, documentId].every((s) => s && SEGMENT.test(s))) {
    return null;
  }
  return { ownerId, caseId, documentId };
}
