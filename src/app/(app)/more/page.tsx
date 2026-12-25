import { requireContext } from "@/lib/auth";
import { MoreLinks } from "@/components/nav";
import { Card, PageHeader } from "@/components/ui";

export const metadata = { title: "More" };

export default async function MorePage() {
  const ctx = await requireContext();
  return (
    <>
      <PageHeader title="More" subtitle={ctx.household.name} />
      <Card className="overflow-hidden">
        <MoreLinks isAdmin={ctx.isAdmin} />
      </Card>
    </>
  );
}
