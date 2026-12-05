import { parseAbiItem, type Address, type Hex, type PublicClient } from "viem";
import { DivisoDistributor, DivisoScheduler } from "../generated/contracts";

export interface ScheduleView {
  id: bigint;
  payer: Address;
  name: string;
  recipients: readonly Address[];
  bps: readonly number[];
  amountPerPayment: bigint;
  dueTimes: readonly bigint[];
  paidCount: bigint;
  cancelled: boolean;
  createdBlock: bigint;
  createdAt: number;
  executions: readonly { executor: Address; blockNumber: bigint; timestamp: number }[];
  remainingDeposit: bigint;
  nextDueTime: bigint;
  due: boolean;
  amounts: readonly bigint[];
}

export type ScheduleStatus = "due" | "upcoming" | "completed" | "cancelled";

export function scheduleStatus(s: Pick<ScheduleView, "cancelled" | "paidCount" | "dueTimes" | "due">): ScheduleStatus {
  if (s.cancelled) return "cancelled";
  if (Number(s.paidCount) >= s.dueTimes.length) return "completed";
  return s.due ? "due" : "upcoming";
}

export async function getSchedule(client: PublicClient, scheduler: Address, id: bigint): Promise<ScheduleView> {
  return (await client.readContract({ address: scheduler, abi: DivisoScheduler.abi, functionName: "getSchedule", args: [id] })) as unknown as ScheduleView;
}

export const distributedEvent = parseAbiItem(
  "event Distributed(uint256 indexed id, address indexed payer, bytes32 indexed nameHash, string name, uint256 totalAmount, address[] recipients, uint16[] bps, uint256[] amounts)",
);
export const executedEvent = parseAbiItem(
  "event ScheduledPaymentExecuted(uint256 indexed id, address indexed executor, uint256 index, uint64 dueTime, uint256[] amounts)",
);
export const createdEvent = parseAbiItem(
  "event ScheduleCreated(uint256 indexed id, address indexed payer, string name, address[] recipients, uint16[] bps, uint96 amountPerPayment, uint64[] dueTimes)",
);

export interface DistributionView {
  id: bigint;
  payer: Address;
  blockNumber: bigint;
  timestamp: number;
  name: string;
  totalAmount: bigint;
  recipients: readonly Address[];
  bps: readonly number[];
  amounts: readonly bigint[];
  tx?: Hex;
}

/** Storage view + the event at its recorded block (one-block getLogs) for recipients, amounts and tx hash. */
export async function getDistribution(client: PublicClient, distributor: Address, id: bigint): Promise<DistributionView> {
  const d = (await client.readContract({ address: distributor, abi: DivisoDistributor.abi, functionName: "getDistribution", args: [id] })) as {
    payer: Address;
    blockNumber: bigint;
    timestamp: number;
    recipientCount: number;
    totalAmount: bigint;
  };
  const logs = await client.getLogs({ address: distributor, event: distributedEvent, args: { id }, fromBlock: d.blockNumber, toBlock: d.blockNumber });
  const ev = logs[0];
  if (!ev) throw new Error(`Distributed event for #${id} not found in block ${d.blockNumber}`);
  return {
    id,
    payer: d.payer,
    blockNumber: d.blockNumber,
    timestamp: Number(d.timestamp),
    name: ev.args.name ?? "",
    totalAmount: d.totalAmount,
    recipients: ev.args.recipients ?? [],
    bps: ev.args.bps ?? [],
    amounts: ev.args.amounts ?? [],
    tx: ev.transactionHash ?? undefined,
  };
}

/** Tx hashes for a schedule's executions, one single-block log query per execution (within Aevum's range limit). */
export async function executionTxs(client: PublicClient, scheduler: Address, s: ScheduleView): Promise<(Hex | undefined)[]> {
  const blocks = [...new Set(s.executions.map((e) => e.blockNumber))];
  const byIndex = new Map<string, Hex>();
  await Promise.all(
    blocks.map(async (b) => {
      const logs = await client.getLogs({ address: scheduler, event: executedEvent, args: { id: s.id }, fromBlock: b, toBlock: b });
      for (const l of logs) if (l.args.index !== undefined && l.transactionHash) byIndex.set(l.args.index.toString(), l.transactionHash);
    }),
  );
  return s.executions.map((_, i) => byIndex.get(String(i)));
}

/** Creation tx: one-block query at createdBlock. */
export async function creationTx(client: PublicClient, scheduler: Address, s: ScheduleView): Promise<Hex | undefined> {
  const logs = await client.getLogs({ address: scheduler, event: createdEvent, args: { id: s.id }, fromBlock: s.createdBlock, toBlock: s.createdBlock });
  return logs[0]?.transactionHash ?? undefined;
}

/** Paged ids for a payer, newest first. */
export async function payerIds(
  client: PublicClient,
  kind: "distributor" | "scheduler",
  address: Address,
  payer: Address,
  limit = 50n,
): Promise<bigint[]> {
  const abi = kind === "distributor" ? DivisoDistributor.abi : DivisoScheduler.abi;
  const countFn = kind === "distributor" ? "payerDistributionCount" : "payerScheduleCount";
  const idsFn = kind === "distributor" ? "payerDistributionIds" : "payerScheduleIds";
  const count = (await client.readContract({ address, abi, functionName: countFn, args: [payer] } as never)) as bigint;
  const offset = count > limit ? count - limit : 0n;
  const ids = (await client.readContract({ address, abi, functionName: idsFn, args: [payer, offset, limit] } as never)) as bigint[];
  return [...ids].reverse();
}
