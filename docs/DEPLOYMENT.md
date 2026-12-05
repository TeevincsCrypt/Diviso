# Deploying Diviso to QDay Aevum testnet: click by click

This guide assumes no prior experience. Follow it top to bottom: about 45 minutes the first time.

**Rules this guide follows**

- Everything is on **Aevum testnet (chain 44005)** with free test tokens. Nothing here costs real money.
- **You** sign every transaction in your own wallet. Nobody, Claude included, ever needs your private key in a chat.
  The only place a private key goes is a GitHub **secret** for the keeper (Part G), typed by you.
- Contracts are deployed from the app's **/deploy page**, not from the command line.

**What you'll have at the end:** the Diviso website on Vercel, the two Diviso contracts and the ERC-8004
registries on Aevum testnet, the Diviso Keeper registered as an ERC-8004 agent and running on GitHub Actions, and
real proof transactions for the DoraHacks submission.

---

## Part A. Wallets and test tokens (10 min)

You need **two wallet accounts**:

| Account | Used for | Needs |
|---|---|---|
| **Diviso payer** (your main account) | deploying the contracts, paying, scheduling, rating the keeper | ~0.05 tQDAY for gas + ~5 tUSD8 |
| **Diviso keeper** (a new account) | the keeper bot that releases scheduled payments | ~0.05 tQDAY for gas, no tUSD8 |

They must be different: ERC-8004 doesn't let an agent's owner rate its own agent.

### A1. Create the keeper account (MetaMask)

1. Open MetaMask and click the account name at the top.
2. Click **Add account or hardware wallet** → **Add a new Ethereum account** (wording varies by version).
3. Name it `Diviso keeper` and confirm.
4. Rename your main account `Diviso payer`, so you never mix them up: account menu → **⋮** next to the account → **Rename**.

Use a **fresh** account for the keeper. Its key will live in GitHub, so never put real funds on it.

### A2. Add Aevum testnet to the wallet

The app can do this for you: in Part D it shows a yellow **Switch to QDay Aevum Testnet** bar, and clicking it
adds the network. To add it by hand instead (MetaMask → network menu → **Add network** → **Add a network manually**):

| Field | Value |
|---|---|
| Network name | QDay Aevum Testnet |
| RPC URL | `https://rpc-test.qday.info` |
| Chain ID | `44005` |
| Currency symbol | `tQDAY` |
| Block explorer URL | `https://explorer-test.qday.info` |

### A3. Get free test tokens

1. In MetaMask, select **Diviso payer** and click the address to copy it.
2. Go to **https://faucet.qday.info**, paste the address, and request tokens. You can also join the QDay Discord
   (https://discord.gg/bYPhjmrSfK) and type `/faucet` with your address. Each claim gives 1 tQDAY + 5 tUSD8.
3. Do the same for the **Diviso keeper** address (it only needs the tQDAY).
4. Check: in MetaMask on QDay Aevum Testnet, the payer shows about 1 tQDAY. To see tUSD8, click **Import tokens**
   and enter `0x456569838f1d43009A91ebA4263147Afd7233483`.

---

## Part B. Put the code on `main` and make the repository public (3 min)

All the work is on the branch `claude/new-session-3yq8p6`. Vercel deploys `main`, and GitHub only runs
scheduled workflows (the keeper) from `main`.

1. Open https://github.com/TeevincsCrypt/Diviso.
2. Click **Pull requests** → **New pull request**.
3. Set **base: `main`** and **compare: `claude/new-session-3yq8p6`** → **Create pull request** → **Create pull request**.
4. Wait for the green checks, then click **Merge pull request** → **Confirm merge**.
5. DoraHacks needs a public repository: **Settings** (repo) → **General** → scroll to **Danger Zone** →
   **Change visibility** → **Make public**, and confirm.

---

## Part C. First Vercel deployment (5 min)

This first deployment only knows the network. That's enough to open the /deploy page.

1. Go to https://vercel.com and **Sign up / Log in with GitHub**.
2. Click **Add New…** → **Project**.
3. Find **Diviso** in the list and click **Import**. If it isn't listed, click **Adjust GitHub App Permissions**,
   give Vercel access to the Diviso repository, and come back.
4. On **Configure Project**:
   - **Root Directory**: click **Edit**, choose the **`app`** folder, and click **Continue**. *(This matters: the
     website lives in `app/`.)*
   - **Framework Preset**: should say **Vite** on its own. Leave the build settings alone; `app/vercel.json` sets them.
   - Open **Environment Variables** and paste this whole block into the first **Key** box. Vercel splits it into
     three variables:
     ```
     VITE_CHAIN_ID=44005
     VITE_RPC_URL=https://rpc-test.qday.info
     VITE_TOKEN_ADDRESS=0x456569838f1d43009A91ebA4263147Afd7233483
     ```
5. Click **Deploy** and wait for the confetti (1–2 minutes), then **Continue to Dashboard**.
6. Click **Visit**. You should see the Diviso home page. Write down the address, e.g. `https://diviso-xyz.vercel.app`.

---

## Part D. Deploy the contracts from /deploy (10 min)

1. Open `https://<your-app>.vercel.app/deploy`.
2. Click **Connect Wallet** (top right) → choose your wallet → approve, using the **Diviso payer** account.
3. If a yellow bar says you're on another network, click **Switch to QDay Aevum Testnet** and approve in the wallet.
4. **Card 1 · DivisoDistributor.** Before signing, check the "What you are about to sign" box:
   - **Creation bytecode keccak256** must be
     `0x08b04be4cada931fb6b4caa4a43bc2e05df8d490e121f22ed56e6f98ef3690a7`.
   - **Constructor arg: token_** must be `0x456569838f1d43009A91ebA4263147Afd7233483`, with "tUSD8, 6 decimals
     (read from chain)" next to it.
   - **Transaction type** says Legacy (type 0), chain 44005.
   - **Gas estimate**: about 1.13M gas, about 0.0011 tQDAY; **Your gas balance** shows "enough".

   Tick **I checked the bytecode hash…** → click **Deploy DivisoDistributor**. In the wallet, check that the network
   is QDay Aevum Testnet and that it's a contract deployment, then **Confirm**.
   Wait for **Deployed & verified**. The "Read back from the chain" list should show only ✓: runtime code matches
   the compiled artifact, `token()` = tUSD8, `MAX_RECIPIENTS()` = 50.
5. **Card 2 · DivisoScheduler.** Same steps. Creation bytecode keccak256:
   `0xc69250ae50c726c9b9bb254c66d4e5169c82f77b7ccd7d3a7287dad592e94ff1`, same tUSD8 constructor argument, about
   2.26M gas.
6. **Card 3 · ERC-8004 registries.** Same steps. Creation bytecode keccak256:
   `0xe262b73b73791951f6a7a9459bad82f8cc89a441143d44f4be1a4cf41563db65`. Constructor arg `owner_` is your payer
   address. About 6.2M gas (the biggest one: it deploys five contracts in one transaction).
7. **Card 4 · Copy these lines into Vercel.** Once all three cards say "Deployed & verified", the box shows
   nine lines like this (your addresses and block numbers will differ):
   ```
   VITE_CHAIN_ID=44005
   VITE_RPC_URL=https://rpc-test.qday.info
   VITE_TOKEN_ADDRESS=0x456569838f1d43009A91ebA4263147Afd7233483
   VITE_DIVISO_DISTRIBUTOR_ADDRESS=0x…
   VITE_DIVISO_DISTRIBUTOR_DEPLOY_BLOCK=…
   VITE_DIVISO_SCHEDULER_ADDRESS=0x…
   VITE_DIVISO_SCHEDULER_DEPLOY_BLOCK=…
   VITE_ERC8004_IDENTITY=0x…
   VITE_ERC8004_REPUTATION=0x…
   ```
   Click **Copy env lines** and paste them into a note. Also note the three deployment transaction hashes (each card
   shows **Transaction**; click it to open the explorer).

**If something goes wrong:** closing the tab is fine. Results are saved in this browser, and the
**Already deployed? Load it from the transaction hash** box rebuilds a card from its deployment transaction.
Don't deploy the same contract twice: it works, but you'd have two copies.

---

## Part E. Give Vercel the addresses (5 min)

1. Vercel → your project → **Settings** → **Environment Variables**.
2. The first three lines are already there. Paste the remaining lines (from `VITE_DIVISO_DISTRIBUTOR_ADDRESS`
   down) into the first **Key** box → **Save**.
3. Add one more variable: **Key** `VITE_KEEPER_ADDRESS`, **Value** = the **Diviso keeper** account's address
   (MetaMask → keeper account → copy address). This is the public address, not the key.
4. **Deployments** tab → the top deployment → **⋯** → **Redeploy** → **Redeploy**. Wait until it's **Ready**.
5. Open `/deploy` again. Under **What this build is using right now**, the three addresses show **matches**.

---

## Part F. Register the Diviso Keeper as an ERC-8004 agent (5 min)

1. In MetaMask, switch to the **Diviso keeper** account.
2. Open `https://<your-app>.vercel.app/agent`. Connect if asked (as the keeper).
3. In **Register the Diviso Keeper**, check:
   - **agentURI** ends in `/agents/diviso-keeper.json` and shows **reachable**;
   - **Connected wallet** = **VITE_KEEPER_ADDRESS** (no yellow warning).
4. Click **Register agent** → confirm in the wallet → wait.
5. A green box says **Registered as agent #N** and shows a line like `VITE_KEEPER_AGENT_ID=0`. Click **Copy**, and
   save the transaction hash shown next to it.
6. Vercel → **Settings** → **Environment Variables** → add `VITE_KEEPER_AGENT_ID` with that number → **Save** →
   **Deployments** → **Redeploy**.
7. Switch MetaMask back to **Diviso payer**.

After the redeploy, `/agent` shows the keeper's identity, and `/agents/diviso-keeper.json` contains the
`registrations` entry pointing to your Identity Registry.

---

## Part G. Turn on the keeper (GitHub Actions) (5 min)

The keeper is a GitHub Actions job (`.github/workflows/keeper.yml`) that runs every 5 minutes. It needs the keeper
wallet's private key as a **GitHub secret**: encrypted, never shown again, never printed in logs.

1. **Copy the keeper's private key from MetaMask.** Select the **Diviso keeper** account → **⋮** → **Account
   details** → **Show private key** (or **Private keys**) → enter your MetaMask password → hold to reveal → copy.
   Paste it **only** into GitHub in the next step. Not into chat, email, or a file in the repo.
2. GitHub → **Diviso** repo → **Settings** → **Secrets and variables** → **Actions**.
3. **Secrets** tab → **New repository secret** → Name `KEEPER_PRIVATE_KEY` → Secret: paste → **Add secret**.
   (With or without `0x` both work.)
4. **Variables** tab → **New repository variable** → Name `DIVISO_SCHEDULER_ADDRESS` → Value: your
   `VITE_DIVISO_SCHEDULER_ADDRESS` → **Add variable**.
5. **Actions** tab (top of the repo). If GitHub asks, click **I understand my workflows, go ahead and enable them**.
6. Click **keeper** (left) → **Run workflow** → tick **Only report what is due** → **Run workflow**. Open the run
   after ~30 s: it should be green and say `… · wallet 0x<keeper> · DRY RUN` and `0 schedule(s), 0 with a payment due.`

From now on it runs by itself. **GitHub's 5-minute schedule is best effort:** runs often start 10–20 minutes
late, and scheduled workflows pause after 60 days without activity in the repo. That's why anyone can also press
**Pay now** on a due payment, and why `docs/KEEPER.md` describes an optional cron-job.org trigger.

---

## Part H. Make the proof transactions (15 min)

Use small amounts: the faucet gives 5 tUSD8 per claim. You need 3 recipient addresses. Your keeper address, another
MetaMask account or a friend's address all work. You can't pay the token or the Diviso contracts themselves.

**(a + b) Pay now: 3 recipients with a permit signature**
1. As **Diviso payer**, open `/create`.
2. Name `Demo payroll`, Total amount `1.5`.
3. Fill three recipients with 50, 30 and 20 (%). Each row shows its exact amount (0.75 / 0.45 / 0.3 tUSD8).
4. **Review** → check the table → **Sign + 1 transaction (permit)** is selected → tick **I checked every address…**
   → **Pay 1.5 tUSD8**.
5. The wallet first shows a **signature request** ("Permit"): spender = your DivisoDistributor, value = 1.5 tUSD8
   (shown as 1500000), no gas. **Sign**. Then it shows a transaction: **Confirm**.
6. You land on the receipt page `/d/1`: "Paid to 3 recipients in one transaction", with the transaction link.
   Save the hash.

**(c) A schedule released by the Diviso Keeper**
1. `/create` → **Schedule** tab. Name `Demo weekly`, Amount per payment `0.5`, two recipients (60 / 40).
2. **First payment**: about **10 minutes from now** (it's your local time; the page shows your time zone).
   **Repeat**: Weekly. **Number of payments**: 2. The page shows the deposit: 1 tUSD8.
3. **Review** → tick → **Deposit 1 tUSD8 and schedule** → sign the permit → confirm. You land on `/s/1`.
4. Wait until the first payment time passes. The keeper releases it on its next run. To see it right away:
   GitHub → **Actions** → **keeper** → **Run workflow** (leave dry run **unticked**) → **Run workflow**. The run log says
   `Executed schedule #1: tx 0x… (block …)`.
5. Refresh `/s/1`: payment 1 shows **Paid … by 0x… [Diviso Keeper · ERC-8004 agent #N]** with the transaction link.
   Save that hash. (Payment 2 goes out a week later the same way, or cancel the schedule to get it back.)

**(d) Rate the keeper (ERC-8004 reputation)**
1. Still on `/s/1` as **Diviso payer**: in **Rate the Diviso Keeper**, pick 5 stars → **Submit 5/5** → confirm.
2. "Thanks, rating recorded" shows the transaction. Save the hash. `/agent` now shows the rating.

**Then:** send me the hashes (deploy ×3, register, pay, schedule create, keeper execute, rating). Hashes are public,
so they're safe to share. I'll check each one read-only on Aevum and fill in [TESTNET_PROOF.md](TESTNET_PROOF.md).
You can also check them yourself: GitHub → **Actions** → **verify-txs** → **Run workflow** → paste the hashes.

---

## Optional

- **Mobile wallets:** create a free project at https://cloud.reown.com (WalletConnect), add its id as
  `VITE_WC_PROJECT_ID` in Vercel, and redeploy. Browser-extension wallets work without it.
- **Custom domain:** Vercel → Settings → Domains. If you add one, set `VITE_SITE_URL=https://your.domain` and
  redeploy, so the agent registration file uses it.

## Troubleshooting

| You see | Do this |
|---|---|
| "Diviso isn't configured yet" | A network variable is missing or mistyped. Fix it in Vercel and redeploy. |
| "The Diviso contracts aren't set up yet" on Pay | Part E isn't done, or you didn't redeploy after adding the variables. |
| "Not enough tQDAY for gas" | Faucet again (Part A3), for the account that's sending. |
| The wallet says the network has the same RPC as another one | You already added Aevum under another name. Use that one, or remove the duplicate in the wallet's network settings. |
| Register agent button is greyed out | Connect as the keeper account, and set `VITE_KEEPER_ADDRESS` to that same address. |
| Keeper run is red: "No DivisoScheduler bytecode" | `DIVISO_SCHEDULER_ADDRESS` (GitHub variable) is wrong. |
| Keeper run is red: "KEEPER_PRIVATE_KEY is not set" | Add the secret (Part G3). The name must match exactly. |
| A scheduled payment isn't released | GitHub may be running late. Run the keeper workflow by hand, or press **Pay now** on the schedule page. |
