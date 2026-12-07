import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAccount } from "wagmi";
import { getAbiItem, zeroHash, type AbiEvent, type Address, type Hash } from "viem";
import { DivisoScheduler, ReputationRegistryUpgradeable } from "../generated/contracts";
import { useContracts, useDiviso, useErc8004 } from "../hooks/useDiviso";
import { useRead } from "../hooks/useReads";
import { getLogsNewestFirst } from "../lib/logs";
import { useTx } from "../hooks/useTx";
import { useKeeper } from "../hooks/useKeeper";
import { creationTx, executionTxs, getSchedule, scheduleStatus, type ScheduleView } from "../lib/views";
import { formatDateTime, relativeTime, sameAddr } from "../lib/format";
import { getJSON, labelFor, loadBook, setJSON } from "../lib/storage";
import { KeeperBadge } from "../components/KeeperBadge";
import { TxStatus } from "../components/TxStatus";
import { AddressLink, Amount, AsyncView, Badge, Button, Card, KV, Notice, PageTitle, TxLink } from "../components/ui";

const STATUS_TONE = { due: "amber", upcoming: "wine", completed: "green", cancelled: "neutral" } as const;
const STATUS_LABEL = { due: "Payment due", upcoming: "Active", completed: "Completed", cancelled: "Cancelled" } as const;
/** A keeper execution within this many seconds of the due time counts as on time (GitHub cron runs every 5 min, often later). */
const ON_TIME_SECONDS = 15 * 60;
const newFeedbackEvent = getAbiItem({ abi: ReputationRegistryUpgradeable.abi, name: "NewFeedback" }) as AbiEvent;

/**
 * The payer's existing rating of the keeper for THIS schedule, read from chain: NewFeedback logs from this payer
 * for the keeper's agent id, since the schedule's first keeper release, whose endpoint is this schedule's page.
 */
function useExistingRating(s: ScheduleView, keeperWallet: Address, agentId: bigint | undefined, reputation: Address | undefined) {
  const firstKeeperBlock = s.executions.find((e) => sameAddr(e.executor, keeperWallet))?.blockNumber;
  return useRead(
    ["rating", reputation, agentId?.toString(), s.payer, s.id.toString(), firstKeeperBlock?.toString()],
    async (client) => {
      const logs = await getLogsNewestFirst(client, {
        address: reputation!,
        event: newFeedbackEvent,
        args: { agentId, clientAddress: s.payer },
        fromBlock: firstKeeperBlock!,
      });
      for (const l of logs) {
        const a = (l as unknown as { args: { value: bigint; valueDecimals: number; tag2: string; endpoint: string } }).args;
        if (a.tag2 === "diviso" && a.endpoint.endsWith(`/s/${s.id}`)) {
          return { hash: l.transactionHash as Hash, stars: Number(a.value) / 10 ** a.valueDecimals };
        }
      }
      return null;
    },
    { enabled: !!reputation && agentId !== undefined && firstKeeperBlock !== undefined },
  );
}

function RateKeeper({ s, keeperWallet }: { s: ScheduleView; keeperWallet: Address }) {
  const { chain } = useDiviso();
  const erc = useErc8004();
  const keeper = useKeeper();
  const { address } = useAccount();
  const tx = useTx();
  const key = `diviso:rated:${chain.id}:${s.id}`;
  const [rated, setRated] = useState<string | undefined>(() => getJSON<string | undefined>(key, undefined));
  const [stars, setStars] = useState(5);
  const existing = useExistingRating(s, keeperWallet, erc?.keeperAgentId, erc?.reputation);
  if (!erc || erc.keeperAgentId === undefined) return null;
  const keeperRuns = s.executions.map((e, i) => ({ e, due: s.dueTimes[i] })).filter(({ e }) => sameAddr(e.executor, keeperWallet));
  if (keeperRuns.length === 0 || !sameAddr(address, s.payer)) return null;
  const onTime = keeperRuns.every(({ e, due }) => BigInt(e.timestamp) - due <= BigInt(ON_TIME_SECONDS));
  const tag1 = onTime ? "on-time" : "late";
  const isOwner = sameAddr(address, keeper.data?.owner);
  // Once a rating transaction is on its way (or confirmed), never offer the form again: no double ratings.
  const inFlight = !!tx.state.hash && ["pending", "slow", "success"].includes(tx.state.phase);
  const onChain = existing.data ?? undefined;

  const submit = async () => {
    const r = await tx.send({
      address: erc.reputation,
      abi: ReputationRegistryUpgradeable.abi,
      functionName: "giveFeedback",
      args: [erc.keeperAgentId!, BigInt(stars), 0, tag1, "diviso", `${window.location.origin}/s/${s.id}`, "", zeroHash],
    });
    if (r?.status === "success") {
      setJSON(key, r.transactionHash);
      setRated(r.transactionHash);
      void keeper.refetch();
      void existing.refetch();
    }
  };

  return (
    <Card className="mt-6">
      <h2 className="font-bold">Rate the Diviso Keeper</h2>
      <p className="mt-1 text-sm text-muted">
        The keeper released {keeperRuns.length} of your payments ({onTime ? "all within 15 minutes of the due time" : "at least one more than 15 minutes late"}). Your rating
        is written to its ERC-8004 reputation on chain, tagged “{tag1}”.
      </p>
      {onChain ? (
        <p className="mt-3 text-sm text-emerald-800">
          ✓ You rated this {onChain.stars}/5: <TxLink hash={onChain.hash} />
        </p>
      ) : rated ? (
        <p className="mt-3 text-sm text-emerald-800">
          ✓ Thanks, rating recorded: <TxLink hash={rated} />
        </p>
      ) : inFlight ? null : existing.isLoading ? (
        <p className="mt-3 text-sm text-muted">Checking for an earlier rating…</p>
      ) : isOwner ? (
        <div className="mt-3">
          <Notice tone="warn">This wallet owns the keeper agent. ERC-8004 doesn't allow rating your own agent; rate from the payer wallet.</Notice>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <div role="radiogroup" aria-label="Rating" className="flex gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                role="radio"
                aria-checked={stars === n}
                aria-label={`${n} star${n > 1 ? "s" : ""}`}
                className={`text-2xl ${n <= stars ? "text-wine-700" : "text-stone-300"}`}
                onClick={() => setStars(n)}
              >
                ★
              </button>
            ))}
          </div>
          <Button onClick={() => void submit()} busy={["simulating", "signing", "pending"].includes(tx.state.phase)}>
            Submit {stars}/5
          </Button>
        </div>
      )}
      <div className="mt-2">
        <TxStatus state={tx.state} label="Rating" onRecheck={() => void tx.recheck()} />
      </div>
    </Card>
  );
}

export function ScheduleDetail() {
  const { id } = useParams();
  const { scheduler } = useContracts();
  const { address } = useAccount();
  const keeper = useKeeper();
  const valid = !!id && /^\d+$/.test(id) && id !== "0";
  const q = useRead(
    ["schedule", scheduler, id],
    async (c) => {
      const s = await getSchedule(c, scheduler, BigInt(id!));
      const [txs, created] = await Promise.all([executionTxs(c, scheduler, s), creationTx(c, scheduler, s)]);
      return { s, txs, created };
    },
    { enabled: valid, refetchInterval: 10_000 },
  );
  const exec = useTx();
  const cancel = useTx();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const book = loadBook();
  if (!valid) return <Notice tone="error" title="Not a schedule number">Schedule links look like /s/3.</Notice>;
  const keeperWallet = keeper.data?.wallet;
  const nowS = BigInt(Math.floor(Date.now() / 1000));

  return (
    <div className="mx-auto max-w-3xl">
      <AsyncView q={q} what={`schedule #${id}`}>
        {({ s, txs, created }) => {
          const status = scheduleStatus(s);
          const paid = Number(s.paidCount);
          const isPayer = sameAddr(address, s.payer);
          const busyExec = ["simulating", "signing", "pending"].includes(exec.state.phase);
          const busyCancel = ["simulating", "signing", "pending"].includes(cancel.state.phase);
          return (
            <>
              <PageTitle
                title={s.name}
                subtitle={<>Schedule #{s.id.toString()} · {s.dueTimes.length} payment{s.dueTimes.length > 1 ? "s" : ""} of <Amount value={s.amountPerPayment} /></>}
                right={<Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>}
              />
              <Card>
                <dl>
                  <KV k="Payer">
                    <AddressLink address={s.payer} /> {isPayer && <Badge>you</Badge>}
                  </KV>
                  <KV k="Paid">
                    {paid} of {s.dueTimes.length}
                  </KV>
                  <KV k="Still in escrow">
                    <Amount value={s.remainingDeposit} />
                  </KV>
                  <KV k="Created">
                    {formatDateTime(s.createdAt)} {created && <TxLink hash={created} />}
                  </KV>
                  {status !== "completed" && status !== "cancelled" && (
                    <KV k="Next payment">
                      {formatDateTime(s.nextDueTime)} ({relativeTime(s.nextDueTime)})
                    </KV>
                  )}
                </dl>

                {s.due && (
                  <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                    <p className="text-sm text-amber-900">
                      Payment {paid + 1} is due. The Diviso Keeper normally releases it within a few minutes. Anyone can release it now; it can only
                      go to the recipients below.
                    </p>
                    <Button
                      className="mt-3"
                      busy={busyExec}
                      onClick={async () => {
                        const r = await exec.send({ address: scheduler, abi: DivisoScheduler.abi, functionName: "execute", args: [s.id] });
                        if (r) void q.refetch();
                      }}
                    >
                      Pay now
                    </Button>
                    <div className="mt-2">
                      <TxStatus state={exec.state} label="Release" onRecheck={() => void exec.recheck()} />
                    </div>
                  </div>
                )}
              </Card>

              <Card className="mt-6">
                <h2 className="font-bold">Timeline</h2>
                <ol className="mt-3 space-y-3">
                  {s.dueTimes.map((t, i) => {
                    const e = s.executions[i];
                    const state = i < paid ? "paid" : s.cancelled ? "cancelled" : t <= nowS ? "due" : "upcoming";
                    return (
                      <li key={i} className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-3 last:border-0">
                        <div>
                          <p className="text-sm font-semibold">
                            {i + 1}. {formatDateTime(t)}
                          </p>
                          {e && (
                            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                              Paid {formatDateTime(e.timestamp)} by <AddressLink address={e.executor} />
                              {sameAddr(e.executor, keeperWallet) ? <KeeperBadge /> : sameAddr(e.executor, s.payer) ? <Badge>payer</Badge> : <Badge>someone else</Badge>}
                              {txs[i] && <TxLink hash={txs[i]!} />}
                            </p>
                          )}
                        </div>
                        <Badge tone={state === "paid" ? "green" : state === "due" ? "amber" : state === "cancelled" ? "neutral" : "wine"}>
                          {state === "paid" ? "Paid" : state === "due" ? "Due" : state === "cancelled" ? "Cancelled" : "Upcoming"}
                        </Badge>
                      </li>
                    );
                  })}
                </ol>
              </Card>

              <Card className="mt-6">
                <h2 className="font-bold">Recipients, each payment</h2>
                <table className="mt-3 w-full text-sm">
                  <tbody>
                    {s.recipients.map((r, i) => (
                      <tr key={r} className="border-t border-line first:border-0">
                        <td className="py-2 pr-3">
                          <AddressLink address={r} />
                          {labelFor(book, r) && <span className="ml-2 text-muted">{labelFor(book, r)}</span>}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums text-muted">{(s.bps[i] / 100).toFixed(2)}%</td>
                        <td className="py-2 text-right">
                          <Amount value={s.amounts[i]} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>

              {keeperWallet && <RateKeeper s={s} keeperWallet={keeperWallet} />}

              {isPayer && !s.cancelled && paid < s.dueTimes.length && (
                <Card className="mt-6">
                  <h2 className="font-bold">Cancel this schedule</h2>
                  <p className="mt-1 text-sm text-muted">
                    Stops future payments and refunds <Amount value={s.remainingDeposit} /> to your wallet right away. If a payment is already due, someone may
                    release it before your cancel lands; then the refund is the rest.
                  </p>
                  {!confirmCancel ? (
                    <Button variant="danger" className="mt-3" onClick={() => setConfirmCancel(true)}>
                      Cancel schedule…
                    </Button>
                  ) : (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button
                        variant="danger"
                        busy={busyCancel}
                        onClick={async () => {
                          const r = await cancel.send({ address: scheduler, abi: DivisoScheduler.abi, functionName: "cancel", args: [s.id] });
                          if (r) void q.refetch();
                        }}
                      >
                        Yes, cancel and refund
                      </Button>
                      <Button variant="ghost" onClick={() => setConfirmCancel(false)} disabled={busyCancel}>
                        Keep it
                      </Button>
                    </div>
                  )}
                  <div className="mt-2">
                    <TxStatus state={cancel.state} label="Cancel" onRecheck={() => void cancel.recheck()} />
                  </div>
                </Card>
              )}
              <p className="mt-6 text-sm text-muted">
                <Link to="/schedules" className="text-wine-700 underline">
                  ← All schedules
                </Link>
              </p>
            </>
          );
        }}
      </AsyncView>
    </div>
  );
}
