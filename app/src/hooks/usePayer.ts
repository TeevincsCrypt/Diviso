import { useAccount } from "wagmi";
import type { Address } from "viem";
import { DivisoDistributor } from "../generated/contracts";
import { useContracts } from "./useDiviso";
import { readMany } from "./useReads";
import { useRead } from "./useReads";
import { distributedEvent, getSchedule, payerIds, type ScheduleView } from "../lib/views";

export interface DistributionRow {
  id: bigint;
  payer: Address;
  blockNumber: bigint;
  timestamp: number;
  recipientCount: number;
  totalAmount: bigint;
  name?: string;
}

/** The connected wallet's schedules (newest first), from contract views only. */
export function useMySchedules() {
  const { scheduler } = useContracts();
  const { address } = useAccount();
  return useRead<ScheduleView[]>(
    ["my-schedules", scheduler, address],
    async (c) => {
      const ids = await payerIds(c, "scheduler", scheduler, address as Address);
      return Promise.all(ids.map((id) => getSchedule(c, scheduler, id)));
    },
    { enabled: !!address, refetchInterval: 15_000 },
  );
}

/** The connected wallet's payouts (newest first). Names come from a one-block log query each. */
export function useMyDistributions(limit = 50n, withNames = true) {
  const { distributor } = useContracts();
  const { address } = useAccount();
  return useRead<DistributionRow[]>(
    ["my-distributions", distributor, address, limit.toString(), withNames],
    async (c) => {
      const ids = await payerIds(c, "distributor", distributor, address as Address, limit);
      const views = await readMany<Omit<DistributionRow, "id" | "name">>(
        c,
        ids.map((id) => ({ address: distributor, abi: DivisoDistributor.abi, functionName: "getDistribution", args: [id] })),
      );
      const rows: DistributionRow[] = views.map((v, i) => ({ ...v, id: ids[i] }));
      if (withNames)
        await Promise.all(
          rows.map(async (r) => {
            try {
              const [l] = await c.getLogs({ address: distributor, event: distributedEvent, args: { id: r.id }, fromBlock: r.blockNumber, toBlock: r.blockNumber });
              r.name = l?.args.name;
            } catch {
              /* name is cosmetic; the row still shows */
            }
          }),
        );
      return rows;
    },
    { enabled: !!address },
  );
}
