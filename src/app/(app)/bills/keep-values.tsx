"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * React clears a form after its action runs, even when the action returned an
 * error. This cancels that reset so nobody has to type the whole form again.
 */
export function KeepValues({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const cancel = (e: Event) => e.preventDefault();
    node.addEventListener("reset", cancel);
    return () => node.removeEventListener("reset", cancel);
  }, []);
  return <div ref={ref}>{children}</div>;
}
