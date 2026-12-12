const MIME_EXTENSIONS: Record<string, readonly string[]> = {
  "application/pdf": [".pdf"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "text/csv": [".csv"],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
  "application/vnd.ms-excel": [".xls", ".csv"],
};

const MIME_LABELS: Record<string, string> = {
  "application/pdf": "PDF",
  "image/jpeg": "JPEG",
  "image/png": "PNG",
  "image/webp": "WebP",
  "text/csv": "CSV",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "Excel (.xlsx)",
};

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

export function matchesAccept(file: { name: string; type: string }, accept: string): boolean {
  const tokens = accept
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  if (tokens.length === 0 || tokens.includes("*/*")) {
    return true;
  }

  const fileName = file.name.toLowerCase();
  const fileType = file.type.toLowerCase();

  return tokens.some((token) => {
    if (token.startsWith(".")) {
      return fileName.endsWith(token);
    }
    if (token.endsWith("/*")) {
      const prefix = token.slice(0, -1);
      return fileType.startsWith(prefix);
    }
    if (fileType !== "" && fileType === token) {
      return true;
    }
    const fallbackExtensions = MIME_EXTENSIONS[token];
    if (fallbackExtensions) {
      return fallbackExtensions.some((ext) => fileName.endsWith(ext));
    }
    return false;
  });
}

export function describeAcceptedTypes(accept: string): string {
  const labels: string[] = [];
  const seen = new Set<string>();

  for (const rawToken of accept.split(",")) {
    const token = rawToken.trim().toLowerCase();
    if (!token) continue;
    let label: string;
    if (token in MIME_LABELS) {
      label = MIME_LABELS[token];
    } else if (token.startsWith(".")) {
      label = token.slice(1).toUpperCase();
    } else {
      label = token;
    }
    if (!seen.has(label)) {
      seen.add(label);
      labels.push(label);
    }
  }

  if (labels.length === 0) return "supported files";
  if (labels.length === 1) return labels[0];
  return `${labels.slice(0, -1).join(", ")} or ${labels[labels.length - 1]}`;
}
