import { createHmac } from "node:crypto";
import { isIP } from "node:net";

/** Addresses that cannot be told apart share one budget. */
const SHARED = "shared";

/** Only the header that the proxy in front of this app writes itself. A visitor can invent all others. */
function clientAddress(headers: Headers, proxy: string | undefined): string {
  let value = "";
  if (proxy === "vercel") value = headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "";
  if (proxy === "cloudflare") value = headers.get("cf-connecting-ip")?.trim() ?? "";
  const version = isIP(value);
  if (version === 0) return SHARED;
  return version === 6 ? network(value) : value;
}

/** One home gets a whole /64 network of IPv6 addresses, so only the first half counts. */
function network(ip: string): string {
  const [head, tail] = new URL(`http://[${ip.split("%")[0]}]`).hostname.slice(1, -1).split("::");
  const groups = head === "" ? [] : head.split(":");
  const rest = tail ? tail.split(":") : [];
  while (groups.length + rest.length < 8) groups.push("0");
  return [...groups, ...rest].slice(0, 4).join(":");
}

/** Names a visitor without keeping the address. Without the salt, all addresses could be tried out. */
export function clientKey(headers: Headers, proxy: string | undefined, salt: string): string {
  return createHmac("sha256", salt).update(clientAddress(headers, proxy)).digest("hex");
}

/** Seconds until the next hour starts. */
export function secondsLeft(now: number): number {
  return 3600 - (Math.floor(now / 1000) % 3600);
}
