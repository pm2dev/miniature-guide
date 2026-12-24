"use client";

import { useActionState, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "./ui";

/** What every form server action returns. */
export type ActionResult = { error?: string; ok?: boolean; message?: string } | undefined | void;
export type FormAction = (prev: ActionResult, formData: FormData) => Promise<ActionResult>;

/**
 * A <form> wired to a server action with the signature
 *   async function action(prev: ActionResult, formData: FormData): Promise<ActionResult>
 * Shows the returned error (or success message) above the children and clears
 * the fields after success when `resetOnSuccess` is set. Actions that
 * redirect() on success need nothing else.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess,
}: {
  action: FormAction;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const allowReset = useRef(false);
  useEffect(() => {
    if (state?.ok && resetOnSuccess) {
      allowReset.current = true;
      ref.current?.reset();
      allowReset.current = false;
    }
  }, [state, resetOnSuccess]);
  return (
    <form
      ref={ref}
      action={formAction}
      className={className}
      // React resets a form after its action runs, even when the action
      // returned an error. Cancel that so nobody retypes the whole form.
      onReset={(e) => {
        if (!allowReset.current) e.preventDefault();
      }}
    >
      {state?.error ? (
        <p role="alert" className="mb-4 rounded-xl bg-red-50 px-3 py-2.5 text-sm font-medium text-red-700">
          {state.error}
        </p>
      ) : null}
      {state?.ok && state.message ? (
        <p role="status" className="mb-4 rounded-xl bg-brand-50 px-3 py-2.5 text-sm font-medium text-brand-800">
          {state.message}
        </p>
      ) : null}
      {children}
    </form>
  );
}

/** Submit button that disables itself and shows `pendingText` while the action runs. */
export function SubmitButton({
  children,
  pendingText,
  ...props
}: ComponentProps<typeof Button> & { pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" {...props} disabled={pending || props.disabled}>
      {pending && pendingText ? pendingText : children}
    </Button>
  );
}

/**
 * Two-tap destructive button for use inside a <form>: first tap arms it
 * ("Tap again to delete"), second tap submits. No browser confirm() dialog.
 */
export function ConfirmSubmit({
  children,
  confirmText = "Tap again to confirm",
  ...props
}: ComponentProps<typeof Button> & { confirmText?: string }) {
  const [armed, setArmed] = useState(false);
  const { pending } = useFormStatus();
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <Button
      variant="danger"
      {...props}
      type={armed ? "submit" : "button"}
      disabled={pending}
      onClick={(e) => {
        if (!armed) {
          e.preventDefault();
          setArmed(true);
        }
      }}
    >
      {armed ? confirmText : children}
    </Button>
  );
}
