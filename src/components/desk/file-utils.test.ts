import { describe, expect, it } from "vitest";
import { describeAcceptedTypes, formatFileSize, matchesAccept } from "./file-utils";

describe("formatFileSize", () => {
  it("formats bytes, kilobytes, and megabytes cleanly", () => {
    expect(formatFileSize(0)).toBe("0 B");
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(1536)).toBe("1.5 KB");
    expect(formatFileSize(42 * 1024)).toBe("42 KB");
    expect(formatFileSize(2.5 * 1024 * 1024)).toBe("2.5 MB");
    expect(formatFileSize(12 * 1024 * 1024)).toBe("12 MB");
  });

  it("clamps invalid negative or non-finite values to 0 B", () => {
    expect(formatFileSize(-10)).toBe("0 B");
    expect(formatFileSize(Number.NaN)).toBe("0 B");
  });
});

describe("matchesAccept", () => {
  it("matches extension tokens case-insensitively even when MIME type is empty", () => {
    expect(matchesAccept({ name: "TALLY_APRIL.CSV", type: "" }, ".csv,.xlsx,text/csv")).toBe(true);
    expect(matchesAccept({ name: "register.xlsx", type: "" }, ".csv,.xlsx,text/csv")).toBe(true);
    expect(matchesAccept({ name: "notes.txt", type: "text/plain" }, ".csv,.xlsx,text/csv")).toBe(false);
  });

  it("matches MIME tokens and falls back to extension when OS omits MIME type", () => {
    const circularAccept = "application/pdf,image/jpeg,image/png";
    expect(matchesAccept({ name: "scheme.pdf", type: "application/pdf" }, circularAccept)).toBe(true);
    expect(matchesAccept({ name: "scheme.PDF", type: "" }, circularAccept)).toBe(true);
    expect(matchesAccept({ name: "whatsapp-photo.jpg", type: "" }, circularAccept)).toBe(true);
    expect(matchesAccept({ name: "scan.png", type: "image/png" }, circularAccept)).toBe(true);
    expect(matchesAccept({ name: "register.xlsx", type: "" }, circularAccept)).toBe(false);
  });

  it("supports wildcard MIME tokens and empty accept strings", () => {
    expect(matchesAccept({ name: "photo.webp", type: "image/webp" }, "image/*")).toBe(true);
    expect(matchesAccept({ name: "doc.pdf", type: "application/pdf" }, "image/*")).toBe(false);
    expect(matchesAccept({ name: "anything.bin", type: "" }, "")).toBe(true);
    expect(matchesAccept({ name: "anything.bin", type: "" }, "*/*")).toBe(true);
  });
});

describe("describeAcceptedTypes", () => {
  it("formats deduplicated human-readable type lists", () => {
    expect(describeAcceptedTypes(".csv,.xlsx,text/csv")).toBe("CSV or XLSX");
    expect(describeAcceptedTypes(".csv,text/csv")).toBe("CSV");
    expect(describeAcceptedTypes("application/pdf,image/jpeg,image/png")).toBe("PDF, JPEG or PNG");
    expect(describeAcceptedTypes("")).toBe("supported files");
  });
});
