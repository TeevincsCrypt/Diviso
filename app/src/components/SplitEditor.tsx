import { useState } from "react";
import { bpsToPercent, evenBps, splitAmounts, percentToBps, parseAmount, emptyRow, type EditorState, type RecipientInput, type ValidationIssue } from "../lib/allocation";
import { formatToken } from "../lib/format";
import { loadBook, saveBook, type AddressBook } from "../lib/storage";
import { Button, Field, inputCls } from "./ui";
import { cx } from "../lib/cx";

export function SplitEditor({
  value,
  onChange,
  issues,
  amountLabel,
  amountHint,
}: {
  value: EditorState;
  onChange: (v: EditorState) => void;
  issues: ValidationIssue[];
  amountLabel: string;
  amountHint?: string;
}) {
  const [book, setBook] = useState<AddressBook>(() => loadBook());
  const [saved, setSaved] = useState<string>();
  const set = (patch: Partial<EditorState>) => onChange({ ...value, ...patch });
  const setRow = (i: number, patch: Partial<RecipientInput>) =>
    set({ rows: value.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) });

  const total = parseAmount(value.amount);
  const bps = value.rows.map((r) => percentToBps(r.percent) ?? 0);
  const sum = bps.reduce((s, b) => s + b, 0);
  const preview = total !== undefined && total > 0n && sum === 10_000 ? splitAmounts(total, bps) : undefined;

  const issue = (row: number | undefined, field: ValidationIssue["field"]) =>
    issues.find((x) => x.row === row && x.field === field)?.message;

  const even = () => {
    const b = evenBps(value.rows.length);
    set({ rows: value.rows.map((r, i) => ({ ...r, percent: bpsToPercent(b[i]) })) });
  };

  const fillLabel = (i: number, address: string) => {
    const c = book.contacts.find((x) => x.address.toLowerCase() === address.trim().toLowerCase());
    if (c && !value.rows[i].label) setRow(i, { address, label: c.label });
    else setRow(i, { address });
  };

  const saveTeam = () => {
    const name = value.name.trim() || "Team";
    const b = loadBook();
    const members = value.rows.filter((r) => r.address.trim()).map((r) => ({ address: r.address.trim(), label: r.label, percent: r.percent }));
    const next: AddressBook = { ...b, teams: [...b.teams.filter((t) => t.name !== name), { name, members }] };
    for (const m of members)
      if (m.label && !next.contacts.some((c) => c.address.toLowerCase() === m.address.toLowerCase()))
        next.contacts = [...next.contacts, { address: m.address, label: m.label }];
    try {
      saveBook(next);
      setBook(next);
      setSaved(`Saved “${name}” on this device.`);
    } catch {
      setSaved("Couldn't save (browser storage is blocked).");
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" hint="Shown on the receipt and stored on chain (max 64 bytes)." error={issue(undefined, "name")}>
          <input className={inputCls} value={value.name} placeholder="November payroll" onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label={amountLabel} hint={amountHint} error={issue(undefined, "amount")}>
          <div className="relative">
            <input
              className={cx(inputCls, "pr-16")}
              inputMode="decimal"
              value={value.amount}
              placeholder="1000"
              onChange={(e) => set({ amount: e.target.value })}
            />
            <span className="absolute top-2 right-3 text-sm text-muted">tUSD8</span>
          </div>
        </Field>
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold">
            Recipients <span className="font-normal text-muted">({value.rows.length}/50)</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {book.teams.length > 0 && (
              <select
                className={cx(inputCls, "w-auto py-1.5")}
                value=""
                aria-label="Load a saved team"
                onChange={(e) => {
                  const t = book.teams.find((x) => x.name === e.target.value);
                  if (t) set({ rows: t.members.map((m) => ({ address: m.address, label: m.label ?? "", percent: m.percent })), name: value.name || t.name });
                }}
              >
                <option value="">Load team…</option>
                {book.teams.map((t) => (
                  <option key={t.name} value={t.name}>
                    {t.name} ({t.members.length})
                  </option>
                ))}
              </select>
            )}
            <Button variant="secondary" className="px-3 py-1.5" onClick={even} disabled={value.rows.length === 0}>
              Even split
            </Button>
          </div>
        </div>

        <datalist id="diviso-contacts">
          {book.contacts.map((c) => (
            <option key={c.address} value={c.address}>
              {c.label}
            </option>
          ))}
        </datalist>

        <div className="mt-3 space-y-3">
          {value.rows.map((r, i) => {
            const aErr = issue(i, "address");
            const pErr = issue(i, "percent") ?? issue(i, "amount");
            return (
              <div key={i} className="rounded-2xl border border-line bg-white p-3">
                <div className="grid gap-2 sm:grid-cols-[1fr_9rem_7rem_auto] sm:items-start">
                  <div>
                    <input
                      className={cx(inputCls, "mono", aErr && "border-red-300")}
                      placeholder="0x… recipient address"
                      value={r.address}
                      list="diviso-contacts"
                      aria-label={`Recipient ${i + 1} address`}
                      onChange={(e) => fillLabel(i, e.target.value)}
                    />
                    {aErr && <p className="mt-1 text-xs text-red-700">{aErr}</p>}
                  </div>
                  <input
                    className={inputCls}
                    placeholder="Label (optional)"
                    value={r.label ?? ""}
                    aria-label={`Recipient ${i + 1} label`}
                    onChange={(e) => setRow(i, { label: e.target.value })}
                  />
                  <div>
                    <div className="relative">
                      <input
                        className={cx(inputCls, "pr-7", pErr && "border-red-300")}
                        inputMode="decimal"
                        placeholder="0"
                        value={r.percent}
                        aria-label={`Recipient ${i + 1} share in percent`}
                        onChange={(e) => setRow(i, { percent: e.target.value })}
                      />
                      <span className="absolute top-2 right-3 text-sm text-muted">%</span>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    className="px-3 py-2"
                    aria-label={`Remove recipient ${i + 1}`}
                    onClick={() => set({ rows: value.rows.filter((_, j) => j !== i) })}
                  >
                    ✕
                  </Button>
                </div>
                <div className="mt-1 flex justify-between text-xs">
                  <span className="text-red-700">{pErr}</span>
                  <span className="text-muted tabular-nums">{preview ? `${formatToken(preview[i])} tUSD8` : ""}</span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <Button variant="secondary" className="px-3 py-1.5" disabled={value.rows.length >= 50} onClick={() => set({ rows: [...value.rows, emptyRow()] })}>
              + Add recipient
            </Button>
            <Button variant="ghost" className="px-3 py-1.5" disabled={!value.rows.some((r) => r.address)} onClick={saveTeam}>
              Save as team
            </Button>
          </div>
          <p className={cx("text-sm tabular-nums", sum === 10_000 ? "text-emerald-800" : "text-muted")}>
            Total shares: {bpsToPercent(sum)}%
          </p>
        </div>
        {saved && <p className="mt-1 text-xs text-muted">{saved}</p>}
        {issue(undefined, "recipients") && <p className="mt-2 text-sm text-red-700">{issue(undefined, "recipients")}</p>}
        <p className="mt-2 text-xs text-muted">
          Exact amounts: each share is rounded down to the cent-of-a-cent (6 decimals); any leftover goes to the last recipient, so the
          shares always add up to the total.
        </p>
      </div>
    </div>
  );
}
