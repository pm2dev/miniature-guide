import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { categories } from "@/db/schema";
import { iconFor } from "@/lib/category-icon";
import { centsToInput } from "@/lib/money";
import { ActionForm, SubmitButton, type FormAction } from "@/components/client";
import { Card, Field, Input, MoneyInput } from "@/components/ui";

export async function CategoryForm({
  action,
  category,
  householdId,
}: {
  action: FormAction;
  category?: typeof categories.$inferSelect;
  householdId: string;
}) {
  const groups = await db
    .selectDistinct({ name: categories.groupName })
    .from(categories)
    .where(eq(categories.householdId, householdId))
    .orderBy(asc(categories.groupName));

  return (
    <Card className="p-4 sm:p-5">
      <ActionForm action={action} className="space-y-4">
        <Field label="Name">
          <Input name="name" defaultValue={category?.name} placeholder="Groceries" maxLength={80} required />
        </Field>
        <Field label="Icon" hint="One emoji. Leave it blank and Payday picks one from the name.">
          <Input
            name="icon"
            defaultValue={category?.icon ?? undefined}
            placeholder={iconFor(category?.name ?? "Groceries")}
            maxLength={32}
            className="max-w-24"
          />
        </Field>
        <Field label="Group" hint="Pick a group or type a new one.">
          <Input
            name="groupName"
            defaultValue={category?.groupName ?? "Everyday"}
            list="category-groups"
            maxLength={60}
          />
          <datalist id="category-groups">
            {groups.map((g) => (
              <option key={g.name} value={g.name} />
            ))}
          </datalist>
        </Field>
        <Field
          label="Usual amount each payday"
          hint="Optional. It fills in when you use your usual amounts on a payday."
        >
          <MoneyInput
            name="usual"
            defaultValue={category?.defaultPerPaydayCents ? centsToInput(category.defaultPerPaydayCents) : undefined}
          />
        </Field>
        <SubmitButton className="w-full sm:w-auto" pendingText="Saving…">
          {category ? "Save changes" : "Add category"}
        </SubmitButton>
      </ActionForm>
    </Card>
  );
}
