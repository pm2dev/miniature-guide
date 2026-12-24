import { EmptyState, LinkButton } from "@/components/ui";

export function NoAccounts() {
  return (
    <EmptyState title="Add an account first" action={<LinkButton href="/settings/accounts/new">Add an account</LinkButton>}>
      Every transaction belongs to an account, such as your checking account or a credit card. Add one, then come back
      here.
    </EmptyState>
  );
}
