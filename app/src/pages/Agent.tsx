import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAccount } from "wagmi";
import { isHash, parseEventLogs, type Hex } from "viem";
import { DivisoScheduler, IdentityRegistryUpgradeable } from "../generated/contracts";
import { useDiviso, useErc8004 } from "../hooks/useDiviso";
import { useKeeper } from "../hooks/useKeeper";
import { readMany, useRead } from "../hooks/useReads";
import { useTx } from "../hooks/useTx";
import { agentRegistryId } from "../lib/chain";
import { explain } from "../lib/errors";
import { sameAddr } from "../lib/format";
import type { ScheduleView } from "../lib/views";
import { TxStatus } from "../components/TxStatus";
import { AddressLink, AsyncView, Badge, Button, Card, CopyButton, KV, Notice, PageTitle, Spinner, TxLink, inputCls } from "../components/ui";

const AGENT_PATH = "/agents/diviso-keeper.json";
/** How many of the newest schedules the track record reads (contract views via Multicall3). */
const RECORD_WINDOW = 200n;

function TrackRecord({ wallet }: { wallet: `0x${string}` }) {
  const { cfg } = useDiviso();
  const scheduler = cfg.contracts?.scheduler;
  const q = useRead(
    ["keeper-record", scheduler, wallet],
    async (c) => {
      const count = (await c.readContract({ address: scheduler!, abi: DivisoScheduler.abi, functionName: "scheduleCount" })) as bigint;
      const first = count > RECORD_WINDOW ? count - RECORD_WINDOW + 1n : 1n;
      const ids = count === 0n ? [] : Array.from({ length: Number(count - first + 1n) }, (_, i) => first + BigInt(i));
      const all = await readMany<ScheduleView>(
        c,
        ids.map((id) => ({ address: scheduler!, abi: DivisoScheduler.abi, functionName: "getSchedule", args: [id] })),
      );
      let executed = 0;
      let onTime = 0;
      let byOthers = 0;
      for (const s of all)
        s.executions.forEach((e, i) => {
          if (sameAddr(e.executor, wallet)) {
            executed++;
            if (BigInt(e.timestamp) - s.dueTimes[i] <= 900n) onTime++;
          } else byOthers++;
        });
      return { schedules: all.length, executed, onTime, byOthers, partial: count > RECORD_WINDOW };
    },
    { enabled: !!scheduler, refetchInterval: 30_000 },
  );
  if (!scheduler) return <p className="text-sm text-muted">Set the Diviso contracts to see the track record.</p>;
  return (
    <AsyncView q={q} what="the keeper's track record">
      {(r) => (
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded-xl bg-stone-50 p-3">
            <p className="text-2xl font-bold">{r.executed}</p>
            <p className="text-xs text-muted">payments released</p>
          </div>
          <div className="rounded-xl bg-stone-50 p-3">
            <p className="text-2xl font-bold">{r.executed ? Math.round((r.onTime / r.executed) * 100) : 0}%</p>
            <p className="text-xs text-muted">within 15 min of due</p>
          </div>
          <div className="rounded-xl bg-stone-50 p-3">
            <p className="text-2xl font-bold">{r.byOthers}</p>
            <p className="text-xs text-muted">released by others</p>
          </div>
          <p className="col-span-3 text-xs text-muted">
            Read from {r.schedules} schedule{r.schedules === 1 ? "" : "s"}
            {r.partial ? ` (the newest ${RECORD_WINDOW})` : ""} on the DivisoScheduler contract.
          </p>
        </div>
      )}
    </AsyncView>
  );
}

function RegistrationFile() {
  const [json, setJson] = useState<string>();
  const [err, setErr] = useState<string>();
  useEffect(() => {
    fetch(AGENT_PATH)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((j) => setJson(JSON.stringify(j, null, 2)))
      .catch((e) => setErr(String(e)));
  }, []);
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">Registration file</h2>
        <a className="text-sm text-wine-700 underline" href={AGENT_PATH} target="_blank" rel="noreferrer">
          {AGENT_PATH}
        </a>
      </div>
      <p className="mt-1 text-sm text-muted">The ERC-8004 “registration-v1” JSON the agent's tokenURI points to. Generated from this build's environment variables.</p>
      {err ? (
        <Notice tone="error">Couldn't load it: {err}</Notice>
      ) : json ? (
        <pre className="mono mt-3 max-h-80 overflow-auto rounded-xl bg-stone-50 p-3 text-xs">{json}</pre>
      ) : (
        <Spinner />
      )}
    </Card>
  );
}

function Register() {
  const { cfg, client } = useDiviso();
  const erc = useErc8004()!;
  const { address } = useAccount();
  const tx = useTx();
  const [agentId, setAgentId] = useState<bigint>();
  const [owned, setOwned] = useState<bigint>();
  const [uriOk, setUriOk] = useState<boolean>();
  const [hash, setHash] = useState("");
  const [msg, setMsg] = useState<string>();
  const uri = `${window.location.origin}${AGENT_PATH}`;
  const keeper = cfg.optional.keeperAddress;

  useEffect(() => {
    fetch(AGENT_PATH)
      .then((r) => setUriOk(r.ok))
      .catch(() => setUriOk(false));
  }, []);
  useEffect(() => {
    if (!address) return;
    client
      .readContract({ address: erc.identity, abi: IdentityRegistryUpgradeable.abi, functionName: "balanceOf", args: [address] })
      .then(setOwned)
      .catch(() => setOwned(undefined));
  }, [address, client, erc.identity]);

  const fromReceipt = (logs: Parameters<typeof parseEventLogs>[0]["logs"]) => {
    const [ev] = parseEventLogs({ abi: IdentityRegistryUpgradeable.abi, logs, eventName: "Registered" });
    return ev?.args.agentId;
  };

  const register = async () => {
    const r = await tx.send({ address: erc.identity, abi: IdentityRegistryUpgradeable.abi, functionName: "register", args: [uri] });
    if (r?.status === "success") setAgentId(fromReceipt(r.logs));
  };

  const load = async () => {
    setMsg(undefined);
    if (!isHash(hash.trim())) return setMsg("Paste the 0x… hash of your register transaction.");
    try {
      const r = await client.getTransactionReceipt({ hash: hash.trim() as Hex });
      const id = r.to && sameAddr(r.to, erc.identity) ? fromReceipt(r.logs) : undefined;
      if (id === undefined) return setMsg("That transaction didn't register an agent on this Identity Registry.");
      setAgentId(id);
    } catch (e) {
      setMsg(explain(e));
    }
  };

  const line = agentId !== undefined ? `VITE_KEEPER_AGENT_ID=${agentId}` : "";
  return (
    <Card>
      <h2 className="text-lg font-bold">Register the Diviso Keeper</h2>
      <p className="mt-1 text-sm text-muted">
        One transaction from the <b>keeper wallet</b> mints the agent's identity NFT. Its agent wallet defaults to the wallet that registers, so do it from the
        keeper's wallet, not your payer wallet. (The keeper's owner also can't rate it later; payers do.)
      </p>
      <dl className="mt-3">
        <KV k="Identity Registry">
          <AddressLink address={erc.identity} />
        </KV>
        <KV k="agentURI">
          <span className="mono text-xs break-all">{uri}</span> {uriOk === true ? <Badge tone="green">reachable</Badge> : uriOk === false ? <Badge tone="red">not reachable</Badge> : null}
        </KV>
        <KV k="Connected wallet">{address ? <AddressLink address={address} /> : "not connected"}</KV>
        <KV k="VITE_KEEPER_ADDRESS">{keeper ? <AddressLink address={keeper} /> : <span className="text-amber-800">not set</span>}</KV>
      </dl>
      <div className="mt-3 space-y-2">
        {address && keeper && !sameAddr(address, keeper) && (
          <Notice tone="warn">The connected wallet isn't VITE_KEEPER_ADDRESS. Switch to the keeper wallet in your wallet app first.</Notice>
        )}
        {!keeper && <Notice tone="warn">Set VITE_KEEPER_ADDRESS in Vercel and redeploy first, so the registration file lists the keeper wallet.</Notice>}
        {owned !== undefined && owned > 0n && agentId === undefined && (
          <Notice tone="warn">
            This wallet already owns {owned.toString()} agent NFT{owned > 1n ? "s" : ""} on this registry. If you registered before, load it from the transaction hash
            below instead of registering again.
          </Notice>
        )}
        <TxStatus state={tx.state} label="Registration" onRecheck={() => void tx.recheck()} />
      </div>
      {agentId === undefined ? (
        <>
          <Button className="mt-4" onClick={() => void register()} disabled={!address || !uriOk || (!!keeper && !sameAddr(address, keeper))} busy={["simulating", "signing", "pending"].includes(tx.state.phase)}>
            Register agent
          </Button>
          <div className="mt-5 border-t border-line pt-4">
            <p className="text-sm font-semibold">Already registered? Load the agent id from the transaction</p>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <input className={inputCls} placeholder="0x… register transaction hash" value={hash} onChange={(e) => setHash(e.target.value)} />
              <Button variant="secondary" onClick={() => void load()}>
                Load
              </Button>
            </div>
            {msg && <p className="mt-2 text-sm text-muted">{msg}</p>}
          </div>
        </>
      ) : (
        <div className="mt-4">
          <Notice tone="success" title={`Registered as agent #${agentId}`}>
            Add this line in Vercel (Settings → Environment Variables), then redeploy:
          </Notice>
          <pre className="mono mt-3 rounded-xl bg-stone-50 p-3 text-xs" data-testid="agent-env-line">
            {line}
          </pre>
          <div className="mt-2 flex items-center gap-2">
            <CopyButton text={line} />
            {tx.state.hash && <TxLink hash={tx.state.hash} />}
          </div>
        </div>
      )}
    </Card>
  );
}

export function Agent() {
  const { network } = useDiviso();
  const erc = useErc8004();
  const keeper = useKeeper();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageTitle
        title="Diviso Keeper"
        subtitle="The agent that releases scheduled payments. Identity and reputation on ERC-8004 registries on Aevum."
        right={<img src="/diviso-keeper.svg" alt="" className="h-14 w-14" />}
      />
      {!erc && (
        <Notice tone="warn" title="ERC-8004 registries not configured">
          Deploy them on the <Link className="underline" to="/deploy">Deploy page</Link> (card 3), then set VITE_ERC8004_IDENTITY and VITE_ERC8004_REPUTATION.
        </Notice>
      )}
      <Card>
        <h2 className="font-bold">Identity</h2>
        <AsyncView q={keeper} what="the keeper's identity">
          {(k) => (
            <dl className="mt-2">
              <KV k="Agent">
                {k.agentId !== undefined ? <Badge tone="wine">ERC-8004 agent #{k.agentId.toString()}</Badge> : <span className="text-muted">not registered yet</span>}
              </KV>
              {erc && <KV k="Registry">{<span className="mono text-xs break-all">{agentRegistryId(network.chainId, erc.identity)}</span>}</KV>}
              <KV k="Agent wallet (signs releases)">{k.wallet ? <AddressLink address={k.wallet} /> : <span className="text-muted">not set</span>}</KV>
              {k.owner && (
                <KV k="Owner">
                  <AddressLink address={k.owner} />
                </KV>
              )}
              {k.tokenURI && (
                <KV k="tokenURI">
                  <a className="mono text-xs break-all text-wine-700 underline" href={k.tokenURI} target="_blank" rel="noreferrer">
                    {k.tokenURI}
                  </a>
                </KV>
              )}
            </dl>
          )}
        </AsyncView>
      </Card>

      {keeper.data?.wallet && (
        <Card>
          <h2 className="mb-3 font-bold">Track record</h2>
          <TrackRecord wallet={keeper.data.wallet} />
        </Card>
      )}

      {keeper.data?.reputation && (
        <Card>
          <h2 className="font-bold">Reputation</h2>
          {keeper.data.reputation.count === 0 ? (
            <p className="mt-2 text-sm text-muted">No ratings yet. Payers can rate the keeper on a schedule's page after it releases a payment.</p>
          ) : (
            <>
              <p className="mt-2 text-3xl font-bold">
                {keeper.data.reputation.average!.toFixed(2)} <span className="text-base font-normal text-muted">/ 5</span>
              </p>
              <p className="text-sm text-muted">
                {keeper.data.reputation.count} rating{keeper.data.reputation.count > 1 ? "s" : ""} from {keeper.data.reputation.clients} distinct wallet
                {keeper.data.reputation.clients > 1 ? "s" : ""}. Exact average of every value (the registry's own summary rounds down).
              </p>
              <ul className="mt-3 divide-y divide-line text-sm">
                {keeper.data.reputation.entries.slice(-10).reverse().map((e) => (
                  <li key={`${e.client}-${e.index}`} className="flex flex-wrap justify-between gap-2 py-2">
                    <span>
                      <AddressLink address={e.client} /> {e.tag1 && <Badge>{e.tag1}</Badge>} {e.tag2 && <Badge>{e.tag2}</Badge>}
                    </span>
                    <span className="text-wine-700">{"★".repeat(Math.round(e.value))}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="mt-3 text-xs text-muted">
            Anyone can call giveFeedback, so reputation can be gamed with many wallets; that's why the number of distinct wallets is shown. The keeper's owner can't
            rate itself (ERC-8004 rule).
          </p>
        </Card>
      )}

      {erc && erc.keeperAgentId === undefined && <Register />}
      <RegistrationFile />
    </div>
  );
}
