import { requireContext } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { createGoal } from "../actions";
import { getGoalChoices } from "../choices";
import { GoalForm } from "../goal-form";

export const metadata = { title: "Add a goal" };

export default async function NewGoalPage() {
  const ctx = await requireContext();
  return (
    <>
      <PageHeader back={{ href: "/goals", label: "Goals" }} title="Add a goal" />
      <GoalForm action={createGoal} {...await getGoalChoices(ctx.householdId)} />
    </>
  );
}
