import { Link } from "react-router-dom";
import { useAccount } from "wagmi";
import { formatEther, parseEther } from "viem";
import { useDiviso } from "../hooks/useDiviso";
import { useBalances } from "../hooks/useToken";
import { useMyDistributions, useMySchedules } from "../hooks/usePayer";
import { scheduleStatus } from "../lib/views";
import { AEVUM } from "../lib/chain";
import { AEVUM_TESTNET_ID } from "../lib/config";
import { formatDateTime, formatToken } from "../lib/format";
import { ScheduleRow } from "../components/ScheduleRow";
import { Amount, AsyncView, Badge, Card, Empty, Notice, PageTitle, PillLink } from "../components/ui";

const LOW_TOKEN = 1_000_000n; // 1 tUSD8
const LOW_GAS = parseEther("0.01");

export function Dashboard() {
  const { chain } = useDiviso();
  const { address } = useAccount();
  const balances = useBalances();
  const dists = useMyDistributions(5n);
  const schedules = useMySchedules();

  return (
    <div>
      <PageTitle
        title="Dashboard"
        subtitle={
          <span className="flex items-center gap-2">
            <Badge tone={chain.id === AEVUM_TESTNET_ID ? "wine" : "amber"}>
              {chain.name} · {chain.id}
            </Badge>
          </span>
        }
        right={
          <div className="flex gap-2">
            <Link to="/create?mode=schedule" className="rounded-full bg-wine-50 px-6 py-3 text-sm font-semibold text-wine-800 hover:bg-wine-100">
              Schedule
            </Link>
            <PillLink to="/create">Pay now</PillLink>
          </div>
        }
      />
      {!address ? (
        <Notice title="Connect your wallet">Use the Connect button (top right) to see your balances, payouts and schedules.</Notice>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="band relative overflow-hidden rounded-[1.75rem] p-6 text-white sm:p-8">
            <div aria-hidden className="absolute -right-16 -bottom-20 h-56 w-56 rounded-full border border-white/10" />
            <h2 className="text-sm font-semibold text-wine-100">Your balances</h2>
            <AsyncView q={balances} what="balances">
              {(b) => (
                <div className="relative mt-2 space-y-1">
                  <p className="font-display text-3xl font-extrabold tracking-tight tabular-nums break-all xl:text-4xl">
                    {formatToken(b.token)} <span className="text-lg font-semibold text-wine-200">tUSD8</span>
                  </p>
                  <p className="text-sm text-wine-100">
                    {formatEther(b.gas).replace(/(\.\d{4})\d+/, "$1")} {chain.nativeCurrency.symbol} for gas
                  </p>
                  {(b.token < LOW_TOKEN || b.gas < LOW_GAS) && (
                    <div className="pt-3">
                      <Notice tone="warn" title="Running low">
                        Free test tokens: <a className="underline" href={AEVUM.faucet} target="_blank" rel="noreferrer">faucet.qday.info</a>, or type{" "}
                        <code>/faucet</code> in the <a className="underline" href={AEVUM.discord} target="_blank" rel="noreferrer">QDay Discord</a> (1 tQDAY + 5 tUSD8).
                      </Notice>
                    </div>
                  )}
                </div>
              )}
            </AsyncView>
          </div>

          <Card className="lg:col-span-2">
            <div className="flex items-center justify-between">
              <h2 className="font-bold">Recent payouts</h2>
              <Link to="/activity" className="text-sm text-wine-700 underline">
                All activity
              </Link>
            </div>
            <div className="mt-3">
              <AsyncView
                q={dists}
                what="your payouts"
                isEmpty={(d) => d.length === 0}
                empty={<Empty title="No payouts yet" action={{ to: "/create", label: "Make your first split" }} />}
              >
                {(rows) => (
                  <ul className="divide-y divide-line">
                    {rows.map((r) => (
                      <li key={r.id.toString()}>
                        <Link to={`/d/${r.id}`} className="flex flex-wrap items-center justify-between gap-2 py-3 hover:text-wine-700">
                          <span>
                            <span className="font-semibold">{r.name ?? `Payout #${r.id}`}</span>
                            <span className="block text-xs text-muted">
                              #{r.id.toString()} · {r.recipientCount} recipients · {formatDateTime(r.timestamp, false)}
                            </span>
                          </span>
                          <Amount value={r.totalAmount} className="font-semibold" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </AsyncView>
            </div>
          </Card>

          <Card className="lg:col-span-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold">Upcoming scheduled payments</h2>
              <Link to="/schedules" className="text-sm text-wine-700 underline">
                All schedules
              </Link>
            </div>
            <div className="mt-3">
              <AsyncView
                q={schedules}
                what="your schedules"
                isEmpty={(d) => d.filter((s) => ["due", "upcoming"].includes(scheduleStatus(s))).length === 0}
                empty={<Empty title="Nothing scheduled" action={{ to: "/create?mode=schedule", label: "Schedule a payment" }} />}
              >
                {(list) => (
                  <div className="space-y-2">
                    {list
                      .filter((s) => ["due", "upcoming"].includes(scheduleStatus(s)))
                      .sort((a, b) => Number(a.nextDueTime - b.nextDueTime))
                      .map((s) => (
                        <ScheduleRow key={s.id.toString()} s={s} />
                      ))}
                  </div>
                )}
              </AsyncView>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
