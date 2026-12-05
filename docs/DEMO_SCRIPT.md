# Demo video script (3–5 minutes)

Record the live Vercel site on Aevum testnet (not the local fork). Have ready: the payer wallet with ~3 tUSD8,
three recipient addresses, the keeper registered, and one schedule created ~10 minutes before recording.

| Time | Show | Say |
|---|---|---|
| 0:00 | Landing page | "Paying a team in stablecoins means one transfer per person. Diviso pays everyone in one transparent transaction on QDay Aevum, now or on a schedule." |
| 0:20 | `/create`: name, 1.5 tUSD8, 3 recipients, **Even split**, then 50/30/20 | "Exact amounts update live; rounding dust goes to the last person, so totals are always exact." |
| 0:50 | Review | "Every address and amount before signing. One permit signature for exactly 1.5 tUSD8, never an unlimited approval." |
| 1:05 | Sign permit, confirm tx, receipt `/d/:id` | "One transaction, three people paid. The receipt is public." Click the explorer link. |
| 1:35 | `/create` → Schedule: weekly, 2 payments, preview dates | "Deposit once; each payment is released when due. 'Due' means on or after, and the page says so." |
| 2:00 | The schedule made earlier, `/s/:id` | "This payment was due a few minutes ago…" |
| 2:10 | GitHub Actions → keeper run log (or Run workflow) | "The Diviso Keeper checks every few minutes: right chain, right contract, what's due, simulate, send." |
| 2:30 | Refresh `/s/:id`: "Paid by Diviso Keeper · ERC-8004 agent #N" | "It's an ERC-8004 agent on Aevum. Its identity points to its code and wallet." |
| 2:50 | Rate 5 stars → tx | "Payers rate it on chain. That's its reputation: earned from real, checkable work." |
| 3:10 | `/agent`: identity, track record, reputation, registration JSON | "Anyone can see who the agent is, what it did and how it was rated." |
| 3:35 | `/how` safety answers, or the schedule's Cancel card | "The keeper can't take funds: it can only release a payment that's already due. Payers can cancel for an instant refund." |
| 3:55 | `/deploy` read-back ✓ list | "Contracts were deployed from the browser and checked byte for byte against the open-source build." |
| 4:15 | README / repo | "Open source, tested with fuzzing, invariants, fork tests on real tUSD8, and a browser E2E. Diviso: pay everyone, in one move." |
