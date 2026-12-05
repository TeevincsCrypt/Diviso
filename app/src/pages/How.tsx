import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useDiviso } from "../hooks/useDiviso";
import { AddressLink, Card, KV, PageTitle } from "../components/ui";

function Q({ q, children }: { q: string; children: ReactNode }) {
  return (
    <details className="group border-b border-line py-4 last:border-0">
      <summary className="cursor-pointer list-none font-semibold text-ink group-open:text-wine-700">{q}</summary>
      <div className="mt-2 space-y-2 text-sm text-muted">{children}</div>
    </details>
  );
}

export function How() {
  const { cfg, chain, network } = useDiviso();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageTitle title="How Diviso works" subtitle="Plain answers. Everything below is enforced by the contracts, not by this website." />
      <Card>
        <Q q="What happens when I press Pay?">
          <p>
            You sign one permit (a free signature that lets the Diviso contract move <b>exactly</b> the total, for 20 minutes) and send one transaction. The
            DivisoDistributor contract moves tUSD8 from your wallet straight to each recipient, in the same transaction. If any single transfer fails, the whole
            payment is cancelled and nobody is paid.
          </p>
          <p>If your wallet can't sign permits, choose “Approve + pay”: it approves the exact total, then pays.</p>
        </Q>
        <Q q="How are amounts rounded?">
          <p>
            Each share is <code>total × share ÷ 100%</code>, rounded down to tUSD8's 6 decimals. Whatever is left from rounding goes to the last recipient, so
            the amounts always add up to exactly the total. The website uses the same math as the contract and shows every amount before you sign.
          </p>
        </Q>
        <Q q="How do scheduled payments work?">
          <p>
            You deposit all payments at once (e.g. 3 × 1,000 tUSD8). The DivisoScheduler contract holds the deposit and releases one payment at a time when it's
            due, straight to the recipients you chose.
          </p>
          <p>
            <b>“Due” means on or after the time you picked, not exactly at it.</b> Blockchains can't wake themselves up: someone has to send a transaction. The
            Diviso Keeper checks every 5 minutes (GitHub's scheduler can run later than that). Anyone, including you or a recipient, can release a due payment
            with the “Pay now” button. If several payments were missed, each one can be released, one per transaction.
          </p>
        </Q>
        <Q q="Can I stop a schedule?">
          <p>
            Yes. Cancel refunds every unpaid payment to your wallet immediately. If a payment is already due when you cancel, someone may release it first; in
            that case that payment goes out and you get the rest back. Due means owed.
          </p>
        </Q>
        <Q q="What is the Diviso Keeper? Can it take my money?">
          <p>
            It's a small program that runs on GitHub Actions with its own wallet. It has an <Link className="text-wine-700 underline" to="/agent">ERC-8004 identity</Link>{" "}
            on Aevum (an NFT that says who it is and where its code lives) and an on-chain reputation that payers add to.
          </p>
          <p>
            It can't take anything: <code>execute</code> is open to everyone, pays only the schedule's recipients, only when due, only one payment per call. A
            stolen keeper key could at worst release a payment that is already due (which anyone can do) and spend the keeper's own gas.
          </p>
        </Q>
        <Q q="What does it cost?">
          <p>
            Diviso takes no fee. You pay the network's gas in tQDAY (Aevum's test coin). A 3-person split uses about 0.26M gas, about 0.00026 tQDAY at 1 gwei.
          </p>
        </Q>
        <Q q="Is this real money?">
          <p>
            No. This build runs only on QDay Aevum <b>testnet</b> with test tokens (tUSD8, tQDAY) that have no value. Get them free at faucet.qday.info or with
            <code> /faucet</code> in the QDay Discord.
          </p>
        </Q>
        <Q q="What are the limits?">
          <p>
            1–50 recipients, 1–24 payments per schedule, a name of 1–64 bytes. No duplicates, no zero address, and the token or Diviso contracts can't be
            recipients. A blocklisted tUSD8 address makes the whole payment fail (tUSD8 is a USDC-style token).
          </p>
        </Q>
      </Card>
      <Card>
        <h2 className="font-bold">Contracts this site uses</h2>
        <dl className="mt-2">
          <KV k="Network">
            {chain.name} (chain {chain.id})
          </KV>
          <KV k="tUSD8">
            <AddressLink address={network.token} />
          </KV>
          <KV k="DivisoDistributor">{cfg.contracts ? <AddressLink address={cfg.contracts.distributor} /> : "not configured"}</KV>
          <KV k="DivisoScheduler">{cfg.contracts ? <AddressLink address={cfg.contracts.scheduler} /> : "not configured"}</KV>
          <KV k="ERC-8004 Identity">{cfg.erc8004 ? <AddressLink address={cfg.erc8004.identity} /> : "not configured"}</KV>
          <KV k="ERC-8004 Reputation">{cfg.erc8004 ? <AddressLink address={cfg.erc8004.reputation} /> : "not configured"}</KV>
          <KV k="Source code">
            <a className="text-wine-700 underline" href={cfg.optional.repoUrl} target="_blank" rel="noreferrer">
              {cfg.optional.repoUrl.replace("https://", "")}
            </a>
          </KV>
        </dl>
      </Card>
    </div>
  );
}
