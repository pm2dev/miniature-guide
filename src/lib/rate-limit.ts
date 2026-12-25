import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { eq, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { rateLimits } from "@/db/schema";
import { ipBucket } from "./ip";

export const TOO_MANY = "Too many tries. Wait a while, then try again.";

const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

/**
 * Counts one try and says whether it is within `limit` per window. Call it
 * before the work it protects: the count goes up in a single statement, so
 * tries sent at the same moment cannot slip past. Kept in Postgres so that a
 * deploy does not reset it.
 */
export async function allowTry(key: string, limit: number, windowMinutes: number): Promise<boolean> {
  const resetAt = sql`now() + make_interval(mins => ${windowMinutes}::int)`;
  const [row] = await db
    .insert(rateLimits)
    .values({ key: hashKey(key), count: 1, resetAt })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${rateLimits.resetAt} <= now() then 1 else ${rateLimits.count} + 1 end`,
        resetAt: sql`case when ${rateLimits.resetAt} <= now() then ${resetAt} else ${rateLimits.resetAt} end`,
      },
    })
    .returning({ count: rateLimits.count });
  if (row.count === 1) await db.delete(rateLimits).where(lt(rateLimits.resetAt, sql`now()`));
  return row.count <= limit;
}

export async function clearTries(key: string): Promise<void> {
  await db.delete(rateLimits).where(eq(rateLimits.key, hashKey(key)));
}

/**
 * The visitor's address. Railway's proxy sets X-Real-IP; X-Forwarded-For is not
 * used because a visitor can put anything in it. Behind another host, make sure
 * its proxy sets X-Real-IP too, or everyone shares one limit.
 */
export async function clientIp(): Promise<string> {
  return ipBucket((await headers()).get("x-real-ip"));
}
