"use server";

import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { and, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { invites, memberships, users } from "@/db/schema";
import { createHouseholdFor } from "@/lib/household";
import { createSession, destroySession } from "@/lib/auth";
import type { ActionResult } from "@/components/client";

const signupSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(8, "Use at least 8 characters for your password.").max(200),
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

export async function signup(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const parsed = signupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { name, email, password, code, invite: inviteToken } = parsed.data;

  const invite = inviteToken
    ? (
        await db
          .select()
          .from(invites)
          .where(and(eq(invites.token, inviteToken), isNull(invites.acceptedAt), gt(invites.expiresAt, new Date())))
          .limit(1)
      )[0]
    : undefined;
  if (inviteToken && !invite) return { error: "That invite link has expired or was already used." };

  const required = process.env.SIGNUP_CODE?.trim();
  if (required && !invite && code !== required) {
    return { error: "That invite code is not right. Ask whoever shared the app with you." };
  }

  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing.length) return { error: "There is already an account with that email. Try signing in." };

  const passwordHash = await bcrypt.hash(password, 11);
  const userId = await db.transaction(async (tx) => {
    const [user] = await tx.insert(users).values({ name, email, passwordHash }).returning({ id: users.id });
    if (invite) {
      await tx.insert(memberships).values({ userId: user.id, householdId: invite.householdId, role: "member" });
      await tx.update(invites).set({ acceptedBy: user.id, acceptedAt: new Date() }).where(eq(invites.id, invite.id));
    } else {
      await createHouseholdFor(tx, { id: user.id, name }, validTimezone(parsed.data.timezone));
    }
    return user.id;
  });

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
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH).catch(() => false);
  if (!user || !ok) return { error: "That email and password do not match." };
  await createSession(user.id);
  redirect("/");
}

export async function logout(): Promise<void> {
  await destroySession();
  redirect("/login");
}
