import { useState } from "react";
import { Link } from "react-router-dom";
import { evenBps, parseAmount, splitAmounts } from "../lib/allocation";
import { formatToken } from "../lib/format";
import { Logo } from "../components/Logo";
import { Card, inputCls } from "../components/ui";
import { cx } from "../lib/cx";

const STEPS = [
  { n: "1", title: "Add everyone", text: "Up to 50 addresses with a % each. Diviso shows the exact tUSD8 each person gets before you sign." },
  { n: "2", title: "Sign once", text: "One signature (permit) and one transaction pays everyone, or deposit once for a schedule." },
  { n: "3", title: "Share the receipt", text: "Every payout has a public receipt and an explorer link. Anyone can verify it." },
];

const TRUST = [
  ["Atomic", "Everyone gets paid, or nobody does. No half-finished payroll."],
  ["Exact amounts", "Shares are rounded down to 6 decimals and any remainder goes to the last person, so the total is always exact."],
  ["No custody for instant splits", "Money goes from your wallet straight to each recipient. Diviso has no admin, no fees, no upgrade key."],
  ["Least privilege", "You approve or sign for the exact amount, never unlimited. Schedules can be cancelled for an instant refund."],
  ["Keeper can't steal", "The Diviso Keeper can only release a payment that's already due, to the recipients you chose. It holds nothing."],
  ["Verifiable agent", "The keeper has an ERC-8004 identity on Aevum. Payers rate it on chain after each payment."],
];

function Calculator() {
  const [total, setTotal] = useState("1000");
  const [people, setPeople] = useState(3);
  const t = parseAmount(total);
  const amounts = t !== undefined && t > 0n ? splitAmounts(t, evenBps(people)) : undefined;
  return (
    <Card>
      <p className="text-sm font-semibold text-muted">Try it: even split</p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="text-sm">
          Total (tUSD8)
          <input className={cx(inputCls, "mt-1")} inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} />
        </label>
        <label className="text-sm">
          People
          <input className={cx(inputCls, "mt-1")} type="number" min={1} max={50} value={people} onChange={(e) => setPeople(Math.min(50, Math.max(1, Number(e.target.value) || 1)))} />
        </label>
      </div>
      <ul className="mt-4 max-h-48 space-y-1 overflow-y-auto text-sm">
        {amounts ? (
          amounts.map((a, i) => (
            <li key={i} className="flex justify-between tabular-nums">
              <span className="text-muted">Person {i + 1}</span>
              <span className="font-semibold">{formatToken(a)} tUSD8</span>
            </li>
          ))
        ) : (
          <li className="text-muted">Enter an amount like 1000 or 99.99.</li>
        )}
      </ul>
      {amounts && <p className="mt-3 text-xs text-muted">Adds up to exactly {formatToken(t!)} tUSD8. Same math as the contract (tested on 300 shared vectors).</p>}
    </Card>
  );
}

export function Landing() {
  return (
    <div className="space-y-16">
      <section className="grid items-center gap-10 pt-4 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-wine-100 px-3 py-1 text-xs font-semibold text-wine-800">
            <Logo size={16} /> Live on QDay Aevum testnet
          </p>
          <h1 className="mt-4 text-4xl font-bold tracking-tight text-ink sm:text-6xl">
            Pay everyone.
            <br />
            <span className="text-wine-700">In one move.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted">
            Diviso splits a tUSD8 payment between up to 50 people in one transparent transaction: payroll, contributor rewards, shared bills.
            Pay now, or schedule it and let the Diviso Keeper release each payment on time.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/create" className="rounded-full bg-wine-700 px-6 py-3 font-semibold text-cream hover:bg-wine-800">
              Split a payment
            </Link>
            <Link to="/create?mode=schedule" className="rounded-full border border-wine-200 bg-white px-6 py-3 font-semibold text-wine-700 hover:bg-wine-50">
              Schedule payroll
            </Link>
            <Link to="/how" className="px-3 py-3 font-semibold text-muted hover:text-wine-700">
              How it works →
            </Link>
          </div>
        </div>
        <Calculator />
      </section>

      <section>
        <h2 className="text-2xl font-bold tracking-tight">How it works</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {STEPS.map((s) => (
            <Card key={s.n}>
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-wine-700 text-sm font-bold text-cream">{s.n}</span>
              <h3 className="mt-3 font-bold">{s.title}</h3>
              <p className="mt-1 text-sm text-muted">{s.text}</p>
            </Card>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-bold tracking-tight">Built to be trusted with payroll</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {TRUST.map(([t, d]) => (
            <div key={t} className="rounded-2xl border border-line bg-white/70 p-5">
              <h3 className="font-bold text-wine-800">{t}</h3>
              <p className="mt-1 text-sm text-muted">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="card flex flex-col items-start gap-6 p-8 md:flex-row md:items-center">
        <img src="/diviso-keeper.svg" alt="" className="h-16 w-16" />
        <div className="flex-1">
          <h2 className="text-xl font-bold">Meet the Diviso Keeper</h2>
          <p className="mt-1 text-muted">
            An onchain agent with an ERC-8004 identity. Every few minutes it checks which scheduled payments are due and releases them. It has no special
            permissions: anyone could press the same button. Its track record and ratings live on Aevum.
          </p>
        </div>
        <Link to="/agent" className="rounded-full border border-wine-200 bg-white px-5 py-2.5 text-sm font-semibold text-wine-700 hover:bg-wine-50">
          See its record
        </Link>
      </section>
    </div>
  );
}
