/**
 * Builds the Diviso Keeper's ERC-8004 registration file (spec: ERC-8004 "registration-v1") from env vars at
 * build time. Served at /agents/diviso-keeper.json and /.well-known/agent-registration.json.
 *
 * Inputs (all optional; the file is still valid without them, just with fewer fields):
 *   VITE_SITE_URL or Vercel's VERCEL_PROJECT_PRODUCTION_URL   absolute URL of the app
 *   VITE_KEEPER_ADDRESS                                         the keeper wallet (agent wallet)
 *   VITE_ERC8004_IDENTITY + VITE_CHAIN_ID + VITE_KEEPER_AGENT_ID   -> "registrations" entry
 *   VITE_DIVISO_SCHEDULER_ADDRESS, VITE_REPO_URL
 */
export type Env = Record<string, string | undefined>;

export function siteUrlFrom(env: Env): string | undefined {
  const explicit = env.VITE_SITE_URL?.trim();
  if (explicit) return explicit.replace(/\/$/, "");
  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  return vercel ? `https://${vercel}` : undefined;
}

export function buildAgentRegistration(env: Env) {
  const site = siteUrlFrom(env);
  const chainId = env.VITE_CHAIN_ID?.trim() || "44005";
  const repo = env.VITE_REPO_URL?.trim() || "https://github.com/TeevincsCrypt/Diviso";
  const keeper = env.VITE_KEEPER_ADDRESS?.trim();
  const identity = env.VITE_ERC8004_IDENTITY?.trim();
  const agentId = env.VITE_KEEPER_AGENT_ID?.trim();
  const scheduler = env.VITE_DIVISO_SCHEDULER_ADDRESS?.trim();

  const services: Record<string, unknown>[] = [];
  if (site) services.push({ name: "web", endpoint: `${site}/agent` });
  services.push({
    name: "keeper",
    endpoint: `${repo}/actions/workflows/keeper.yml`,
    description: "GitHub Actions job: every run reads DivisoScheduler.isDue for all schedules and calls execute(id) for each due payment.",
  });
  if (keeper) services.push({ name: "agentWallet", endpoint: `eip155:${chainId}:${keeper}` });
  if (scheduler) services.push({ name: "DivisoScheduler", endpoint: `eip155:${chainId}:${scheduler}` });
  services.push({ name: "source", endpoint: repo });

  return {
    type: "https://eips.ethereum.org/EIPS/eip-8004#registration-v1",
    name: "Diviso Keeper",
    description:
      "Diviso Keeper releases scheduled tUSD8 split payments on QDay Aevum testnet. It calls the permissionless " +
      "DivisoScheduler.execute(id) when a payment is due, so payroll and bills go out without anyone clicking. It never " +
      "holds funds: payments go from the escrow straight to each recipient. Payers can rate it after each payment.",
    image: site ? `${site}/diviso-keeper.svg` : "",
    services,
    x402Support: false,
    active: true,
    registrations:
      identity && /^\d+$/.test(agentId ?? "")
        ? [{ agentId: Number(agentId), agentRegistry: `eip155:${chainId}:${identity}` }]
        : [],
    supportedTrust: ["reputation"],
  };
}
