import { requireContext } from "@/lib/auth";
import { Sidebar, TabBar } from "@/components/nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireContext();
  return (
    <>
      <Sidebar householdName={ctx.household.name} isAdmin={ctx.isAdmin} />
      <main className="md:pl-56">
        <div
          className="mx-auto w-full max-w-3xl px-4 has-data-wide:max-w-6xl pt-6 pb-28 sm:px-6 md:pt-8 md:pb-12"
          style={{ paddingTop: "max(1.5rem, env(safe-area-inset-top))" }}
        >
          {children}
        </div>
      </main>
      <TabBar />
    </>
  );
}
