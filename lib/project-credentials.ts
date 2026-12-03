import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

export interface ProjectCredentials {
  username: string;
  password: string;
}

function getEncryptionKey() {
  const secret = process.env.PROJECT_CREDENTIALS_KEY;
  if (!secret || secret.length < 32) {
    throw new Error("PROJECT_CREDENTIALS_KEY must be configured with at least 32 characters");
  }
  return createHash("sha256").update(secret).digest();
}

export function encryptProjectCredentials(credentials: ProjectCredentials) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(credentials), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptProjectCredentials(value: string): ProjectCredentials {
  const [version, ivValue, tagValue, dataValue] = value.split(":");
  if (version !== "v1" || !ivValue || !tagValue || !dataValue) {
    throw new Error("Stored project credentials have an unsupported format");
  }
  const decipher = createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    Buffer.from(ivValue, "base64")
  );
  decipher.setAuthTag(Buffer.from(tagValue, "base64"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataValue, "base64")),
    decipher.final(),
  ]).toString("utf8");
  return JSON.parse(decrypted) as ProjectCredentials;
}
