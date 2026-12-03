import { randomUUID } from "crypto";
import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";

export const MAX_VAULT_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

function getVaultDir(): string {
  const configured = process.env.VAULT_STORAGE_DIR || "./storage/vault";
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(process.cwd(), configured);
}

/**
 * Validates file signature (magic bytes) against claimed MIME type to prevent
 * spoofed executable uploads.
 */
export function detectSafeMimeType(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;

  // PDF: %PDF
  if (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46
  ) {
    return "application/pdf";
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "image/png";
  }

  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

function extensionForMime(mime: string): string {
  switch (mime) {
    case "application/pdf":
      return "pdf";
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    default:
      return "bin";
  }
}

/**
 * Saves a validated compliance document outside public/ using a randomized key.
 */
export async function saveVaultFile(
  buffer: Buffer,
  claimedMime: string
): Promise<{ storageKey: string; verifiedMime: string }> {
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_VAULT_FILE_BYTES) {
    throw new Error("File size must be between 1 byte and 10 MB");
  }

  const verifiedMime = detectSafeMimeType(buffer);
  if (!verifiedMime || !ALLOWED_MIME_TYPES.has(verifiedMime)) {
    throw new Error("Unsupported file signature. Allowed: PDF, JPEG, PNG, WebP");
  }

  if (claimedMime && claimedMime !== verifiedMime) {
    // Allow image/jpg alias to normalize to verified image/jpeg
    if (!(claimedMime === "image/jpg" && verifiedMime === "image/jpeg")) {
      throw new Error("File content does not match declared MIME type");
    }
  }

  const vaultDir = getVaultDir();
  await mkdir(vaultDir, { recursive: true });

  const storageKey = `${randomUUID()}.${extensionForMime(verifiedMime)}`;
  const targetPath = path.join(vaultDir, storageKey);
  await writeFile(targetPath, buffer);

  return { storageKey, verifiedMime };
}

/**
 * Reads a stored vault file safely by its randomized storageKey.
 */
export async function readVaultFile(storageKey: string): Promise<Buffer> {
  const safeKey = path.basename(storageKey);
  if (safeKey !== storageKey || safeKey.includes("..")) {
    throw new Error("Invalid storage key");
  }
  const targetPath = path.join(getVaultDir(), safeKey);
  return readFile(targetPath);
}
