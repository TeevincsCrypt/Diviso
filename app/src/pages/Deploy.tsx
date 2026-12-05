import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAccount, useWalletClient } from "wagmi";
import { formatEther, formatGwei, getAddress, isHash, type Address, type Hex, type TransactionReceipt } from "viem";
import { useDiviso } from "../hooks/useDiviso";
import { AEVUM_TESTNET_ID } from "../lib/config";
import { explain } from "../lib/errors";
import { erc20Abi } from "../lib/token";
import { getJSON, setJSON } from "../lib/storage";
import {
  ARTIFACTS,
  byteLength,
  dataHash,
  deployData,
  detectKind,
  envLines,
  verifyDeployment,
  type DeployKind,
  type DeployRecord,
  type Verification,
} from "../lib/deploy";
import { AddressLink, Badge, BlockLink, Button, Card, CopyButton, KV, Notice, PageTitle, Spinner, TxLink, inputCls } from "../components/ui";

type Records = Partial<Record<DeployKind, DeployRecord>>;

const TITLES: Record<DeployKind, { title: string; what: string }> = {
  distributor: { title: "1 · DivisoDistributor", what: "Instant splits: pulls tUSD8 from the payer straight to each recipient. Holds nothing." },
  scheduler: { title: "2 · DivisoScheduler", what: "Scheduled splits: escrows the deposit and releases each payment when it's due." },
  registries: {
    title: "3 · ERC-8004 registries",
    what: "One transaction deploys the upstream ERC-8004 Identity + Reputation registries (Aevum has no official deployment). Owner = your wallet.",
  },
};

interface Estimate {
  gas: bigint;
  gasPrice: bigint;
  cost: bigint;
  balance: bigint;
}

function useStore(chainId: number) {
  const key = `diviso:deploy:${chainId}`;
  const [records, setRecords] = useState<Records>(() => getJSON<Records>(key, {}));
  const save = useCallback(
    (kind: DeployKind, r: DeployRecord | undefined) =>
      setRecords((prev) => {
        const next = { ...prev, [kind]: r };
        if (!r) delete next[kind];
        setJSON(key, next);
        return next;
      }),
    [key],
  );
  return { records, save };
}

function Checks({ v }: { v: Verification }) {
  return (
    <dl className="mt-3">
      {v.checks.map((c) => (
        <KV key={c.label} k={c.label}>
          <span className="mono break-all">{c.value}</span>{" "}
          {c.ok === true ? <Badge tone="green">✓</Badge> : c.ok === false ? <Badge tone="red">✗</Badge> : null}
        </KV>
      ))}
    </dl>
  );
}

function DeployCard({ kind, record, onSaved }: { kind: DeployKind; record?: DeployRecord; onSaved: (r: DeployRecord | undefined) => void }) {
  const { chain, client, network } = useDiviso();
  const { address, chainId: walletChain } = useAccount();
  const { data: wallet } = useWalletClient({ chainId: chain.id });
  const art = ARTIFACTS[kind];
  const args: readonly unknown[] = kind === "registries" ? (address ? [address] : []) : [network.token];
  const ready = !!address && walletChain === chain.id && !!wallet;
  const data = kind !== "registries" || address ? deployData(art, args) : undefined;

  const [est, setEst] = useState<Estimate>();
  const [estErr, setEstErr] = useState<string>();
  const [estimating, setEstimating] = useState(false);
  const [phase, setPhase] = useState<"idle" | "signing" | "pending" | "slow" | "verifying" | "done" | "error">(record ? "verifying" : "idle");
  const [hash, setHash] = useState<Hex | undefined>(record?.tx);
  const [err, setErr] = useState<string>();
  const [verification, setVerification] = useState<Verification>();
  const [confirmed, setConfirmed] = useState(false);

  const estimate = useCallback(async () => {
    if (!address || !data) return;
    setEstimating(true);
    setEstErr(undefined);
    try {
      const [gas, gasPrice, balance] = await Promise.all([
        client.estimateGas({ account: address, data }),
        client.getGasPrice(),
        client.getBalance({ address }),
      ]);
      setEst({ gas, gasPrice, cost: gas * gasPrice, balance });
    } catch (e) {
      setEst(undefined);
      setEstErr(explain(e));
    } finally {
      setEstimating(false);
    }
  }, [address, data, client]);

  useEffect(() => {
    if (ready && !record) void estimate();
  }, [ready, record, estimate]);

  const verify = useCallback(
    async (r: DeployRecord) => {
      setPhase("verifying");
      try {
        const v = await verifyDeployment(client, kind, r.address, { token: network.token, owner: kind === "registries" ? r.from : undefined });
        setVerification(v);
        setPhase(v.ok ? "done" : "error");
        if (!v.ok) setErr("Read-back found a mismatch (see ✗ below). These addresses are NOT added to the env lines.");
        return v;
      } catch (e) {
        setErr(explain(e));
        setPhase("error");
        return undefined;
      }
    },
    [client, kind, network.token],
  );

  useEffect(() => {
    if (record) void verify(record);
    // re-verify stored records once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = useCallback(
    async (receipt: TransactionReceipt) => {
      if (receipt.status !== "success" || !receipt.contractAddress) {
        setErr("The deployment transaction was mined but failed. Nothing was deployed; you only paid gas.");
        setPhase("error");
        return;
      }
      const base: DeployRecord = {
        kind,
        address: getAddress(receipt.contractAddress),
        block: receipt.blockNumber.toString(),
        tx: receipt.transactionHash,
        from: getAddress(receipt.from),
      };
      const v = await verify(base);
      if (v?.ok) onSaved({ ...base, identity: v.identity, reputation: v.reputation });
    },
    [kind, verify, onSaved],
  );

  const waitFor = useCallback(
    async (h: Hex) => {
      setPhase("pending");
      try {
        const receipt = await client.waitForTransactionReceipt({ hash: h, timeout: 120_000, pollingInterval: 1_500 });
        await finish(receipt);
      } catch (e) {
        if (/timed? ?out/i.test(String(e))) setPhase("slow");
        else {
          setErr(explain(e));
          setPhase("error");
        }
      }
    },
    [client, finish],
  );

  const deploy = async () => {
    if (!wallet || !address || !est) return;
    setErr(undefined);
    setPhase("signing");
    try {
      const h = await wallet.deployContract({
        abi: art.abi,
        bytecode: art.bytecode,
        args,
        account: address,
        chain, // explicit chain: the wallet refuses if it's on another network
        type: "legacy", // Aevum: legacy (type 0) transaction
        gasPrice: est.gasPrice,
        gas: (est.gas * 12n) / 10n, // +20% headroom over the estimate
      } as never);
      setHash(h);
      await waitFor(h);
    } catch (e) {
      setErr(explain(e));
      setPhase("error");
    }
  };

  const enough = est ? est.balance >= (est.cost * 12n) / 10n : false;

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">{TITLES[kind].title}</h2>
          <p className="mt-1 text-sm text-muted">{TITLES[kind].what}</p>
        </div>
        {phase === "done" ? <Badge tone="green">Deployed & verified</Badge> : record ? <Badge tone="amber">Saved, checking…</Badge> : <Badge>Not deployed</Badge>}
      </div>

      <details className="mt-4 rounded-xl border border-line bg-stone-50/60 px-4 py-3" open={!record}>
        <summary className="cursor-pointer text-sm font-semibold">What you are about to sign</summary>
        <dl className="mt-2">
          <KV k="Contract">
            {art.name} <span className="text-muted">({art.info.source})</span>
          </KV>
          <KV k="Compiler / EVM">
            <span className="mono">
              solc {art.info.compiler} · {art.info.evmVersion}
            </span>
          </KV>
          <KV k="Creation bytecode keccak256">
            <span className="mono break-all text-xs">{art.info.bytecodeHash}</span>
          </KV>
          <KV k="Creation bytecode size">{byteLength(art.bytecode).toLocaleString()} bytes</KV>
          {kind === "registries" ? (
            <KV k="Constructor arg: owner_">{address ? <AddressLink address={address} full /> : <span className="text-muted">connect your wallet</span>}</KV>
          ) : (
            <KV k="Constructor arg: token_">
              <AddressLink address={network.token} full /> <TokenFacts />
            </KV>
          )}
          {data && (
            <KV k="Transaction data keccak256 (code + args)">
              <span className="mono break-all text-xs">{dataHash(data)}</span>
            </KV>
          )}
          <KV k="Transaction type">Legacy (type 0) · chain {chain.id} · no “to” address (contract creation)</KV>
          <KV k="Gas estimate">
            {estimating ? (
              <Spinner />
            ) : est ? (
              <span>
                {est.gas.toLocaleString()} gas × {formatGwei(est.gasPrice)} gwei ={" "}
                <b>{formatEther(est.cost)} {chain.nativeCurrency.symbol}</b>
              </span>
            ) : estErr ? (
              <span className="text-red-700">{estErr}</span>
            ) : (
              <span className="text-muted">connect your wallet on {chain.name}</span>
            )}
          </KV>
          {est && (
            <KV k="Your gas balance">
              {formatEther(est.balance)} {chain.nativeCurrency.symbol} {enough ? <Badge tone="green">enough</Badge> : <Badge tone="red">too low</Badge>}
            </KV>
          )}
        </dl>
        {ready && (
          <Button variant="ghost" className="mt-2 px-3 py-1 text-xs" onClick={() => void estimate()} busy={estimating}>
            Re-estimate
          </Button>
        )}
      </details>

      {phase === "idle" || (phase === "error" && !hash) ? (
        <div className="mt-4 space-y-3">
          {est && !enough && (
            <Notice tone="warn" title="Not enough tQDAY for gas">
              Get test tQDAY from the faucet (faucet.qday.info) or with <code>/faucet</code> in the QDay Discord, then press Re-estimate.
            </Notice>
          )}
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1 accent-wine-700" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            <span>I checked the bytecode hash, the constructor argument and the gas estimate above.</span>
          </label>
          <Button onClick={() => void deploy()} disabled={!ready || !est || !enough || !confirmed}>
            Deploy {art.name}
          </Button>
        </div>
      ) : null}

      {(phase === "signing" || phase === "pending") && (
        <div className="mt-4 flex items-center gap-2 text-sm text-muted">
          <Spinner /> {phase === "signing" ? "Confirm the transaction in your wallet…" : "Waiting for the block…"} {hash && <TxLink hash={hash} />}
        </div>
      )}
      {phase === "slow" && hash && (
        <div className="mt-4">
          <Notice tone="warn" title="Still waiting for confirmation">
            Your transaction <TxLink hash={hash} /> was sent. Don't deploy again.
            <Button variant="secondary" className="mt-2" onClick={() => void waitFor(hash)}>
              Check again
            </Button>
          </Notice>
        </div>
      )}
      {err && (
        <div className="mt-4">
          <Notice tone="error">{err}</Notice>
        </div>
      )}
      {phase === "verifying" && (
        <div className="mt-4 flex items-center gap-2 text-sm text-muted">
          <Spinner /> Reading the contract back from the chain…
        </div>
      )}
      {(record || verification) && (
        <div className="mt-4 rounded-xl border border-line px-4 py-3">
          <p className="text-sm font-semibold">Read back from the chain</p>
          {record && (
            <dl className="mt-1">
              <KV k={kind === "registries" ? "Deployer contract" : "Address"}>
                <AddressLink address={record.address} full />
              </KV>
              <KV k="Deploy block">
                <BlockLink block={BigInt(record.block)} />
              </KV>
              <KV k="Transaction">
                <TxLink hash={record.tx} />
              </KV>
              <KV k="Deployed by">
                <AddressLink address={record.from} />
              </KV>
            </dl>
          )}
          {verification && <Checks v={verification} />}
          {record && (
            <Button variant="ghost" className="mt-2 px-3 py-1 text-xs" onClick={() => void verify(record)}>
              Read again
            </Button>
          )}
        </div>
      )}
      {record && (
        <button className="mt-3 text-xs text-muted underline" onClick={() => onSaved(undefined)}>
          Forget this deployment on this device (doesn't touch the chain)
        </button>
      )}
    </Card>
  );
}

function TokenFacts() {
  const { client, network } = useDiviso();
  const [facts, setFacts] = useState<string>();
  useEffect(() => {
    let live = true;
    Promise.all([
      client.readContract({ address: network.token, abi: erc20Abi, functionName: "symbol" }),
      client.readContract({ address: network.token, abi: erc20Abi, functionName: "decimals" }),
    ])
      .then(([s, d]) => live && setFacts(`${s}, ${d} decimals (read from chain)`))
      .catch(() => live && setFacts("couldn't read the token"));
    return () => {
      live = false;
    };
  }, [client, network.token]);
  return <span className="text-xs text-muted">{facts ?? "…"}</span>;
}

function LoadFromHash({ onFound }: { onFound: (r: DeployRecord) => void }) {
  const { client } = useDiviso();
  const [hash, setHash] = useState("");
  const [msg, setMsg] = useState<string>();
  const [busy, setBusy] = useState(false);
  const load = async () => {
    setMsg(undefined);
    if (!isHash(hash.trim())) return setMsg("That's not a transaction hash (0x + 64 hex characters).");
    setBusy(true);
    try {
      const r = await client.getTransactionReceipt({ hash: hash.trim() as Hex });
      if (r.status !== "success" || !r.contractAddress) return setMsg("That transaction didn't create a contract.");
      const address = getAddress(r.contractAddress);
      const kind = await detectKind(client, address);
      if (!kind) return setMsg("The contract it created doesn't match any Diviso artifact in this build.");
      onFound({ kind, address, block: r.blockNumber.toString(), tx: r.transactionHash, from: getAddress(r.from) });
      setMsg(`Found ${ARTIFACTS[kind].name} at ${address}. Checking it below.`);
      setHash("");
    } catch (e) {
      setMsg(explain(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card>
      <h2 className="font-bold">Already deployed? Load it from the transaction hash</h2>
      <p className="mt-1 text-sm text-muted">
        Lost this page or switched browser? Paste the deployment transaction hash (from your wallet's activity or the explorer).
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input className={inputCls} placeholder="0x…" value={hash} onChange={(e) => setHash(e.target.value)} aria-label="Deployment transaction hash" />
        <Button variant="secondary" onClick={() => void load()} busy={busy}>
          Load
        </Button>
      </div>
      {msg && <p className="mt-2 text-sm text-muted">{msg}</p>}
    </Card>
  );
}

export function Deploy() {
  const { chain, network, cfg } = useDiviso();
  const { isConnected, chainId } = useAccount();
  const { records, save } = useStore(chain.id);
  const [loaded, setLoaded] = useState(0);
  const lines = envLines({ chainId: network.chainId, rpcUrl: network.rpcUrl, token: network.token, ...records });
  const done = (["distributor", "scheduler", "registries"] as const).filter((k) => records[k]).length;
  const configured = (k: DeployKind, a?: Address) =>
    a && records[k] && a.toLowerCase() === (k === "registries" ? records[k]?.identity : records[k]?.address)?.toLowerCase();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageTitle
        title="Deploy Diviso"
        subtitle="Deploy the contracts from your own wallet. Your keys never leave your wallet; this page only builds the transactions and checks the result."
      />
      {network.chainId !== AEVUM_TESTNET_ID && (
        <Notice tone="warn" title={`Local chain ${network.chainId}`}>
          This build points at a local development chain, not Aevum testnet. Use chain 44005 for the real deployment.
        </Notice>
      )}
      {!isConnected ? (
        <Notice title="Connect the wallet you'll deploy from">Use the Connect button at the top. It needs a little tQDAY for gas.</Notice>
      ) : chainId !== chain.id ? (
        <Notice tone="warn" title={`Switch your wallet to ${chain.name}`}>Use the yellow bar at the top.</Notice>
      ) : null}

      {(["distributor", "scheduler", "registries"] as const).map((k) => (
        <DeployCard key={`${k}-${records[k]?.tx ?? "new"}-${loaded}`} kind={k} record={records[k]} onSaved={(r) => save(k, r)} />
      ))}

      <LoadFromHash
        onFound={(r) => {
          save(r.kind, r);
          setLoaded((n) => n + 1);
        }}
      />

      <Card>
        <h2 className="text-lg font-bold">4 · Copy these lines into Vercel</h2>
        <p className="mt-1 text-sm text-muted">
          Only contracts that passed every read-back check appear here ({done}/3 so far). In Vercel: Settings → Environment Variables → paste
          the whole block into the first “Key” box (Vercel splits it into variables) → Save → then Deployments → Redeploy.
        </p>
        <pre className="mono mt-3 overflow-x-auto rounded-xl bg-stone-50 p-4 text-xs leading-6" data-testid="env-lines">
          {lines}
        </pre>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <CopyButton text={lines} label="Copy env lines" />
          {records.scheduler && (
            <span className="text-xs text-muted">
              For the keeper (GitHub → Settings → Secrets and variables → Actions → Variables):{" "}
              <code className="mono">DIVISO_SCHEDULER_ADDRESS={records.scheduler.address}</code>
            </span>
          )}
        </div>
        <p className="mt-4 text-sm text-muted">
          Add <code>VITE_KEEPER_ADDRESS</code> (your keeper wallet's public address) yourself. After the registries are live, register the
          keeper on the <Link to="/agent" className="font-semibold text-wine-700 underline">Keeper page</Link>; it prints{" "}
          <code>VITE_KEEPER_AGENT_ID</code>.
        </p>
      </Card>

      <Card>
        <h2 className="font-bold">What this build is using right now</h2>
        <dl className="mt-2">
          <KV k="DivisoDistributor">
            {cfg.contracts ? <AddressLink address={cfg.contracts.distributor} /> : <span className="text-muted">not set</span>}{" "}
            {configured("distributor", cfg.contracts?.distributor) && <Badge tone="green">matches</Badge>}
          </KV>
          <KV k="DivisoScheduler">
            {cfg.contracts ? <AddressLink address={cfg.contracts.scheduler} /> : <span className="text-muted">not set</span>}{" "}
            {configured("scheduler", cfg.contracts?.scheduler) && <Badge tone="green">matches</Badge>}
          </KV>
          <KV k="ERC-8004 Identity">
            {cfg.erc8004 ? <AddressLink address={cfg.erc8004.identity} /> : <span className="text-muted">not set</span>}{" "}
            {configured("registries", cfg.erc8004?.identity) && <Badge tone="green">matches</Badge>}
          </KV>
          <KV k="Keeper agent id">{cfg.erc8004?.keeperAgentId?.toString() ?? <span className="text-muted">not set</span>}</KV>
        </dl>
      </Card>
    </div>
  );
}
