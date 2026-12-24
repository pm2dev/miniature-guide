import { requireContext } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { createCategory } from "../actions";
import { CategoryForm } from "../category-form";

export const metadata = { title: "Add category" };

export default async function NewCategoryPage() {
  const ctx = await requireContext();
  return (
    <>
      <PageHeader back={{ href: "/settings/categories", label: "Spending categories" }} title="Add category" />
      <CategoryForm action={createCategory} householdId={ctx.householdId} />
    </>
  );
}
