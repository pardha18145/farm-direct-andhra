// Owner code — deliberately BASIC obfuscation, not encryption.
//
// Pardha's call (2026-11-29): no world-class crypto needed here. The
// code only has to LOOK like a random ID so a casual reader of the
// WhatsApp message doesn't see a phone number in it. The method is a
// simple XOR scramble of "phone|listingId" with a short secret word
// (config.ts), base64-encoded. It is fully synchronous plain
// JavaScript — no WebCrypto, no async, no key import — so it works
// on the plain-http live site and can never block or break the
// "Mark as sold out" WhatsApp link.
//
// Honest limit: the secret word ships in the app (it has to, so the
// app can make codes), so anyone who reads the source could unscramble
// a code. That is accepted for the pilot — the real check is still the
// admin comparing the decoded phone with the WhatsApp SENDER's number,
// which a competitor cannot fake.
//
// (This replaces the earlier RSA-2048/WebCrypto version. The RSA
// private key handed to Pardha for that version is obsolete — old
// RSA Owner codes cannot be decoded by this helper, and vice versa.)

import { APP_CONFIG } from "./config";

function bytesToB64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(bin);
}

function b64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/\s+/g, "");
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/** XOR every byte with the repeating secret word — same op scrambles and unscrambles. */
function xorWithSecret(bytes: Uint8Array, secret: string): Uint8Array {
  const key = new TextEncoder().encode(secret);
  if (key.length === 0) throw new Error("Secret word is empty.");
  const out = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    out[i] = (bytes[i] ?? 0) ^ (key[i % key.length] ?? 0);
  }
  return out;
}

/** Strip a phone down to its last 10 digits (Indian mobile). */
export function last10(raw: string): string {
  const d = raw.replace(/\D/g, "");
  return d.length > 10 ? d.slice(-10) : d;
}

/**
 * Make the Owner code for a listing: scramble { farm phone (last 10),
 * listing ID } with the shared secret word and base64 it. Synchronous
 * — computed while the card renders, so the WhatsApp anchor href is
 * complete before anyone taps it.
 */
export function makeOwnerCode(phone: string, listingId: string): string {
  const payload = `${last10(phone)}|${listingId}`;
  const scrambled = xorWithSecret(
    new TextEncoder().encode(payload),
    APP_CONFIG.ownerCodeSecret,
  );
  return bytesToB64(scrambled);
}

/**
 * Pull the code out of a pasted WhatsApp message, or accept a bare
 * code. The message labels it "ID:" (Pardha's call, 2026-11-29); the
 * older "Owner code:" label is still accepted so messages sent before
 * the rename decode too.
 */
export function extractOwnerCode(text: string): string {
  const m = text.match(/\bID:\s*([A-Za-z0-9+/=]+)/i);
  if (m?.[1]) return m[1];
  const old = text.match(/Owner code:\s*([A-Za-z0-9+/=]+)/i);
  if (old?.[1]) return old[1];
  const te = text.match(/ఓనర్ కోడ్:\s*([A-Za-z0-9+/=]+)/);
  if (te?.[1]) return te[1];
  return text.trim().replace(/\s+/g, "");
}

/**
 * Unscramble an Owner code with the secret word. Runs entirely in the
 * browser; the secret is typed by the admin into the hidden decoder
 * (#/admin/decode) and is never stored or sent anywhere. Throws when
 * the code + secret don't produce a valid phone|listingId payload
 * (wrong secret, or a truncated/pasted-wrong code).
 */
export function parseOwnerCode(
  codeB64: string,
  secret: string,
): { phone: string; listingId: string } {
  if (!secret.trim()) throw new Error("Type the secret word first.");
  if (!codeB64.trim()) throw new Error("Paste the ID first.");
  const plain = xorWithSecret(
    b64ToBytes(extractOwnerCode(codeB64)),
    secret.trim(),
  );
  const text = new TextDecoder().decode(plain);
  const [phone = "", listingId = ""] = text.split("|");
  if (!/^\d{10}$/.test(phone) || !listingId)
    throw new Error(
      "That code didn't unscramble — check the full code was pasted and the secret word is right.",
    );
  return { phone, listingId };
}
