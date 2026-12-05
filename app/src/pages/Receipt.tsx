import { useState } from "react";
import { useParams } from "react-router-dom";
import { useContracts } from "../hooks/useDiviso";
import { useRead } from "../hooks/useReads";
import { getDistribution } from "../lib/views";
import { formatDateTime, formatToken } from "../lib/format";
import { Logo } from "../components/Logo";
import { labelFor, loadBook } from "../lib/storage";
import { AddressLink, Amount, AsyncView, BlockLink, Button, Card, KV, Notice, PageTitle, TxLink } from "../components/ui";

export function Receipt() {
  const { id } = useParams();
  const { distributor } = useContracts();
  const valid = !!id && /^\d+$/.test(id) && id !== "0";
  const q = useRead(["distribution", distributor, id], (c) => getDistribution(c, distributor, BigInt(id!)), { enabled: valid });
  const [shared, setShared] = useState<string>();
  const book = loadBook();

  if (!valid) return <Notice tone="error" title="Not a payout number">Receipt links look like /d/12.</Notice>;

  const share = async () => {
    const url = window.location.origin + `/d/${id}`;
    try {
      if (navigator.share) await navigator.share({ title: `Diviso payout #${id}`, url });
      else {
        await navigator.clipboard.writeText(url);
        setShared("Link copied.");
      }
    } catch {
      /* user closed the share sheet */
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <AsyncView q={q} what={`payout #${id}`}>
        {(d) => (
          <>
            <PageTitle
              title={d.name}
              subtitle={`Payout #${d.id.toString()} · ${formatDateTime(d.timestamp)}`}
              right={
                <div className="flex items-center gap-2">
                  <Button variant="secondary" onClick={() => void share()}>
                    Share receipt
                  </Button>
                  {shared && <span className="text-xs text-muted">{shared}</span>}
                </div>
              }
            />
            <div className="card overflow-hidden">
              <div className="band relative overflow-hidden px-6 pt-6 pb-8 text-white sm:px-8">
                <div className="flex items-center justify-between gap-3">
                  <Logo size={34} light />
                  <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">Paid ✓</span>
                </div>
                <p className="mt-5 text-sm text-wine-100">✓ Paid to {d.recipients.length} recipients in one transaction</p>
                <p className="font-display text-4xl font-extrabold tracking-tight tabular-nums">
                  {formatToken(d.totalAmount)} <span className="text-lg font-semibold text-wine-200">tUSD8</span>
                </p>
                <p aria-hidden className="pointer-events-none absolute -right-2 -bottom-8 font-display text-8xl leading-none font-extrabold tracking-[-0.06em] text-white/10 select-none">
                  DIVISO
                </p>
              </div>
              <dl className="px-6 py-4 sm:px-8">
                <KV k="Paid by">
                  <AddressLink address={d.payer} />
                </KV>
                <KV k="Transaction">{d.tx ? <TxLink hash={d.tx} /> : "—"}</KV>
                <KV k="Block">
                  <BlockLink block={d.blockNumber} />
                </KV>
              </dl>
            </div>
            <Card className="mt-6">
              <h2 className="font-bold">Recipients</h2>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-muted">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Recipient</th>
                      <th className="py-2 pr-3 text-right font-medium">Share</th>
                      <th className="py-2 text-right font-medium">Received</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.recipients.map((r, i) => (
                      <tr key={r} className="border-t border-line">
                        <td className="py-2 pr-3">
                          <AddressLink address={r} />
                          {labelFor(book, r) && <span className="ml-2 text-muted">{labelFor(book, r)}</span>}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">{(d.bps[i] / 100).toFixed(2)}%</td>
                        <td className="py-2 text-right">
                          <Amount value={d.amounts[i]} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs text-muted">
                Read from the DivisoDistributor contract and its Distributed event. Anyone can check this on the explorer.
              </p>
            </Card>
          </>
        )}
      </AsyncView>
    </div>
  );
}
