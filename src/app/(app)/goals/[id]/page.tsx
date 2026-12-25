import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { goals } from "@/db/schema";
import { requireContext } from "@/lib/auth";
import { ConfirmSubmit } from "@/components/client";
import { PageHeader } from "@/components/ui";
import { UUID_RE } from "../../settings/shared";
import { deleteGoal, updateGoal } from "../actions";
import { getGoalChoices } from "../choices";
import { GoalForm } from "../goal-form";

export const metadata = { title: "Edit goal" };

export default async function GoalPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireContext();
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const [goal] = await db
    .select()
    .from(goals)
    .where(and(eq(goals.id, id), eq(goals.householdId, ctx.householdId)));
  if (!goal) notFound();
  return (
    <>
      <PageHeader back={{ href: "/goals", label: "Goals" }} title="Edit goal" />
      <GoalForm
        action={updateGoal.bind(null, id)}
        goal={goal}
        {...await getGoalChoices(ctx.householdId, [goal.accountId, goal.categoryId])}
      />
      <form action={deleteGoal.bind(null, id)} className="mt-5">
        <ConfirmSubmit confirmText="Tap again to delete">Delete goal</ConfirmSubmit>
        <p className="mt-2 text-sm text-slate-500">Deleting a goal does not touch the money saved for it.</p>
      </form>
    </>
  );
}
