import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { evenBps, parseAmount, splitAmounts } from "../lib/allocation";
import { formatToken } from "../lib/format";
import { Logo } from "../components/Logo";
import { Card, PillLink, Sparkle, inputCls } from "../components/ui";
import { cx } from "../lib/cx";

/* Every number on this page is a real limit or property of the contracts, not a usage statistic. */
const FACTS = ["Atomic: all or nothing", "Up to 50 recipients", "Up to 24 scheduled payments", "Exact-amount permits", "No admin keys", "ERC-8004 keeper agent"];

const STEPS = [
  { n: "01", title: "Add everyone", text: "Up to 50 addresses with a % each. Diviso shows the exact tUSD8 each person gets before you sign." },
  { n: "02", title: "Sign once", text: "One signature (permit) and one transaction pays everyone, or deposit once for a schedule." },
  { n: "03", title: "Share the receipt", text: "Every payout has a public receipt and an explorer link. Anyone can verify it." },
];

const TRUST = [
  ["Atomic", "Everyone gets paid, or nobody does. No half-finished payroll."],
  ["Exact amounts", "Shares are rounded down to 6 decimals and any remainder goes to the last person, so the total is always exact."],
  ["No custody for instant splits", "Money goes from your wallet straight to each recipient. Diviso has no admin, no fees, no upgrade key."],
  ["Least privilege", "You approve or sign for the exact amount, never unlimited. Schedules can be cancelled for an instant refund."],
  ["Keeper can't steal", "The Diviso Keeper can only release a payment that's already due, to the recipients you chose. It holds nothing."],
  ["Verifiable agent", "The keeper has an ERC-8004 identity on Aevum. Payers rate it on chain after each payment."],
];

/* Illustration only (aria-hidden): an example split, not real account data. */
const DEMO = [
  { i: "DS", name: "Design", pct: "40%", amt: "400.00", c: "bg-wine-100 text-wine-800" },
  { i: "EN", name: "Engineering", pct: "35%", amt: "350.00", c: "bg-amber-100 text-amber-900" },
  { i: "OP", name: "Operations", pct: "25%", amt: "250.00", c: "bg-emerald-100 text-emerald-900" },
];

function Phone() {
  return (
    <div className="w-[250px] rotate-[-7deg] rounded-[2.75rem] bg-ink p-2.5 shadow-[0_40px_80px_-30px_rgb(40_8_20/0.6)] sm:w-[270px]">
      <div className="overflow-hidden rounded-[2.25rem] bg-white">
        <div className="flex items-center justify-between px-6 pt-3 text-[10px] font-semibold text-ink">
          <span>9:41</span>
          <span className="h-4 w-16 rounded-full bg-ink" />
          <span className="flex gap-0.5">
            <span className="h-1.5 w-1.5 rounded-full bg-ink" />
            <span className="h-1.5 w-1.5 rounded-full bg-ink" />
            <span className="h-1.5 w-3 rounded-full bg-ink" />
          </span>
        </div>
        <div className="space-y-3 px-4 pt-4 pb-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Logo size={22} />
              <span className="font-display text-sm font-extrabold text-ink">Team payroll</span>
            </div>
            <span className="rounded-full bg-mist px-2 py-0.5 text-[9px] font-semibold text-muted">Review</span>
          </div>
          <div className="band rounded-3xl p-4 text-white">
            <p className="text-[10px] text-wine-100">Total to split</p>
            <p className="font-display text-3xl font-extrabold tracking-tight">1,000.00</p>
            <div className="mt-2 flex items-center justify-between text-[10px] text-wine-100">
              <span>tUSD8</span>
              <span className="rounded-full bg-white/15 px-2 py-0.5">3 people · 1 tx</span>
            </div>
          </div>
          <p className="px-1 text-[10px] font-bold tracking-widest text-muted uppercase">Recipients</p>
          <ul className="space-y-2">
            {DEMO.map((d) => (
              <li key={d.i} className="flex items-center gap-2.5 rounded-2xl bg-mist px-2.5 py-2">
                <span className={cx("flex h-7 w-7 items-center justify-center rounded-full text-[9px] font-bold", d.c)}>{d.i}</span>
                <span className="flex-1">
                  <span className="block text-[11px] font-semibold text-ink">{d.name}</span>
                  <span className="block text-[9px] text-muted">{d.pct}</span>
                </span>
                <span className="text-[11px] font-bold tabular-nums text-ink">{d.amt}</span>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between rounded-full bg-wine-700 py-1 pr-1 pl-4 text-[11px] font-semibold text-white">
            Pay 1,000 tUSD8
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-wine-700">→</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function ReceiptCard() {
  return (
    <div className="relative h-[170px] w-[270px] rotate-[9deg] overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-wine-500 via-wine-700 to-wine-900 p-5 text-white shadow-[0_30px_60px_-25px_rgb(40_8_20/0.7)] sm:w-[300px]">
      <div className="flex items-center justify-between">
        <Logo size={30} light />
        <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold">Paid ✓</span>
      </div>
      <p className="mt-3 text-[11px] text-wine-200">Receipt · 3 recipients · 1 transaction</p>
      <p className="font-display text-xl font-extrabold tabular-nums">1,000.00 tUSD8</p>
      <p className="pointer-events-none absolute -bottom-7 left-3 font-display text-[4.6rem] leading-none font-extrabold tracking-[-0.06em] text-white/15 select-none">
        DIVISO
      </p>
    </div>
  );
}

function Hero() {
  return (
    <>
      <section className="mx-auto grid max-w-7xl gap-10 px-5 pt-10 sm:px-8 lg:grid-cols-[1.45fr_1fr] lg:items-end lg:pt-16">
        <h1 className="font-display text-[2.9rem] leading-[0.98] font-extrabold tracking-[-0.045em] text-ink sm:text-7xl lg:text-[5.6rem]">
          Split Payments
          <br />
          For Every Team
          <br />
          <span className="inline-flex items-center gap-4">
            <span aria-hidden className="inline-block h-[0.09em] w-[0.9em] rounded-full bg-ink" />
            <span>
              In <span className="text-wine-700">One Move.</span>
            </span>
          </span>
        </h1>
        <div className="max-w-md pb-2">
          <Sparkle />
          <p className="mt-4 text-lg leading-relaxed text-muted">
            Diviso splits a tUSD8 payment between up to 50 people in one transaction on QDay Aevum: payroll, contributor rewards, shared bills. Pay now, or
            schedule it and let the Diviso Keeper release each payment on time.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-4">
            <PillLink to="/create">Split a payment</PillLink>
            <Link to="/create?mode=schedule" className="font-semibold text-wine-700 underline decoration-wine-200 underline-offset-4 hover:decoration-wine-700">
              Schedule payroll
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto mt-10 max-w-7xl px-3 sm:px-8 lg:mt-6">
        <div className="relative">
          <div aria-hidden className="relative z-10 flex justify-center">
            <div className="relative lg:-translate-x-20">
              <Phone />
              <div className="absolute top-[310px] left-[140px] hidden sm:block lg:left-[150px]">
                <ReceiptCard />
              </div>
            </div>
          </div>
          <div className="band relative -mt-[250px] overflow-hidden rounded-[2.5rem] px-6 pt-[280px] pb-10 text-white sm:px-10 lg:-mt-[330px] lg:px-14 lg:pt-16 lg:pb-14">
            <div aria-hidden className="absolute -top-24 -left-24 h-72 w-72 rounded-full border border-white/10" />
            <div aria-hidden className="absolute -right-16 -bottom-32 h-96 w-96 rounded-full border border-white/10" />
            <div className="relative grid items-end gap-10 lg:min-h-[300px] lg:grid-cols-[1fr_440px_1fr]">
              <div>
                <div aria-hidden className="flex -space-x-3">
                  {["A", "B", "C", "D", "+"].map((x, i) => (
                    <span
                      key={x}
                      className={cx(
                        "flex h-11 w-11 items-center justify-center rounded-full border-2 border-wine-700 text-sm font-bold",
                        ["bg-wine-100 text-wine-800", "bg-amber-100 text-amber-900", "bg-emerald-100 text-emerald-900", "bg-sky-100 text-sky-900", "bg-white text-wine-700"][i],
                      )}
                    >
                      {x}
                    </span>
                  ))}
                </div>
                <p className="mt-4 font-display text-3xl font-extrabold tracking-tight">Up to 50 people</p>
                <p className="text-wine-100">paid in a single, atomic transaction.</p>
              </div>
              <div className="hidden lg:block" />
              <div className="lg:text-right">
                <p className="font-display text-3xl leading-tight font-extrabold tracking-tight sm:text-4xl lg:text-[2rem]">
                  Your next payroll
                  <br />
                  starts here.
                </p>
                <p className="mt-2 text-wine-100">Live on QDay Aevum testnet</p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

function Calculator() {
  const [total, setTotal] = useState("1000");
  const [people, setPeople] = useState(3);
  const t = parseAmount(total);
  const amounts = t !== undefined && t > 0n ? splitAmounts(t, evenBps(people)) : undefined;
  return (
    <Card>
      <p className="text-sm font-semibold text-muted">Try it: even split</p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <label className="text-sm font-semibold">
          Total (tUSD8)
          <input className={cx(inputCls, "mt-1.5")} inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} />
        </label>
        <label className="text-sm font-semibold">
          People
          <input className={cx(inputCls, "mt-1.5")} type="number" min={1} max={50} value={people} onChange={(e) => setPeople(Math.min(50, Math.max(1, Number(e.target.value) || 1)))} />
        </label>
      </div>
      <ul className="mt-5 max-h-56 space-y-1.5 overflow-y-auto text-sm">
        {amounts ? (
          amounts.map((a, i) => (
            <li key={i} className="flex items-center justify-between rounded-2xl bg-mist px-4 py-2.5 tabular-nums">
              <span className="text-muted">Person {i + 1}</span>
              <span className="font-semibold">{formatToken(a)} tUSD8</span>
            </li>
          ))
        ) : (
          <li className="text-muted">Enter an amount like 1000 or 99.99.</li>
        )}
      </ul>
      {amounts && <p className="mt-4 text-xs text-muted">Adds up to exactly {formatToken(t!)} tUSD8. Same math as the contract (tested on 300 shared vectors).</p>}
    </Card>
  );
}

function SectionHead({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <div className="max-w-2xl">
      <p className="flex items-center gap-2 text-xs font-bold tracking-[0.18em] text-wine-600 uppercase">
        <Sparkle className="h-4 w-4" /> {eyebrow}
      </p>
      <h2 className="mt-3 font-display text-4xl font-extrabold tracking-[-0.035em] text-ink sm:text-5xl">{title}</h2>
      {children && <p className="mt-4 text-lg text-muted">{children}</p>}
    </div>
  );
}

export function Landing() {
  return (
    <div className="pb-8">
      <Hero />

      <section className="mx-auto mt-10 max-w-7xl px-5 sm:px-8">
        <ul className="flex flex-wrap justify-center gap-2.5">
          {FACTS.map((f) => (
            <li key={f} className="rounded-full border border-line bg-white px-4 py-2 text-sm font-semibold text-ink/80">
              {f}
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto mt-28 max-w-7xl px-5 sm:px-8">
        <SectionHead eyebrow="Two ways to pay" title="Pay now, or put it on a schedule." />
        <div className="mt-10 grid gap-5 lg:grid-cols-2">
          <div className="flex flex-col rounded-[2rem] bg-mist p-8 sm:p-10">
            <h3 className="font-display text-3xl font-extrabold tracking-tight">Pay now</h3>
            <p className="mt-3 text-muted">Add the people and their share, sign one permit for exactly the total and send one transaction. Everyone is paid in the same block.</p>
            <ul className="mt-6 space-y-2 text-sm font-medium">
              <li>✓ No custody: tokens go straight from you to each recipient</li>
              <li>✓ If any transfer fails, nobody is paid</li>
              <li>✓ A public receipt you can share</li>
            </ul>
            <div className="mt-auto pt-8">
              <PillLink to="/create" className="bg-white hover:bg-wine-50">
                Split a payment
              </PillLink>
            </div>
          </div>
          <div className="band relative flex flex-col overflow-hidden rounded-[2rem] p-8 text-white sm:p-10">
            <div aria-hidden className="absolute -right-20 -bottom-24 h-72 w-72 rounded-full border border-white/10" />
            <h3 className="font-display text-3xl font-extrabold tracking-tight">Schedule</h3>
            <p className="mt-3 text-wine-100">Deposit once for up to 24 payments: one-off, weekly, every 2 weeks or monthly, in your own time zone. The Diviso Keeper releases each one when it's due.</p>
            <ul className="mt-6 space-y-2 text-sm font-medium">
              <li>✓ Cancel any time for an instant refund of what's unpaid</li>
              <li>✓ Anyone can release a due payment, not only the keeper</li>
              <li>✓ Rate the keeper on chain after each payment</li>
            </ul>
            <div className="relative mt-auto pt-8">
              <PillLink to="/create?mode=schedule" onDark>
                Schedule payroll
              </PillLink>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto mt-28 max-w-7xl px-5 sm:px-8">
        <SectionHead eyebrow="How it works" title="Three steps. One transaction." />
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {STEPS.map((s) => (
            <div key={s.n} className="card p-8">
              <span className="font-display text-5xl font-extrabold tracking-tight text-wine-200">{s.n}</span>
              <h3 className="mt-4 text-xl font-bold">{s.title}</h3>
              <p className="mt-2 text-muted">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-28 grid max-w-7xl items-center gap-12 px-5 sm:px-8 lg:grid-cols-2">
        <SectionHead eyebrow="Exact to the last unit" title="See every amount before you sign.">
          tUSD8 has 6 decimals. Diviso rounds each share down and gives the remainder to the last person, so the total always adds up exactly. The app runs the same
          math as the contract.
        </SectionHead>
        <Calculator />
      </section>

      <section className="mx-auto mt-28 max-w-7xl px-5 sm:px-8">
        <SectionHead eyebrow="Safety" title="Built to be trusted with payroll." />
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {TRUST.map(([t, d]) => (
            <div key={t} className="rounded-[1.75rem] bg-mist p-7">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white">
                <Sparkle className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-lg font-bold text-ink">{t}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-28 max-w-7xl px-5 sm:px-8">
        <div className="band relative overflow-hidden rounded-[2.5rem] p-8 text-white sm:p-12 lg:p-16">
          <div aria-hidden className="absolute -top-28 -right-28 h-96 w-96 rounded-full border border-white/10" />
          <div className="relative flex flex-col gap-8 md:flex-row md:items-center">
            <img src="/diviso-keeper.svg" alt="" className="h-20 w-20 rounded-3xl bg-white/10 p-2" />
            <div className="flex-1">
              <h2 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Meet the Diviso Keeper</h2>
              <p className="mt-3 max-w-2xl text-wine-100">
                An onchain agent with an ERC-8004 identity. Every few minutes it checks which scheduled payments are due and releases them. It has no special
                permissions: anyone could press the same button. Its track record and ratings live on Aevum.
              </p>
            </div>
            <PillLink to="/agent" onDark>
              See its record
            </PillLink>
          </div>
        </div>
      </section>
    </div>
  );
}
