"use server";

import { redirect } from "next/navigation";
import { createHash, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import { and, eq, gt, isNull, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { invites, memberships, signupCodes, users } from "@/db/schema";
import { createHouseholdFor } from "@/lib/household";
import { adminEmails, createSession, destroySession } from "@/lib/auth";
import { passwordProblem } from "@/lib/password";
import { allowTry, clearTries, clientIp, TOO_MANY } from "@/lib/rate-limit";
import { normalizeCode } from "@/lib/signup-code";
import type { ActionResult } from "@/components/client";

const signupSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(80),
  email: z.string().trim().toLowerCase().max(254).email("Enter a valid email address."),
  password: z.string(),
  code: z.string().trim().optional(),
  invite: z.string().trim().optional(),
  timezone: z.string().trim().max(64).optional(),
});

function validTimezone(tz: string | undefined): string | undefined {
  if (!tz) return undefined;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return undefined;
  }
}

const INVITE_GONE = "That invite link has expired or was already used.";
const BAD_CODE = "That invite code is not right, or it has been used up. Ask whoever shared the app with you.";
const EMAIL_TAKEN = "There is already an account with that email. Try signing in.";

/** Compares two secrets without the time taken hinting at how much matched. */
function sameSecret(a: string, b: string): boolean {
  const digest = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(digest(a), digest(b));
}

/** Thrown inside the sign-up transaction to undo it. The message is shown to the person. */
class SignupRefused extends Error {}

/** Matches a code that can still be used. */
const usableCode = (code: string) =>
  and(
    eq(signupCodes.code, normalizeCode(code)),
    eq(signupCodes.active, true),
    lt(signupCodes.usedCount, signupCodes.maxUses),
  );

export async function signup(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const parsed = signupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { name, email, password, code, invite: inviteToken } = parsed.data;
  const problem = passwordProblem(password);
  if (problem) return { error: problem };
  if (!(await allowTry(`signup:${await clientIp()}`, 20, 60))) return { error: TOO_MANY };

  const invite = inviteToken
    ? (
        await db
          .select()
          .from(invites)
          .where(and(eq(invites.token, inviteToken), isNull(invites.acceptedAt), gt(invites.expiresAt, new Date())))
          .limit(1)
      )[0]
    : undefined;
  if (inviteToken && !invite) return { error: INVITE_GONE };

  const required = process.env.SIGNUP_CODE?.trim();
  const needsCode = !invite && (Boolean(required) || adminEmails().length > 0);
  const usesSharedCode = Boolean(required) && sameSecret(code ?? "", required ?? "");
  const adminCode = needsCode && !usesSharedCode ? (code ?? "") : null;
  if (adminCode !== null) {
    const [found] = await db.select({ id: signupCodes.id }).from(signupCodes).where(usableCode(adminCode)).limit(1);
    if (!found) return { error: BAD_CODE };
  }

  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing.length) return { error: EMAIL_TAKEN };

  const passwordHash = await bcrypt.hash(password, 11);
  let userId: string | null;
  try {
    userId = await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ name, email, passwordHash })
        .onConflictDoNothing({ target: users.email })
        .returning({ id: users.id });
      if (!user) return null;
      if (invite) {
        // Claimed in one statement, so a link works once even if two people use it at the same moment.
        const claimed = await tx
          .update(invites)
          .set({ acceptedBy: user.id, acceptedAt: new Date() })
          .where(and(eq(invites.id, invite.id), isNull(invites.acceptedAt)))
          .returning({ id: invites.id });
        if (!claimed.length) throw new SignupRefused(INVITE_GONE);
        await tx.insert(memberships).values({ userId: user.id, householdId: invite.householdId, role: "member" });
      } else {
        if (adminCode !== null) {
          // Checked and counted in one statement, so the limit holds when people sign up at the same moment.
          const counted = await tx
            .update(signupCodes)
            .set({ usedCount: sql`${signupCodes.usedCount} + 1` })
            .where(usableCode(adminCode))
            .returning({ id: signupCodes.id });
          if (!counted.length) throw new SignupRefused(BAD_CODE);
        }
        await createHouseholdFor(tx, { id: user.id, name }, validTimezone(parsed.data.timezone));
      }
      return user.id;
    });
  } catch (e) {
    if (e instanceof SignupRefused) return { error: e.message };
    throw e;
  }
  if (!userId) return { error: EMAIL_TAKEN };

  await createSession(userId);
  redirect(invite ? "/" : "/welcome");
}

// A fixed hash to compare against when the email is unknown, so response time
// does not reveal which emails have accounts.
const DUMMY_HASH = "$2b$11$Q.dFJKhBOd/WTWy4YOJOvuzkpj2ylw3iGXCB3Nd9rNIIMOfeQ3LEO";

export async function login(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };
  const ip = await clientIp();
  const here = `login:${email}|${ip}`;
  const account = `login-email:${email}`;
  // The last limit slows guessing at one account from many addresses. Do not set
  // it much lower: reaching it also keeps the account's owner from signing in.
  const allowed =
    (await allowTry(`login-ip:${ip}`, 40, 15)) &&
    (await allowTry(here, 10, 15)) &&
    (await allowTry(account, 20, 60));
  if (!allowed) return { error: TOO_MANY };
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH).catch(() => false);
  if (!user || !ok) return { error: "That email and password do not match." };
  await clearTries(here);
  await clearTries(account);
  await createSession(user.id);
  redirect("/");
}

export async function logout(): Promise<void> {
  await destroySession();
  redirect("/login");
}
