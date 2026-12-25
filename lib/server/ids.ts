import { randomInt } from "node:crypto";

const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const LENGTH = 10;

/** A random name for a short link. There are 62^10 of them, so nobody finds one by trying. */
export function createId(): string {
  let id = "";
  for (let i = 0; i < LENGTH; i++) id += ALPHABET[randomInt(ALPHABET.length)];
  return id;
}

export function isId(text: string): boolean {
  return /^[0-9A-Za-z]{10}$/.test(text);
}
