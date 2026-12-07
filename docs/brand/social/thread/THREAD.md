# Diviso launch thread (7 posts)

One image per post: `diviso-thread-N.png` goes with post N. Post 7's image is the "End of thread" card.

Images are rendered from `thread.html` with `render.cjs` (Playwright). Every number and tx hash is from Aevum testnet; see [TESTNET_PROOF.md](../../../TESTNET_PROOF.md).

## Post 1/7 · image `diviso-thread-1.png`

```
Paying a team onchain usually means one transfer per person. More fees, more clicks, more chances to get it wrong.

Meet Diviso: pay everyone, in one move.

Live now on QDay Aevum testnet. Here's how it works 🧵
```

## Post 2/7 · image `diviso-thread-2.png`

```
Pay now: add up to 50 wallets, set each person's share, and Diviso shows the exact amount everyone gets before you sign.

One atomic transaction: everyone gets paid, or nobody does.

And you approve the exact total. Never an unlimited allowance.
```

## Post 3/7 · image `diviso-thread-3.png`

```
It's real, and you can check it.

We paid "December Salary": 1 tUSD8 split between 4 people, 0.25 each, in a single transaction.

Every payout gets a shareable receipt, and it's all on the Aevum explorer 👇
https://explorer-test.qday.info/tx/0xbba328cb0496346bcdb118758255e19a0bb6731a8718058d9ea0ecc0647d41b5
```

## Post 4/7 · image `diviso-thread-4.png`

```
Payroll that pays itself.

Schedule up to 24 payments: deposit once, pick the dates, done.

The deposit sits in the Diviso Scheduler contract and can only ever go to the people you chose. Changed your mind? Cancel any time and get the unpaid part back.
```

## Post 5/7 · image `diviso-thread-5.png`

```
So who presses "pay" on payday? The Diviso Keeper 🤖

It's an ERC-8004 agent on Aevum. Our test payment was due at 12:24:00 UTC. The keeper released it at 12:24:16.

Nobody clicked anything. And it has no special powers: anyone can release a due payment.
```

## Post 6/7 · image `diviso-thread-6.png`

```
Built to be trusted with payroll:

• No owner, no admin keys, no fees, not upgradeable
• Exact-amount approvals only
• The keeper can't send funds anywhere else
• Its record and ratings live onchain (ERC-8004)
• Open source, MIT
```

## Post 7/7 · image `diviso-thread-7.png`

```
That's Diviso. Pay everyone, in one move.

Try it free on QDay Aevum testnet (grab test tokens at faucet.qday.info):
https://usediviso.vercel.app

Testnet today, mainnet next. Follow along, and tell us what you'd pay with it 👇
```
