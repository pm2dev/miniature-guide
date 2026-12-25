export const WIDGETS = [
  { id: "payday", title: "Payday", text: "This paycheck, the next one, and what is left to assign." },
  { id: "net-worth", title: "Net worth", text: "What you have minus what you owe, over time." },
  { id: "recurring", title: "Recurring", text: "Bills and subscriptions due in the next two weeks." },
  { id: "spending", title: "Spending", text: "This month against last month." },
  { id: "budget", title: "Budget", text: "What is available in each category." },
  { id: "transactions", title: "Transactions", text: "Your latest activity." },
  { id: "goals", title: "Goals", text: "What you are saving for." },
  { id: "debt", title: "Debt payoff", text: "What you owe and how much is paid." },
] as const;

export type WidgetId = (typeof WIDGETS)[number]["id"];
export type WidgetSetting = { id: WidgetId; hidden: boolean };

const isWidget = (id: unknown): id is WidgetId => WIDGETS.some((w) => w.id === id);

/** The saved layout with unknown widgets dropped and new ones added at the end. */
export function readLayout(saved: { id: string; hidden: boolean }[] | null | undefined): WidgetSetting[] {
  const layout: WidgetSetting[] = [];
  for (const s of saved ?? []) {
    if (isWidget(s.id) && !layout.some((l) => l.id === s.id)) layout.push({ id: s.id, hidden: s.hidden === true });
  }
  for (const w of WIDGETS) if (!layout.some((l) => l.id === w.id)) layout.push({ id: w.id, hidden: false });
  return layout;
}

/** Swaps a widget with its neighbour. Unknown ids and moves past the end change nothing. */
export function moveWidget(layout: WidgetSetting[], id: string, by: -1 | 1): WidgetSetting[] {
  const from = layout.findIndex((w) => w.id === id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= layout.length) return layout;
  const next = [...layout];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}
