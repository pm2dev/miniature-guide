import clsx from "clsx";
import { ArrowDown, ArrowUp } from "lucide-react";
import { requireContext } from "@/lib/auth";
import { WIDGETS } from "@/lib/dashboard";
import { Button, Card, LinkButton, PageHeader } from "@/components/ui";
import { resetLayout, shiftWidget, toggleWidget } from "./actions";
import { loadLayout } from "./layout-data";

export const metadata = { title: "Customize dashboard" };

const arrow =
  "grid size-11 cursor-pointer place-items-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:cursor-default disabled:text-slate-300 disabled:hover:bg-transparent";

export default async function CustomizePage() {
  await requireContext();
  const layout = await loadLayout();
  return (
    <>
      <PageHeader
        back={{ href: "/", label: "Dashboard" }}
        title="Customize dashboard"
        subtitle="Choose what you see and in what order. Only you see this layout."
        action={<LinkButton href="/">Done</LinkButton>}
      />
      <Card className="overflow-hidden">
        <ul className="divide-y divide-slate-100">
          {layout.map((w, i) => {
            const info = WIDGETS.find((x) => x.id === w.id)!;
            return (
              <li key={w.id} className="flex min-h-16 items-center gap-1 py-2 pr-2 pl-4 sm:pl-5">
                <span className="min-w-0 flex-1 pr-2">
                  <span className={clsx("block font-medium", w.hidden ? "text-slate-500" : "text-slate-900")}>
                    {info.title}
                  </span>
                  <span className="block text-sm text-slate-500">{info.text}</span>
                </span>
                <form action={toggleWidget.bind(null, w.id)}>
                  <button
                    role="switch"
                    aria-checked={!w.hidden}
                    aria-label={`Show ${info.title}`}
                    className="grid h-11 w-13 cursor-pointer place-items-center"
                  >
                    <span
                      className={clsx(
                        "flex h-6 w-10 rounded-full p-0.5 transition-colors",
                        w.hidden ? "bg-slate-300" : "bg-good-600",
                      )}
                    >
                      <span
                        className={clsx(
                          "size-5 rounded-full bg-white transition-transform",
                          !w.hidden && "translate-x-4",
                        )}
                      />
                    </span>
                  </button>
                </form>
                <form action={shiftWidget.bind(null, w.id, -1)}>
                  <button className={arrow} disabled={i === 0} aria-label={`Move ${info.title} up`}>
                    <ArrowUp className="size-5" aria-hidden />
                  </button>
                </form>
                <form action={shiftWidget.bind(null, w.id, 1)}>
                  <button className={arrow} disabled={i === layout.length - 1} aria-label={`Move ${info.title} down`}>
                    <ArrowDown className="size-5" aria-hidden />
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      </Card>
      <form action={resetLayout} className="mt-4">
        <Button variant="ghost">Reset to the usual layout</Button>
      </form>
    </>
  );
}
