import type { SetupStep } from "@/lib/setup";
import { SubmitButton } from "@/components/client";
import { Card, LinkButton } from "@/components/ui";
import { hideSetupCard } from "./actions";

/** The next get-started step, shown on the dashboard until the essential steps are done. */
export function SetupCard({ steps }: { steps: SetupStep[] }) {
  const essential = steps.filter((s) => s.essential);
  const next = essential.find((s) => !s.done);
  if (!next) return null;
  return (
    <Card className="mb-5 border-l-4 border-brand-500 p-4 sm:p-5">
      <p className="text-xs font-semibold tracking-wide text-brand-700 uppercase">
        Get started · {essential.filter((s) => s.done).length} of {essential.length} done
      </p>
      <p className="mt-1 font-semibold text-slate-900">Next: {next.title.charAt(0).toLowerCase() + next.title.slice(1)}</p>
      <p className="mt-1 text-[15px] text-slate-600">{next.text}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <LinkButton href={next.href}>{next.action}</LinkButton>
        <LinkButton href="/guide" variant="secondary">
          See the guide
        </LinkButton>
        <form action={hideSetupCard}>
          <SubmitButton variant="ghost">Hide</SubmitButton>
        </form>
      </div>
    </Card>
  );
}
