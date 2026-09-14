import "server-only";

const ALGORITHM = "AES-GCM";
const IV_LENGTH = 12;

function getKeyMaterial(): string {
  const key = process.env.SOCIAL_TOKEN_ENCRYPTION_KEY;
  if (!key || key.length < 32) throw new Error("SOCIAL_TOKEN_ENCRYPTION_KEY is not configured.");
  return key;
}

async function deriveKey(): Promise<CryptoKey> {
  const material = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(getKeyMaterial()));
  return crypto.subtle.importKey("raw", material, { name: ALGORITHM }, false, ["encrypt", "decrypt"]);
}

export async function encryptSocialToken(value: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
  const key = await deriveKey();
  const encrypted = await crypto.subtle.encrypt({ name: ALGORITHM, iv }, key, new TextEncoder().encode(value));
  return `${Buffer.from(iv).toString("base64url")}.${Buffer.from(encrypted).toString("base64url")}`;
}

export async function decryptSocialToken(value: string): Promise<string> {
  const [ivPart, encryptedPart] = value.split(".");
  if (!ivPart || !encryptedPart) throw new Error("Invalid encrypted social token.");
  const key = await deriveKey();
  const decrypted = await crypto.subtle.decrypt(
    { name: ALGORITHM, iv: Buffer.from(ivPart, "base64url") },
    key,
    Buffer.from(encryptedPart, "base64url"),
  );
  return new TextDecoder().decode(decrypted);
}
