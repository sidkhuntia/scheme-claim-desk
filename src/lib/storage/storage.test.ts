import { S3Client } from "@aws-sdk/client-s3";
import { describe, expect, it, vi } from "vitest";
import { buildObjectKey, parseObjectKey } from "./keys";
import { MAX_UPLOAD_BYTES, validateUpload } from "./limits";
import { createStorage } from "./s3";

const KEY = buildObjectKey({ ownerId: "user_1", caseId: "case-1", documentId: "doc-1" });

function fakeClient() {
  const client = new S3Client({
    region: "ap-south-1",
    credentials: { accessKeyId: "AKIAFAKE", secretAccessKey: "fake" },
    requestChecksumCalculation: "WHEN_REQUIRED",
  });
  const send = vi.spyOn(client, "send");
  return { client, send };
}

function s3Error(name: string, status: number) {
  return Object.assign(new Error(name), { name, $metadata: { httpStatusCode: status } });
}

describe("validateUpload", () => {
  it("accepts pdf, jpeg and png up to the limit", () => {
    for (const contentType of ["application/pdf", "image/jpeg", "image/png"]) {
      expect(validateUpload({ contentType, size: MAX_UPLOAD_BYTES }).ok).toBe(true);
    }
  });

  it("normalises the content type", () => {
    const res = validateUpload({ contentType: " Application/PDF ", size: 10 });
    expect(res).toEqual({ ok: true, contentType: "application/pdf" });
  });

  it("rejects other types with a reason", () => {
    for (const contentType of ["image/heic", "text/html", "application/zip", ""]) {
      const res = validateUpload({ contentType, size: 10 });
      expect(res).toMatchObject({ ok: false, code: "type" });
    }
  });

  it("rejects empty, oversized and non-integer sizes", () => {
    const base = { contentType: "application/pdf" };
    expect(validateUpload({ ...base, size: 0 })).toMatchObject({ code: "empty" });
    expect(validateUpload({ ...base, size: -5 })).toMatchObject({ code: "empty" });
    expect(validateUpload({ ...base, size: 1.5 })).toMatchObject({ code: "empty" });
    expect(validateUpload({ ...base, size: Number.NaN })).toMatchObject({ code: "empty" });
    const big = validateUpload({ ...base, size: MAX_UPLOAD_BYTES + 1 });
    expect(big).toMatchObject({ ok: false, code: "too_large" });
    if (!big.ok) expect(big.reason).toContain("10 MB");
  });
});

describe("object keys", () => {
  it("is deterministic and namespaced", () => {
    expect(KEY).toBe("uploads/user_1/case-1/doc-1");
    expect(buildObjectKey({ ownerId: "user_1", caseId: "case-1", documentId: "doc-1" })).toBe(KEY);
  });

  it("is distinct for distinct inputs", () => {
    const a = buildObjectKey({ ownerId: "a", caseId: "b-c", documentId: "d" });
    const b = buildObjectKey({ ownerId: "a-b", caseId: "c", documentId: "d" });
    expect(a).not.toBe(b);
  });

  it.each(["", "..", "a/b", "a\\b", "../x", "a b", "a.pdf", "%2e%2e", "é", "a\nb", "x".repeat(65)])(
    "rejects unsafe segment %j",
    (bad) => {
      expect(() => buildObjectKey({ ownerId: bad, caseId: "c", documentId: "d" })).toThrow();
      expect(() => buildObjectKey({ ownerId: "o", caseId: bad, documentId: "d" })).toThrow();
      expect(() => buildObjectKey({ ownerId: "o", caseId: "c", documentId: bad })).toThrow();
    },
  );

  it("round-trips through the parser and rejects foreign keys", () => {
    expect(parseObjectKey(KEY)).toEqual({ ownerId: "user_1", caseId: "case-1", documentId: "doc-1" });
    expect(parseObjectKey("other/user_1/case-1/doc-1")).toBeNull();
    expect(parseObjectKey("uploads/user_1/case-1")).toBeNull();
    expect(parseObjectKey("uploads/user_1/case-1/doc-1/extra")).toBeNull();
    expect(parseObjectKey("uploads/../case-1/doc-1")).toBeNull();
  });
});

describe("createStorage", () => {
  it("needs a bucket name", () => {
    vi.stubEnv("BUCKET_NAME", "");
    expect(() => createStorage()).toThrow("BUCKET_NAME");
    vi.unstubAllEnvs();
  });

  it("reads the bucket from the environment", async () => {
    vi.stubEnv("BUCKET_NAME", "env-bucket");
    const { client } = fakeClient();
    const res = await createStorage({ client }).presignUpload(KEY, "application/pdf", 100);
    vi.unstubAllEnvs();
    expect(res.ok && new URL(res.url).hostname).toContain("env-bucket");
  });
});

describe("presignUpload", () => {
  const storage = () => createStorage({ client: fakeClient().client, bucket: "test-bucket" });

  it("signs a short-lived PUT with content-type and exact length", async () => {
    const res = await storage().presignUpload(KEY, "application/pdf", 1234);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const url = new URL(res.url);
    expect(url.hostname).toContain("test-bucket");
    expect(url.pathname).toContain(KEY);
    expect(url.searchParams.get("X-Amz-Expires")).toBe("300");
    expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe("content-length;content-type;host");
    expect(url.searchParams.get("x-id")).toBe("PutObject");
    expect(res.headers).toEqual({ "Content-Type": "application/pdf" });
    expect(res.expiresIn).toBe(300);
  });

  it("does not bake a checksum of an empty body into the URL", async () => {
    const res = await storage().presignUpload(KEY, "image/png", 10);
    if (!res.ok) throw new Error("expected ok");
    expect(new URL(res.url).searchParams.has("x-amz-checksum-crc32")).toBe(false);
  });

  it("signs a different URL for a different size", async () => {
    const [a, b] = await Promise.all([
      storage().presignUpload(KEY, "image/png", 10),
      storage().presignUpload(KEY, "image/png", 11),
    ]);
    if (!a.ok || !b.ok) throw new Error("expected ok");
    expect(new URL(a.url).searchParams.get("X-Amz-Signature")).not.toBe(
      new URL(b.url).searchParams.get("X-Amz-Signature"),
    );
  });

  it("refuses invalid uploads without signing", async () => {
    expect(await storage().presignUpload(KEY, "text/html", 10)).toMatchObject({ ok: false, code: "type" });
    expect(await storage().presignUpload(KEY, "application/pdf", MAX_UPLOAD_BYTES + 1)).toMatchObject({
      ok: false,
      code: "too_large",
    });
  });
});

describe("deleteObject", () => {
  it("deletes from the configured bucket and key", async () => {
    const { client, send } = fakeClient();
    send.mockResolvedValue({} as never);
    expect(await createStorage({ client, bucket: "b" }).deleteObject(KEY)).toEqual({ ok: true });
    const cmd = send.mock.calls[0][0] as { input: unknown };
    expect(cmd.input).toEqual({ Bucket: "b", Key: KEY });
  });

  it("succeeds when the key is already gone", async () => {
    const { client, send } = fakeClient();
    send.mockRejectedValue(s3Error("NoSuchKey", 404));
    expect(await createStorage({ client, bucket: "b" }).deleteObject(KEY)).toEqual({ ok: true });
  });

  it("is repeatable", async () => {
    const { client, send } = fakeClient();
    send.mockResolvedValue({} as never);
    const storage = createStorage({ client, bucket: "b" });
    expect(await storage.deleteObject(KEY)).toEqual({ ok: true });
    expect(await storage.deleteObject(KEY)).toEqual({ ok: true });
  });

  it("reports access denied and other failures without throwing", async () => {
    const { client, send } = fakeClient();
    const storage = createStorage({ client, bucket: "b" });
    send.mockRejectedValueOnce(s3Error("AccessDenied", 403));
    expect(await storage.deleteObject(KEY)).toEqual({ ok: false, reason: "access_denied" });
    send.mockRejectedValueOnce(s3Error("InternalError", 500));
    expect(await storage.deleteObject(KEY)).toEqual({ ok: false, reason: "failed" });
    send.mockRejectedValueOnce(new Error("socket hang up"));
    expect(await storage.deleteObject(KEY)).toEqual({ ok: false, reason: "failed" });
  });
});

describe("objectExists", () => {
  it("is true when HeadObject succeeds", async () => {
    const { client, send } = fakeClient();
    send.mockResolvedValue({} as never);
    expect(await createStorage({ client, bucket: "b" }).objectExists(KEY)).toBe(true);
  });

  it("is false on NotFound", async () => {
    const { client, send } = fakeClient();
    send.mockRejectedValue(s3Error("NotFound", 404));
    expect(await createStorage({ client, bucket: "b" }).objectExists(KEY)).toBe(false);
  });

  it("rethrows other errors rather than guessing", async () => {
    const { client, send } = fakeClient();
    send.mockRejectedValue(s3Error("AccessDenied", 403));
    await expect(createStorage({ client, bucket: "b" }).objectExists(KEY)).rejects.toThrow();
  });
});

describe("getObjectBytes", () => {
  const body = (bytes: Uint8Array) => ({ transformToByteArray: async () => bytes, destroy: vi.fn() });

  it("returns the bytes and content type", async () => {
    const { client, send } = fakeClient();
    send.mockResolvedValue({ Body: body(new Uint8Array([1, 2, 3])), ContentLength: 3, ContentType: "application/pdf" } as never);
    const res = await createStorage({ client, bucket: "b" }).getObjectBytes(KEY);
    expect(res).toEqual({ ok: true, bytes: new Uint8Array([1, 2, 3]), contentType: "application/pdf" });
  });

  it("reports a missing key", async () => {
    const { client, send } = fakeClient();
    send.mockRejectedValue(s3Error("NoSuchKey", 404));
    expect(await createStorage({ client, bucket: "b" }).getObjectBytes(KEY)).toEqual({ ok: false, reason: "not_found" });
  });

  it("refuses an oversized object without reading the body", async () => {
    const { client, send } = fakeClient();
    const b = body(new Uint8Array());
    const read = vi.spyOn(b, "transformToByteArray");
    send.mockResolvedValue({ Body: b, ContentLength: MAX_UPLOAD_BYTES + 1 } as never);
    expect(await createStorage({ client, bucket: "b" }).getObjectBytes(KEY)).toEqual({ ok: false, reason: "too_large" });
    expect(read).not.toHaveBeenCalled();
    expect(b.destroy).toHaveBeenCalled();
  });

  it("reports other errors as failed", async () => {
    const { client, send } = fakeClient();
    send.mockRejectedValue(s3Error("InternalError", 500));
    expect(await createStorage({ client, bucket: "b" }).getObjectBytes(KEY)).toEqual({ ok: false, reason: "failed" });
  });
});

describe("putObject and presignDownload", () => {
  it("stores bytes under the key with the content type", async () => {
    const { client, send } = fakeClient();
    send.mockResolvedValue({} as never);
    const storage = createStorage({ client, bucket: "b", region: "ap-south-1" });
    expect(await storage.putObject(KEY, "application/pdf", new Uint8Array([1, 2, 3]))).toBe(true);
    const command = send.mock.calls[0][0] as { input: { Bucket: string; Key: string; ContentType: string } };
    expect(command.input).toMatchObject({ Bucket: "b", Key: KEY, ContentType: "application/pdf" });
  });

  it("reports a failed put instead of throwing", async () => {
    const { client, send } = fakeClient();
    send.mockRejectedValue(s3Error("AccessDenied", 403));
    const storage = createStorage({ client, bucket: "b", region: "ap-south-1" });
    expect(await storage.putObject(KEY, "application/pdf", new Uint8Array([1]))).toBe(false);
  });

  it("signs a short-lived download link for the key", async () => {
    const { client } = fakeClient();
    const storage = createStorage({ client, bucket: "b", region: "ap-south-1" });
    const url = new URL(await storage.presignDownload(KEY));
    expect(url.pathname).toContain(KEY);
    expect(url.searchParams.get("X-Amz-Expires")).toBe("300");
  });
});
