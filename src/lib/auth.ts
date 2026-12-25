import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt, ne } from "drizzle-orm";
import { db } from "@/db";
import { households, memberships, sessions, users } from "@/db/schema";
import { todayISO, type ISODate } from "./dates";

const COOKIE = "payday_session";
const SESSION_DAYS = 30;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function newToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export async function createSession(userId: string): Promise<void> {
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  await db.insert(sessions).values({ tokenHash: hashToken(token), userId, expiresAt });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
  jar.delete(COOKIE);
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Signs the user out everywhere except the browser making this request. */
export async function destroyOtherSessions(tx: Tx, userId: string): Promise<void> {
  const token = (await cookies()).get(COOKIE)?.value ?? "";
  await tx.delete(sessions).where(and(eq(sessions.userId, userId), ne(sessions.tokenHash, hashToken(token))));
}

export interface AppContext {
  user: { id: string; email: string; name: string };
  householdId: string;
  household: { id: string; name: string; timezone: string };
  role: "owner" | "member";
  /** Runs the app itself, as opposed to owning a household. */
  isAdmin: boolean;
  /** Today's date in the household's timezone. */
  today: ISODate;
}

/** ADMIN_EMAILS is a comma-separated list. Nobody is an admin when it is not set. */
export function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/** The signed-in user and their household, or null. Cached per request. */
export const getContext = cache(async (): Promise<AppContext | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const rows = await db
    .select({
      user: { id: users.id, email: users.email, name: users.name },
      household: { id: households.id, name: households.name, timezone: households.timezone },
      role: memberships.role,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .innerJoin(memberships, eq(memberships.userId, users.id))
    .innerJoin(households, eq(households.id, memberships.householdId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())))
    .orderBy(memberships.createdAt)
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  return {
    user: row.user,
    household: row.household,
    householdId: row.household.id,
    role: row.role,
    isAdmin: adminEmails().includes(row.user.email),
    today: todayISO(row.household.timezone),
  };
});

/**
 * Use at the top of every page and server action inside the app.
 * Redirects to /login when signed out. Always scope queries by ctx.householdId.
 */
export async function requireContext(): Promise<AppContext> {
  const ctx = await getContext();
  if (!ctx) redirect("/login");
  return ctx;
}

/** Use instead of requireContext in everything under /admin. Others see "not found". */
export async function requireAdmin(): Promise<AppContext> {
  const ctx = await requireContext();
  if (!ctx.isAdmin) notFound();
  return ctx;
}
