import { headers } from "next/headers";
import { and, asc, desc, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db";
import { invites, memberships, users } from "@/db/schema";
import { requireContext } from "@/lib/auth";
import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/client";
import { Badge, Card, CardHeader, Field, Input, PageHeader, Row, Rows, Select } from "@/components/ui";
import { BACK_TO_SETTINGS } from "../shared";
import { createInvite, removeMember, revokeInvite, updateHousehold } from "./actions";
import { US_TIMEZONES } from "./timezones";

export const metadata = { title: "Household and sharing" };

async function requestOrigin(): Promise<string> {
  const h = await headers();
  const first = (name: string) => h.get(name)?.split(",")[0].trim();
  const host = first("x-forwarded-host") || first("host") || "localhost:3000";
  const proto = first("x-forwarded-proto") || (/^(localhost|127\.)/.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}

export default async function HouseholdPage() {
  const ctx = await requireContext();
  const isOwner = ctx.role === "owner";
  const [members, pending, origin] = await Promise.all([
    db
      .select({
        id: memberships.id,
        userId: users.id,
        name: users.name,
        email: users.email,
        role: memberships.role,
      })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(eq(memberships.householdId, ctx.householdId))
      .orderBy(asc(memberships.createdAt)),
    isOwner
      ? db
          .select()
          .from(invites)
          .where(
            and(
              eq(invites.householdId, ctx.householdId),
              isNull(invites.acceptedAt),
              gt(invites.expiresAt, new Date()),
            ),
          )
          .orderBy(desc(invites.createdAt))
      : Promise.resolve([]),
    requestOrigin(),
  ]);
  const tz = ctx.household.timezone;
  const zones = US_TIMEZONES.some(([v]) => v === tz) ? US_TIMEZONES : [...US_TIMEZONES, [tz, tz] as const];
  const expires = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric" });

  return (
    <>
      <PageHeader back={BACK_TO_SETTINGS} title="Household and sharing" />

      <Card className="mb-5 p-4 sm:p-5">
        <ActionForm action={updateHousehold} className="space-y-4">
          <Field label="Household name">
            <Input name="name" defaultValue={ctx.household.name} maxLength={80} required />
          </Field>
          <Field label="Timezone" hint="Used to decide what day it is for your budget.">
            {/* Keyed so the form shows the saved value after React resets it. */}
            <Select key={tz} name="timezone" defaultValue={tz}>
              {zones.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <SubmitButton className="w-full sm:w-auto" pendingText="Saving…">
            Save household
          </SubmitButton>
        </ActionForm>
      </Card>

      <Card className="mb-5 overflow-hidden">
        <CardHeader
          title="Members"
          subtitle={isOwner ? undefined : "Only an owner can invite or remove people."}
        />
        <Rows className="mt-2">
          {members.map((m) => (
            <Row key={m.id} className="flex-wrap">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-medium text-slate-900">
                  {m.name}
                  <Badge tone={m.role === "owner" ? "green" : "neutral"}>{m.role === "owner" ? "Owner" : "Member"}</Badge>
                  {m.userId === ctx.user.id ? <Badge tone="blue">You</Badge> : null}
                </p>
                <p className="truncate text-sm text-slate-500">{m.email}</p>
              </div>
              {isOwner && m.userId !== ctx.user.id ? (
                <form action={removeMember.bind(null, m.id)}>
                  <ConfirmSubmit confirmText="Tap again to remove">Remove</ConfirmSubmit>
                </form>
              ) : null}
            </Row>
          ))}
        </Rows>
      </Card>

      {isOwner ? (
        <Card className="p-4 sm:p-5">
          <h2 className="text-base font-semibold text-slate-900">Invite someone</h2>
          <p className="mt-1 mb-4 text-sm text-slate-600">
            Anyone with the link can join this household&apos;s budget for 7 days, so only send it to people you trust.
          </p>
          <ActionForm action={createInvite}>
            <SubmitButton className="w-full sm:w-auto" pendingText="Creating…">
              Create invite link
            </SubmitButton>
          </ActionForm>
          {pending.length ? (
            <ul className="mt-4 space-y-4">
              {pending.map((i) => (
                <li key={i.id} className="border-t border-slate-100 pt-4">
                  <Field label={`Invite link, expires ${expires.format(i.expiresAt)}`} hint="Press and hold to copy it.">
                    <Input readOnly value={`${origin}/signup?invite=${i.token}`} />
                  </Field>
                  <form action={revokeInvite.bind(null, i.id)} className="mt-2">
                    <ConfirmSubmit confirmText="Tap again to revoke">Revoke link</ConfirmSubmit>
                  </form>
                </li>
              ))}
            </ul>
          ) : null}
        </Card>
      ) : null}
    </>
  );
}
