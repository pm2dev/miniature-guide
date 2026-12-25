import "server-only";
import { headers } from "next/headers";

/** This app's own address, for links people copy: "https://payday.example". */
export async function requestOrigin(): Promise<string> {
  const h = await headers();
  const first = (name: string) => h.get(name)?.split(",")[0].trim();
  const host = first("x-forwarded-host") || first("host") || "localhost:3000";
  const proto = first("x-forwarded-proto") || (/^(localhost|127\.)/.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}
