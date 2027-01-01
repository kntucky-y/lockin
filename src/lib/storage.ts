import "server-only";
import { DeleteObjectCommand, GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "@/lib/env";
import { MAX_FILE_BYTES } from "@/lib/limits";
import type { UploadLink } from "@/lib/types";

const Bucket = "pdfs";
// PDF.js accepts a header anywhere in this much of the file.
const HEADER_BYTES = 1024;

let client: S3Client | undefined;
const s3 = () =>
  (client ??= new S3Client({
    endpoint: env.storageEndpoint(),
    region: env.storageRegion(),
    credentials: { accessKeyId: env.storageKeyId(), secretAccessKey: env.storageSecret() },
    // Keeps every link on the one address the security policy allows.
    forcePathStyle: true,
  }));

export const keyFor = (owner: string, documentId: string) => `${owner}/${documentId}.pdf`;

// The storage itself enforces these conditions, whatever the browser sends.
export async function uploadLink(key: string): Promise<UploadLink> {
  return createPresignedPost(s3(), {
    Bucket,
    Key: key,
    Expires: 120,
    Fields: { "Content-Type": "application/pdf" },
    Conditions: [
      ["eq", "$Content-Type", "application/pdf"],
      ["content-length-range", 1, MAX_FILE_BYTES],
    ],
  });
}

export async function downloadLink(key: string): Promise<string> {
  return getSignedUrl(s3(), new GetObjectCommand({ Bucket, Key: key }), { expiresIn: 3600 });
}

export async function inspectObject(key: string): Promise<{ size: number; isPdf: boolean } | null> {
  try {
    const { Body, ContentRange } = await s3().send(new GetObjectCommand({ Bucket, Key: key, Range: `bytes=0-${HEADER_BYTES - 1}` }));
    const head = (await Body?.transformToString("latin1")) ?? "";
    return { size: Number(ContentRange?.split("/")[1]), isPdf: head.includes("%PDF-") };
  } catch (error) {
    if ((error as { name?: string }).name === "NoSuchKey") return null;
    throw error;
  }
}

// Storage answers the same whether or not the file was there.
export async function removeObject(key: string): Promise<void> {
  await s3().send(new DeleteObjectCommand({ Bucket, Key: key }));
}
