"use client";

import { startTransition, useActionState, useMemo, useState, type ChangeEvent } from "react";
import Papa from "papaparse";
import { detectColumns, mapRows, MAX_IMPORT_ROWS, type ColumnMapping } from "@/lib/csv";
import { formatDate } from "@/lib/dates";
import { Button, Card, CardHeader, Checkbox, Field, inputClass, LinkButton, Money, Rows, Select } from "@/components/ui";
import { importCsv, type ImportState } from "../actions";

interface ParsedFile {
  name: string;
  headers: string[];
  rows: Record<string, string>[];
}

const count = (n: number, word: string) => `${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`;

export function ImportForm({ accounts }: { accounts: { id: string; name: string }[] }) {
  // A new key clears everything for the next file.
  const [round, setRound] = useState(0);
  const [accountId, setAccountId] = useState(accounts[0].id);
  return (
    <Upload
      key={round}
      accounts={accounts}
      accountId={accountId}
      onAccount={setAccountId}
      onReset={() => setRound((r) => r + 1)}
    />
  );
}

function Upload({
  accounts,
  accountId,
  onAccount,
  onReset,
}: {
  accounts: { id: string; name: string }[];
  accountId: string;
  onAccount: (id: string) => void;
  onReset: () => void;
}) {
  const [state, formAction, pending] = useActionState<ImportState, FormData>(importCsv, undefined);
  const [file, setFile] = useState<ParsedFile | null>(null);
  const [fileError, setFileError] = useState("");
  const [mapping, setMapping] = useState<ColumnMapping>(() => detectColumns([]));
  const [split, setSplit] = useState(false);
  const [flipSign, setFlipSign] = useState(false);

  const ready = Boolean(
    file && mapping.date && mapping.payee && (split ? mapping.debit || mapping.credit : mapping.amount),
  );
  const mapped = useMemo(() => {
    if (!file || !ready) return null;
    const columns = split ? { ...mapping, amount: null } : { ...mapping, debit: null, credit: null };
    return mapRows(file.rows, columns, { flipSign });
  }, [file, ready, mapping, split, flipSign]);
  const rowCount = mapped?.transactions.length ?? 0;
  const tooMany = rowCount > MAX_IMPORT_ROWS;

  function choose(e: ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    setFile(null);
    setFileError("");
    if (!picked) return;
    Papa.parse<Record<string, string>>(picked, {
      header: true,
      skipEmptyLines: true,
      complete: ({ data, meta }) => {
        const headers = (meta.fields ?? []).filter((h) => h.trim() !== "");
        if (!headers.length || !data.length) {
          setFileError("That file has no rows to import. Check that it is a CSV file with a header line.");
          return;
        }
        const detected = detectColumns(headers);
        setMapping(detected);
        setSplit(!detected.amount && Boolean(detected.debit || detected.credit));
        setFlipSign(false);
        setFile({ name: picked.name, headers, rows: data });
      },
      error: () => setFileError("That file could not be read. Try downloading it from your bank again."),
    });
  }

  function submit() {
    if (!file || !mapped) return;
    const data = new FormData();
    data.set("accountId", accountId);
    data.set("filename", file.name);
    data.set("transactions", JSON.stringify(mapped.transactions));
    startTransition(() => formAction(data));
  }

  const columnSelect = (key: keyof ColumnMapping, label: string, optional = false) => (
    <Field label={label}>
      <Select value={mapping[key] ?? ""} onChange={(e) => setMapping({ ...mapping, [key]: e.target.value || null })}>
        <option value="">{optional ? "None" : "Choose a column"}</option>
        {file?.headers.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </Select>
    </Field>
  );

  if (state?.result) {
    const { imported, duplicates } = state.result;
    return (
      <Card className="px-6 py-10 text-center" role="status">
        <p className="text-lg font-semibold text-slate-900">
          Imported {count(imported, "transaction")}, skipped {duplicates.toLocaleString("en-US")} that{" "}
          {duplicates === 1 ? "was" : "were"} already here.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <LinkButton href="/transactions">View transactions</LinkButton>
          <Button variant="secondary" onClick={onReset}>
            Import another file
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
        <Field label="Account">
          <Select value={accountId} onChange={(e) => onAccount(e.target.value)}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="CSV file">
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={choose}
            disabled={pending}
            className={`${inputClass} py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:font-semibold`}
          />
        </Field>
        {fileError ? (
          <p role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-sm font-medium text-red-700 sm:col-span-2">
            {fileError}
          </p>
        ) : null}
      </Card>

      {file ? (
        <Card className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
          <p className="text-sm text-slate-600 sm:col-span-2">
            Check that each column is matched correctly. The preview below updates as you change them.
          </p>
          {columnSelect("date", "Date")}
          {columnSelect("payee", "Description")}
          <div className="sm:col-span-2">
            <Checkbox
              label="This file has separate money out and money in columns"
              checked={split}
              onChange={(e) => setSplit(e.target.checked)}
            />
          </div>
          {split ? (
            <>
              {columnSelect("debit", "Money out (debit)", true)}
              {columnSelect("credit", "Money in (credit)", true)}
            </>
          ) : (
            columnSelect("amount", "Amount")
          )}
          {columnSelect("memo", "Memo (optional)", true)}
          {split ? null : (
            <div className="sm:col-span-2">
              <Checkbox
                label="Purchases show as positive numbers in this file"
                checked={flipSign}
                onChange={(e) => setFlipSign(e.target.checked)}
              />
            </div>
          )}
        </Card>
      ) : null}

      {file && !mapped ? (
        <p className="text-[15px] text-slate-600">Choose the date, description and amount columns to see a preview.</p>
      ) : null}

      {mapped ? (
        <Card className="overflow-hidden">
          <CardHeader
            title="Preview"
            subtitle={`${count(rowCount, "row")} ready, ${mapped.skipped.length.toLocaleString("en-US")} skipped.`}
          />
          <Rows className="mt-2">
            {mapped.transactions.slice(0, 8).map((t, i) => (
              <li key={i} className="flex min-h-14 items-center gap-3 px-4 py-2 sm:px-5">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-slate-900">{t.payee}</p>
                  <p className="truncate text-sm text-slate-500">
                    {formatDate(t.date, { weekday: false, year: true })}
                    {t.memo ? ` · ${t.memo}` : ""}
                  </p>
                </div>
                <Money cents={t.amountCents} signed className="shrink-0 font-semibold" />
              </li>
            ))}
          </Rows>
          {mapped.skipped.length ? (
            <div className="border-t border-slate-100 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:px-5">
              <p className="font-medium">These rows will be skipped:</p>
              <ul className="mt-1">
                {mapped.skipped.slice(0, 5).map((s) => (
                  <li key={s.line}>
                    Line {s.line}: {s.reason}
                  </li>
                ))}
              </ul>
              {mapped.skipped.length > 5 ? <p>And {count(mapped.skipped.length - 5, "more row")}.</p> : null}
            </div>
          ) : null}
        </Card>
      ) : null}

      {tooMany || state?.error ? (
        <p role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-sm font-medium text-red-700">
          {tooMany
            ? "You can import up to 5,000 rows at a time. Split the file and import each part."
            : state?.error}
        </p>
      ) : null}

      {mapped ? (
        <Button onClick={submit} disabled={pending || !rowCount || tooMany} className="w-full sm:w-auto">
          {pending ? "Importing…" : `Import ${count(rowCount, "transaction")}`}
        </Button>
      ) : null}
    </div>
  );
}
