import { GetBucketCorsCommand, PutBucketCorsCommand, S3Client } from "@aws-sdk/client-s3";

// Lets browsers use the bucket from the app's own addresses only. Safe to run again.
const names = ["NEXT_PUBLIC_APP_URL", "STORAGE_ENDPOINT", "STORAGE_REGION", "STORAGE_KEY_ID", "STORAGE_SECRET"];
const missing = names.filter((name) => !process.env[name]);

const origins = () => {
  const own = [new URL(process.env.NEXT_PUBLIC_APP_URL!).origin, "http://localhost:3000"];
  return [...new Set(process.env.LOCKIN_TEST === "yes" ? [...own, "http://localhost:3100"] : own)];
};

async function setUp() {
  const s3 = new S3Client({
    endpoint: process.env.STORAGE_ENDPOINT,
    region: process.env.STORAGE_REGION,
    credentials: { accessKeyId: process.env.STORAGE_KEY_ID!, secretAccessKey: process.env.STORAGE_SECRET! },
    forcePathStyle: true,
  });
  const Bucket = "pdfs";
  const AllowedOrigins = origins();
  await s3.send(
    new PutBucketCorsCommand({
      Bucket,
      CORSConfiguration: { CORSRules: [{ AllowedOrigins, AllowedMethods: ["GET", "POST"], AllowedHeaders: ["*"], MaxAgeSeconds: 3600 }] },
    }),
  );
  const { CORSRules } = await s3.send(new GetBucketCorsCommand({ Bucket }));
  console.log(`Browsers may use the bucket from: ${CORSRules?.flatMap((rule) => rule.AllowedOrigins ?? []).join(", ")}`);
}

if (missing.length) {
  console.error(`Missing environment variables: ${missing.join(", ")}. See .env.example.`);
  process.exitCode = 1;
} else {
  await setUp().catch((error: unknown) => {
    // Only the name, because the rest can carry the endpoint and key id.
    console.error(`Failed: ${(error as { name?: string }).name ?? "unknown"}`);
    process.exitCode = 1;
  });
}
