"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireContext } from "@/lib/auth";
import { HIDE_SETUP_COOKIE } from "@/lib/setup";

/** Hides the get-started card on the dashboard for this browser. The guide itself stays available. */
export async function hideSetupCard(): Promise<void> {
  await requireContext();
  (await cookies()).set(HIDE_SETUP_COOKIE, "1", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 365 * 86_400,
  });
  revalidatePath("/", "layout");
}
