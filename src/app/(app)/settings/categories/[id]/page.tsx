import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { categories } from "@/db/schema";
import { requireContext } from "@/lib/auth";
import { ConfirmSubmit } from "@/components/client";
import { Button, Card, PageHeader } from "@/components/ui";
import { UUID_RE } from "../../shared";
import { deleteCategory, setCategoryArchived, updateCategory } from "../actions";
import { CategoryForm } from "../category-form";

export const metadata = { title: "Edit category" };

export default async function EditCategoryPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireContext();
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const [category] = await db
    .select()
    .from(categories)
    .where(and(eq(categories.id, id), eq(categories.householdId, ctx.householdId)));
  if (!category) notFound();

  return (
    <>
      <PageHeader back={{ href: "/settings/categories", label: "Spending categories" }} title="Edit category" />
      <CategoryForm
        action={updateCategory.bind(null, category.id)}
        category={category}
        householdId={ctx.householdId}
      />
      <Card className="mt-5 p-4 sm:p-5">
        <p className="mb-3 text-sm text-slate-600">
          {category.archived
            ? "This category is archived. Bring it back to use it on your paydays again."
            : "Archiving hides a category you no longer use and keeps its history."}
        </p>
        <form action={setCategoryArchived.bind(null, category.id, !category.archived)}>
          <Button variant="secondary">{category.archived ? "Unarchive category" : "Archive category"}</Button>
        </form>
        <p className="mt-5 mb-3 text-sm text-slate-600">
          If you delete it, payday plans that use it lose that line, and its transactions become uncategorised.
        </p>
        <form action={deleteCategory.bind(null, category.id)}>
          <ConfirmSubmit confirmText="Tap again to delete">Delete category</ConfirmSubmit>
        </form>
      </Card>
    </>
  );
}
