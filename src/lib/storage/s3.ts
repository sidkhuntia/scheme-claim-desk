import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { MAX_UPLOAD_BYTES, validateUpload, type UploadCheck } from "./limits";

export const PRESIGN_EXPIRES_SECONDS = 300;

export type StorageOptions = {
  client?: S3Client;
  bucket?: string;
  region?: string;
};

export type PresignResult =
  | {
      ok: true;
      url: string;
      headers: { "Content-Type": string };
      expiresIn: number;
    }
  | Extract<UploadCheck, { ok: false }>;

export type GetResult =
  | { ok: true; bytes: Uint8Array; contentType: string | undefined }
  | { ok: false; reason: "not_found" | "too_large" | "failed" };

export type DeleteResult =
  | { ok: true }
  | { ok: false; reason: "access_denied" | "failed" };

function errorInfo(err: unknown): { name: string; status?: number } {
  const e = err as { name?: string; $metadata?: { httpStatusCode?: number } };
  return { name: e?.name ?? "Error", status: e?.$metadata?.httpStatusCode };
}

function isMissing(err: unknown): boolean {
  const { name, status } = errorInfo(err);
  return name === "NoSuchKey" || name === "NotFound" || status === 404;
}

export function createStorage(options: StorageOptions = {}) {
  const bucket = options.bucket ?? process.env.BUCKET_NAME;
  const region = options.region ?? process.env.BUCKET_REGION;
  if (!bucket) throw new Error("BUCKET_NAME is not set");

  // WHEN_REQUIRED: the default would add a CRC32 of an empty body to the
  // presigned URL, which the browser's real body would then fail to match.
  const client =
    options.client ??
    new S3Client({
      region,
      credentials: fromNodeProviderChain(),
      requestChecksumCalculation: "WHEN_REQUIRED",
    });

  // A presigned PUT cannot express a size range, so the exact length is signed
  // (the browser knows File.size). Content-Type is signed too. Anything else
  // fails the signature check at S3.
  async function presignUpload(
    key: string,
    contentType: string,
    size: number,
  ): Promise<PresignResult> {
    const check = validateUpload({ contentType, size });
    if (!check.ok) return check;
    const url = await getSignedUrl(
      client,
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        ContentType: check.contentType,
        ContentLength: size,
      }),
      {
        expiresIn: PRESIGN_EXPIRES_SECONDS,
        signableHeaders: new Set(["content-type"]),
      },
    );
    return {
      ok: true,
      url,
      headers: { "Content-Type": check.contentType },
      expiresIn: PRESIGN_EXPIRES_SECONDS,
    };
  }

  async function getObjectBytes(key: string): Promise<GetResult> {
    try {
      const res = await client.send(
        new GetObjectCommand({ Bucket: bucket, Key: key }),
      );
      if ((res.ContentLength ?? 0) > MAX_UPLOAD_BYTES) {
        if (res.Body && "destroy" in res.Body) res.Body.destroy();
        return { ok: false, reason: "too_large" };
      }
      if (!res.Body) return { ok: false, reason: "failed" };
      const bytes = await res.Body.transformToByteArray();
      return { ok: true, bytes, contentType: res.ContentType };
    } catch (err) {
      return { ok: false, reason: isMissing(err) ? "not_found" : "failed" };
    }
  }

  // S3 answers 204 for a missing key on an unversioned bucket; NoSuchKey is
  // still treated as success so the call stays idempotent either way.
  async function deleteObject(key: string): Promise<DeleteResult> {
    try {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
      return { ok: true };
    } catch (err) {
      if (isMissing(err)) return { ok: true };
      const { name, status } = errorInfo(err);
      const denied = status === 403 || name === "AccessDenied";
      return { ok: false, reason: denied ? "access_denied" : "failed" };
    }
  }

  async function objectExists(key: string): Promise<boolean> {
    try {
      await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
      return true;
    } catch (err) {
      if (isMissing(err)) return false;
      throw err;
    }
  }

  // For files the server already holds (an upload that came through a server action).
  async function putObject(key: string, contentType: string, bytes: Uint8Array): Promise<boolean> {
    try {
      await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType, Body: bytes }));
      return true;
    } catch {
      return false;
    }
  }

  async function presignDownload(key: string): Promise<string> {
    return getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: key }), {
      expiresIn: PRESIGN_EXPIRES_SECONDS,
    });
  }

  return { presignUpload, getObjectBytes, deleteObject, objectExists, putObject, presignDownload };
}

export type Storage = ReturnType<typeof createStorage>;
