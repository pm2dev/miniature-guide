export interface CategoryChoice {
  id: string;
  name: string;
  groupName: string;
}

/** <option>s for a category <select>, grouped by groupName. */
export function CategoryOptions({ categories }: { categories: CategoryChoice[] }) {
  const groups = new Map<string, CategoryChoice[]>();
  for (const c of categories) groups.set(c.groupName, [...(groups.get(c.groupName) ?? []), c]);
  return [...groups].map(([group, items]) => (
    <optgroup key={group} label={group}>
      {items.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
        </option>
      ))}
    </optgroup>
  ));
}
