import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAccount, useWalletClient } from "wagmi";
import { formatEther, parseEventLogs, type Address, type TransactionReceipt } from "viem";
import { DivisoDistributor, DivisoScheduler } from "../generated/contracts";
import { useContracts, useDiviso } from "../hooks/useDiviso";
import { useTx } from "../hooks/useTx";
import { emptyRow, validateSplit, type EditorState, type ValidSplit } from "../lib/allocation";
import { checkDueTimes, dueDates, fromDatetimeLocalValue, localTimeZone, MAX_PAYMENTS, REPEAT_LABEL, toDatetimeLocalValue, type Repeat } from "../lib/schedule";
import { erc20Abi, findPermitDomain, signPermit, type PermitDomain } from "../lib/token";
import { explain } from "../lib/errors";
import { formatDateTime, formatToken } from "../lib/format";
import { SplitEditor } from "../components/SplitEditor";
import { TxStatus } from "../components/TxStatus";
import { AddressLink, Amount, Badge, Button, Card, Field, KV, Notice, PageTitle, Spinner, inputCls } from "../components/ui";
import { cx } from "../lib/cx";

type Mode = "now" | "schedule";
type Method = "permit" | "approve";

const MAX_UINT96 = (1n << 96n) - 1n;

/** Rough gas from the Foundry gas tests, used only before an allowance exists (estimateGas would revert then). */
function approxGas(mode: Mode, recipients: number, payments: number): bigint {
  return mode === "now" ? 141_000n + 40_400n * BigInt(recipients) : 264_000n + 36_300n * BigInt(recipients) + 5_500n * BigInt(payments);
}

interface Review {
  split: ValidSplit;
  spender: Address;
  /** What leaves the wallet now: the total, or the whole schedule deposit. */
  pull: bigint;
  dueTimes: bigint[];
  balance: bigint;
  allowance: bigint;
  gasBalance: bigint;
  permit?: PermitDomain;
  gas: bigint;
  gasExact: boolean;
  gasPrice: bigint;
}

function defaultStart(): string {
  const d = new Date(Date.now() + 15 * 60_000);
  d.setSeconds(0, 0);
  return toDatetimeLocalValue(d);
}

export function Create() {
  const { chain, client, network } = useDiviso();
  const contracts = useContracts();
  const { address, chainId } = useAccount();
  const { data: wallet } = useWalletClient({ chainId: chain.id });
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const mode: Mode = params.get("mode") === "schedule" ? "schedule" : "now";

  const [form, setForm] = useState<EditorState>({ name: "", amount: "", rows: [emptyRow(), emptyRow(), emptyRow()] });
  const [start, setStart] = useState(defaultStart);
  const [repeat, setRepeat] = useState<Repeat>("monthly");
  const [count, setCount] = useState("3");
  const [showIssues, setShowIssues] = useState(false);
  const [review, setReview] = useState<Review>();
  const [reviewErr, setReviewErr] = useState<string>();
  const [loadingReview, setLoadingReview] = useState(false);
  const [agree, setAgree] = useState(false);
  const [method, setMethod] = useState<Method>("permit");
  const [signErr, setSignErr] = useState<string>();
  const [signing, setSigning] = useState(false);
  const approveTx = useTx();
  const payTx = useTx();

  const spender = mode === "now" ? contracts.distributor : contracts.scheduler;
  const forbidden = useMemo(
    () => [
      { address: network.token, reason: "That's the tUSD8 token contract; it can't receive." },
      { address: contracts.distributor, reason: "That's the Diviso contract; it can't receive." },
      { address: contracts.scheduler, reason: "That's the Diviso scheduler; it can't receive." },
    ],
    [network.token, contracts],
  );
  const result = validateSplit(form.name, form.rows, form.amount, forbidden);

  const n = repeat === "once" ? 1 : Math.floor(Number(count));
  const countOk = Number.isInteger(n) && n >= 1 && n <= MAX_PAYMENTS;
  const startDate = fromDatetimeLocalValue(start);
  const dates = startDate && countOk ? dueDates(startDate, repeat, n) : [];
  const localCheck = mode === "schedule" ? checkDueTimes(dates, BigInt(Math.floor(Date.now() / 1000))) : { ok: true as const, dueTimes: [] };

  // Leaving review if the form changes.
  useEffect(() => {
    setReview(undefined);
    setAgree(false);
  }, [form, start, repeat, count, mode]);

  const goReview = async () => {
    setShowIssues(true);
    setReviewErr(undefined);
    // Rows left completely blank are ignored rather than reported as errors.
    const rows = form.rows.filter((r) => r.address.trim() || r.percent.trim() || r.label?.trim());
    if (rows.length > 0 && rows.length !== form.rows.length) setForm({ ...form, rows });
    const checked = validateSplit(form.name, rows.length ? rows : form.rows, form.amount, forbidden);
    if (!checked.ok || (mode === "schedule" && (!countOk || !localCheck.ok))) return;
    if (!address) return setReviewErr("Connect your wallet first (top right).");
    const split = checked.value;
    if (mode === "schedule" && split.total > MAX_UINT96) return setReviewErr("Amount per payment is too large.");
    setLoadingReview(true);
    try {
      const block = await client.getBlock();
      let dueTimes: bigint[] = [];
      if (mode === "schedule") {
        const c = checkDueTimes(dates, block.timestamp);
        if (!c.ok) throw new Error(c.message);
        dueTimes = c.dueTimes;
      }
      const pull = mode === "now" ? split.total : split.total * BigInt(dueTimes.length);
      const [balance, allowance, gasBalance, permit, gasPrice] = await Promise.all([
        client.readContract({ address: network.token, abi: erc20Abi, functionName: "balanceOf", args: [address] }),
        client.readContract({ address: network.token, abi: erc20Abi, functionName: "allowance", args: [address, spender] }),
        client.getBalance({ address }),
        findPermitDomain(client, network.token, chain.id),
        client.getGasPrice(),
      ]);
      let gas = approxGas(mode, split.recipients.length, dueTimes.length);
      let gasExact = false;
      if (allowance >= pull && balance >= pull) {
        try {
          gas =
            mode === "now"
              ? await client.estimateContractGas({
                  address: contracts.distributor,
                  abi: DivisoDistributor.abi,
                  functionName: "distribute",
                  args: [split.name, split.recipients, split.bps, split.total],
                  account: address,
                })
              : await client.estimateContractGas({
                  address: contracts.scheduler,
                  abi: DivisoScheduler.abi,
                  functionName: "createSchedule",
                  args: [split.name, split.recipients, split.bps, split.total, dueTimes],
                  account: address,
                });
          gasExact = true;
        } catch {
          /* keep the approximation */
        }
      }
      setMethod(permit ? "permit" : "approve");
      setReview({ split, spender, pull, dueTimes, balance, allowance, gasBalance, permit, gas, gasExact, gasPrice });
    } catch (e) {
      setReviewErr(explain(e));
    } finally {
      setLoadingReview(false);
    }
  };

  const onDone = (receipt: TransactionReceipt | undefined) => {
    if (!receipt || receipt.status !== "success") return;
    if (mode === "now") {
      const [ev] = parseEventLogs({ abi: DivisoDistributor.abi, logs: receipt.logs, eventName: "Distributed" });
      if (ev) navigate(`/d/${ev.args.id}?tx=${receipt.transactionHash}`);
    } else {
      const [ev] = parseEventLogs({ abi: DivisoScheduler.abi, logs: receipt.logs, eventName: "ScheduleCreated" });
      if (ev) navigate(`/s/${ev.args.id}?tx=${receipt.transactionHash}`);
    }
  };

  const pay = async () => {
    if (!review || !address || !wallet) return;
    const { split, dueTimes, pull } = review;
    setSignErr(undefined);
    if (method === "permit" && review.permit) {
      setSigning(true);
      let sig;
      try {
        sig = await signPermit(client, wallet, address, spender, pull, review.permit);
      } catch (e) {
        setSignErr(explain(e));
        return;
      } finally {
        setSigning(false);
      }
      const receipt =
        mode === "now"
          ? await payTx.send({
              address: contracts.distributor,
              abi: DivisoDistributor.abi,
              functionName: "distributeWithPermit",
              args: [split.name, split.recipients, split.bps, split.total, sig.deadline, sig.v, sig.r, sig.s],
            })
          : await payTx.send({
              address: contracts.scheduler,
              abi: DivisoScheduler.abi,
              functionName: "createScheduleWithPermit",
              args: [split.name, split.recipients, split.bps, split.total, dueTimes, sig],
            });
      return onDone(receipt);
    }
    // approve EXACTLY what is needed (never unlimited), then pay
    const allowance = await client.readContract({ address: network.token, abi: erc20Abi, functionName: "allowance", args: [address, spender] });
    if (allowance < pull) {
      const r = await approveTx.send({ address: network.token, abi: erc20Abi, functionName: "approve", args: [spender, pull] });
      if (!r || r.status !== "success") return;
    }
    const receipt =
      mode === "now"
        ? await payTx.send({
            address: contracts.distributor,
            abi: DivisoDistributor.abi,
            functionName: "distribute",
            args: [split.name, split.recipients, split.bps, split.total],
          })
        : await payTx.send({
            address: contracts.scheduler,
            abi: DivisoScheduler.abi,
            functionName: "createSchedule",
            args: [split.name, split.recipients, split.bps, split.total, dueTimes],
          });
    onDone(receipt);
  };

  const issues = showIssues && !result.ok ? result.issues : [];
  const working = signing || ["simulating", "signing", "pending"].includes(approveTx.state.phase) || ["simulating", "signing", "pending"].includes(payTx.state.phase);
  const wrongChain = !!address && chainId !== chain.id;

  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle
        title={mode === "now" ? "Pay everyone now" : "Schedule a payment"}
        subtitle={
          mode === "now"
            ? "One transaction pays every recipient their exact share in tUSD8."
            : "Deposit once. Each payment is released when it's due by the Diviso Keeper, or by anyone."
        }
      />
      <div className="mb-6 inline-flex rounded-full border border-line bg-white p-1" role="tablist">
        {(["now", "schedule"] as const).map((m) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            disabled={working}
            onClick={() => setParams(m === "schedule" ? { mode: "schedule" } : {})}
            className={cx("rounded-full px-4 py-1.5 text-sm font-semibold", mode === m ? "bg-wine-700 text-cream" : "text-muted")}
          >
            {m === "now" ? "Pay now" : "Schedule"}
          </button>
        ))}
      </div>

      <Card>
        <SplitEditor
          value={form}
          onChange={setForm}
          issues={issues}
          amountLabel={mode === "now" ? "Total amount" : "Amount per payment"}
          amountHint={mode === "now" ? "Split between everyone below." : "Each payment is split between everyone below."}
        />
        {mode === "schedule" && (
          <div className="mt-6 border-t border-line pt-5">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="First payment" hint={`Your time zone: ${localTimeZone()}`}>
                <input type="datetime-local" className={inputCls} value={start} onChange={(e) => setStart(e.target.value)} />
              </Field>
              <Field label="Repeat">
                <select className={inputCls} value={repeat} onChange={(e) => setRepeat(e.target.value as Repeat)}>
                  {(Object.keys(REPEAT_LABEL) as Repeat[]).map((r) => (
                    <option key={r} value={r}>
                      {REPEAT_LABEL[r]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Number of payments" hint={`1 to ${MAX_PAYMENTS}`} error={!countOk && repeat !== "once" ? `Choose 1 to ${MAX_PAYMENTS}.` : undefined}>
                <input
                  className={inputCls}
                  type="number"
                  min={1}
                  max={MAX_PAYMENTS}
                  value={repeat === "once" ? "1" : count}
                  disabled={repeat === "once"}
                  onChange={(e) => setCount(e.target.value)}
                />
              </Field>
            </div>
            {showIssues && !localCheck.ok && <p className="mt-2 text-sm text-red-700">{localCheck.message}</p>}
            {dates.length > 0 && (
              <div className="mt-4 rounded-xl bg-stone-50 p-3 text-sm">
                <p className="font-semibold">Payment dates</p>
                <ol className="mt-1 grid gap-x-6 sm:grid-cols-2">
                  {dates.map((d, i) => (
                    <li key={i} className="tabular-nums text-muted">
                      {i + 1}. {formatDateTime(Math.floor(d.getTime() / 1000))}
                    </li>
                  ))}
                </ol>
                {result.ok && (
                  <p className="mt-2">
                    Deposit now: <b>{formatToken(result.value.total * BigInt(dates.length))} tUSD8</b> ({dates.length} ×{" "}
                    {formatToken(result.value.total)}). Cancel any time to get the unpaid part back.
                  </p>
                )}
                <p className="mt-2 text-xs text-muted">
                  “Due” means on or after this time, not exactly at it. The keeper checks every few minutes; GitHub's scheduler can run later
                  than asked, and anyone can press “Pay now” once a payment is due.
                </p>
              </div>
            )}
          </div>
        )}
        {!review && (
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button onClick={() => void goReview()} busy={loadingReview} disabled={wrongChain}>
              Review
            </Button>
            {wrongChain && <span className="text-sm text-amber-800">Switch your wallet to {chain.name} first.</span>}
            {reviewErr && <span className="text-sm text-red-700">{reviewErr}</span>}
            {showIssues && !result.ok && <span className="text-sm text-red-700">Fix the highlighted fields.</span>}
          </div>
        )}
      </Card>

      {review && (
        <Card className="mt-6">
          <h2 className="text-lg font-bold">Review</h2>
          <p className="mt-1 text-sm text-muted">Check every address. Payments on Aevum can't be reversed.</p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted">
                <tr>
                  <th className="py-2 pr-3 font-medium">#</th>
                  <th className="py-2 pr-3 font-medium">Recipient</th>
                  <th className="py-2 pr-3 text-right font-medium">Share</th>
                  <th className="py-2 text-right font-medium">{mode === "now" ? "Gets" : "Gets each time"}</th>
                </tr>
              </thead>
              <tbody>
                {review.split.recipients.map((r, i) => (
                  <tr key={r} className="border-t border-line">
                    <td className="py-2 pr-3 text-muted">{i + 1}</td>
                    <td className="py-2 pr-3">
                      <span className="mono text-xs break-all">{r}</span>
                      {form.rows[i]?.label && <span className="ml-2 text-muted">{form.rows[i].label}</span>}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">{(review.split.bps[i] / 100).toFixed(2)}%</td>
                    <td className="py-2 text-right">
                      <Amount value={review.split.amounts[i]} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="mt-4">
            <KV k="Name">{review.split.name}</KV>
            {mode === "schedule" && (
              <KV k="Payments">
                {review.dueTimes.length} × <Amount value={review.split.total} />, first {formatDateTime(review.dueTimes[0])}
              </KV>
            )}
            <KV k={mode === "now" ? "Total" : "Deposit (leaves your wallet now)"}>
              <Amount value={review.pull} className="font-semibold" />
            </KV>
            <KV k="Your tUSD8 balance">
              <Amount value={review.balance} />{" "}
              {review.balance < review.pull && <Badge tone="red">not enough</Badge>}
            </KV>
            <KV k="Network">
              {chain.name} (chain {chain.id})
            </KV>
            <KV k="Contract">
              <AddressLink address={review.spender} />
            </KV>
            <KV k={review.gasExact ? "Network fee (estimate)" : "Network fee (approx.)"}>
              {review.gas.toLocaleString()} gas ≈ {formatEther(review.gas * review.gasPrice)} {chain.nativeCurrency.symbol}
              {review.gasBalance < review.gas * review.gasPrice && <Badge tone="red">not enough tQDAY</Badge>}
            </KV>
          </dl>

          {review.balance < review.pull ? (
            <div className="mt-4">
              <Notice tone="error" title="Not enough tUSD8">
                You need <Amount value={review.pull} /> and have <Amount value={review.balance} />. Get test tUSD8 with <code>/faucet</code> in the
                QDay Discord or at faucet.qday.info.
              </Notice>
            </div>
          ) : (
            <>
              <fieldset className="mt-5" disabled={working}>
                <legend className="text-sm font-semibold">How to authorise the exact amount</legend>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <label className={cx("rounded-xl border p-3 text-sm", method === "permit" ? "border-wine-500 bg-wine-50" : "border-line", !review.permit && "opacity-50")}>
                    <input type="radio" className="mr-2 accent-wine-700" checked={method === "permit"} disabled={!review.permit} onChange={() => setMethod("permit")} />
                    <b>Sign + 1 transaction</b> (permit)
                    <span className="block text-xs text-muted">
                      {review.permit ? "A free signature for exactly this amount, then one transaction." : "This token's permit isn't available here."}
                    </span>
                  </label>
                  <label className={cx("rounded-xl border p-3 text-sm", method === "approve" ? "border-wine-500 bg-wine-50" : "border-line")}>
                    <input type="radio" className="mr-2 accent-wine-700" checked={method === "approve"} onChange={() => setMethod("approve")} />
                    <b>Approve + pay</b> (2 transactions)
                    <span className="block text-xs text-muted">
                      {review.allowance >= review.pull ? "Already approved: just 1 transaction." : `Approves exactly ${formatToken(review.pull)} tUSD8, never unlimited.`}
                    </span>
                  </label>
                </div>
              </fieldset>
              <label className="mt-4 flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1 accent-wine-700" checked={agree} onChange={(e) => setAgree(e.target.checked)} disabled={working} />
                <span>I checked every address and amount. I understand onchain payments can't be undone.</span>
              </label>
              <div className="mt-4 space-y-2">
                {signing && (
                  <p className="flex items-center gap-2 text-sm text-muted">
                    <Spinner /> Sign the permit in your wallet (no gas)…
                  </p>
                )}
                {signErr && <Notice tone="error">{signErr}</Notice>}
                <TxStatus state={approveTx.state} label="Approval" onRecheck={() => void approveTx.recheck()} />
                <TxStatus state={payTx.state} label={mode === "now" ? "Payment" : "Schedule"} onRecheck={() => void payTx.recheck()?.then(onDone)} />
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                <Button onClick={() => void pay()} disabled={!agree || working || wrongChain || payTx.state.phase === "success"} busy={working}>
                  {mode === "now" ? `Pay ${formatToken(review.pull)} tUSD8` : `Deposit ${formatToken(review.pull)} tUSD8 and schedule`}
                </Button>
                <Button variant="ghost" onClick={() => setReview(undefined)} disabled={working}>
                  Edit
                </Button>
              </div>
            </>
          )}
        </Card>
      )}
    </div>
  );
}
