import { useState } from "react";
import { Link } from "react-router-dom";
import { useAccount } from "wagmi";
import type { Address, Hex } from "viem";
import { useContracts, useDiviso } from "../hooks/useDiviso";
import { useMyDistributions } from "../hooks/usePayer";
import { distributedEvent, executedEvent, getSchedule, type ScheduleView } from "../lib/views";
import { getLogsNewestFirst } from "../lib/logs";
import { explain } from "../lib/errors";
import { formatDateTime, sameAddr } from "../lib/format";
import { Amount, AsyncView, Badge, Button, Card, Empty, Notice, PageTitle, TxLink } from "../components/ui";
import { cx } from "../lib/cx";

/** Blocks scanned per click (~14 h at Aevum's ~1 s blocks). Each 1,000-block window is one eth_getLogs call. */
const SPAN = 50_000n;

interface Received {
  key: string;
  kind: "payout" | "scheduled";
  id: bigint;
  name: string;
  from: Address;
  amount: bigint;
  block: bigint;
  tx?: Hex;
}

function ReceivedScanner() {
  const { client } = useDiviso();
  const { distributor, distributorDeployBlock, scheduler, schedulerDeployBlock } = useContracts();
  const { address } = useAccount();
  const floor = distributorDeployBlock < schedulerDeployBlock ? distributorDeployBlock : schedulerDeployBlock;
  const [cursor, setCursor] = useState<bigint>();
  const [items, setItems] = useState<Received[]>([]);
  const [progress, setProgress] = useState<string>();
  const [err, setErr] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [scheduleCache] = useState(() => new Map<string, ScheduleView>());
  const done = cursor !== undefined && cursor < floor;

  const scan = async () => {
    if (!address) return;
    setBusy(true);
    setErr(undefined);
    try {
      const to = cursor ?? (await client.getBlockNumber());
      const from = to - SPAN + 1n > floor ? to - SPAN + 1n : floor;
      const found: Received[] = [];
      const progressFor = (label: string) => (s: bigint, t: bigint) => setProgress(`${label}: ${((Number(s) / Number(t)) * 100).toFixed(0)}%`);

      if (to >= distributorDeployBlock) {
        const logs = await getLogsNewestFirst(client, {
          address: distributor,
          event: distributedEvent,
          fromBlock: from > distributorDeployBlock ? from : distributorDeployBlock,
          toBlock: to,
          concurrency: 3,
          onProgress: progressFor("Instant payouts"),
        });
        for (const l of logs as unknown as { args: { id: bigint; payer: Address; name: string; recipients: Address[]; amounts: bigint[] }; blockNumber: bigint; transactionHash: Hex; logIndex: number }[]) {
          const i = l.args.recipients.findIndex((r) => sameAddr(r, address));
          if (i >= 0)
            found.push({ key: `d${l.args.id}`, kind: "payout", id: l.args.id, name: l.args.name, from: l.args.payer, amount: l.args.amounts[i], block: l.blockNumber, tx: l.transactionHash });
        }
      }
      if (to >= schedulerDeployBlock) {
        const logs = (await getLogsNewestFirst(client, {
          address: scheduler,
          event: executedEvent,
          fromBlock: from > schedulerDeployBlock ? from : schedulerDeployBlock,
          toBlock: to,
          concurrency: 3,
          onProgress: progressFor("Scheduled payments"),
        })) as unknown as { args: { id: bigint; index: bigint; amounts: bigint[] }; blockNumber: bigint; transactionHash: Hex }[];
        for (const l of logs) {
          const k = l.args.id.toString();
          if (!scheduleCache.has(k)) scheduleCache.set(k, await getSchedule(client, scheduler, l.args.id));
          const s = scheduleCache.get(k)!;
          const i = s.recipients.findIndex((r) => sameAddr(r, address));
          if (i >= 0)
            found.push({ key: `s${k}-${l.args.index}`, kind: "scheduled", id: l.args.id, name: `${s.name} (${Number(l.args.index) + 1}/${s.dueTimes.length})`, from: s.payer, amount: l.args.amounts[i], block: l.blockNumber, tx: l.transactionHash });
        }
      }
      found.sort((a, b) => Number(b.block - a.block));
      setItems((prev) => [...prev, ...found]);
      setCursor(from - 1n);
      setProgress(`Scanned blocks ${from.toLocaleString()}–${to.toLocaleString()}.`);
    } catch (e) {
      setErr(`${explain(e)} The scan stopped; results above are complete only down to the last block shown. Try again.`);
    } finally {
      setBusy(false);
    }
  };

  if (!address) return <Notice title="Connect your wallet to find payments sent to you." />;
  return (
    <div>
      <p className="text-sm text-muted">
        Received payments aren't indexed by recipient on chain, so Diviso reads the contract events directly, newest first, {Number(SPAN).toLocaleString()} blocks at a
        time (Aevum allows 1,000 blocks per query).
      </p>
      {items.length > 0 && (
        <ul className="mt-4 divide-y divide-line">
          {items.map((r) => (
            <li key={r.key} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span>
                <Link to={r.kind === "payout" ? `/d/${r.id}` : `/s/${r.id}`} className="font-semibold hover:text-wine-700">
                  {r.name}
                </Link>
                <span className="ml-2">
                  <Badge tone={r.kind === "payout" ? "neutral" : "wine"}>{r.kind === "payout" ? "Instant" : "Scheduled"}</Badge>
                </span>
                <span className="block text-xs text-muted">
                  block {r.block.toString()} {r.tx && <TxLink hash={r.tx} />}
                </span>
              </span>
              <Amount value={r.amount} className="font-semibold text-emerald-800" />
            </li>
          ))}
        </ul>
      )}
      {cursor !== undefined && items.length === 0 && !err && <div className="mt-4"><Empty title="Nothing received in the blocks scanned so far." /></div>}
      {err && <div className="mt-4"><Notice tone="error">{err}</Notice></div>}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {!done && (
          <Button variant={cursor === undefined ? "primary" : "secondary"} onClick={() => void scan()} busy={busy}>
            {cursor === undefined ? "Find payments sent to me" : "Scan older blocks"}
          </Button>
        )}
        {done && <span className="text-sm text-emerald-800">✓ Scanned everything since Diviso was deployed.</span>}
        {progress && <span className="text-xs text-muted">{progress}</span>}
      </div>
    </div>
  );
}

export function Activity() {
  const [tab, setTab] = useState<"sent" | "received">("sent");
  const { address } = useAccount();
  const sent = useMyDistributions(50n);
  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title="Activity" subtitle="Everything here is read live from Aevum." />
      <div className="mb-4 inline-flex rounded-full border border-line bg-white p-1" role="tablist">
        {(["sent", "received"] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cx("rounded-full px-4 py-1.5 text-sm font-semibold", tab === t ? "bg-wine-700 text-white" : "text-muted")}>
            {t === "sent" ? "Sent" : "Received"}
          </button>
        ))}
      </div>
      <Card>
        {tab === "sent" ? (
          !address ? (
            <Notice title="Connect your wallet to see what you've sent." />
          ) : (
            <AsyncView q={sent} what="your payouts" isEmpty={(d) => d.length === 0} empty={<Empty title="You haven't sent a payout yet" action={{ to: "/create", label: "Pay now" }} />}>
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
          )
        ) : (
          <ReceivedScanner />
        )}
      </Card>
      <p className="mt-4 text-sm text-muted">
        Scheduled payments you set up are on the <Link className="text-wine-700 underline" to="/schedules">Schedules</Link> page.
      </p>
    </div>
  );
}
