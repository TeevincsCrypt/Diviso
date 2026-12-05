// Test-only EIP-1193 wallet injected into the page by Playwright. It forwards everything to a LOCAL anvil node,
// whose default dev accounts are unlocked (anvil signs). Never used outside the E2E run.
(() => {
  const cfg = window.__E2E__;
  const accounts = [cfg.account];
  const listeners = {};
  window.__txs = [];
  window.__signed = [];
  async function rpc(method, params) {
    const r = await fetch(cfg.rpc, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
    });
    const j = await r.json();
    if (j.error) {
      const e = new Error(j.error.message);
      e.code = j.error.code;
      e.data = j.error.data;
      throw e;
    }
    return j.result;
  }
  const provider = {
    async request({ method, params }) {
      switch (method) {
        case "eth_requestAccounts":
        case "eth_accounts":
          return accounts;
        case "eth_chainId":
          return "0x" + cfg.chainId.toString(16);
        case "net_version":
          return String(cfg.chainId);
        case "wallet_switchEthereumChain":
        case "wallet_addEthereumChain":
          return null;
        case "wallet_requestPermissions":
        case "wallet_getPermissions":
          return [{ parentCapability: "eth_accounts" }];
        case "eth_sendTransaction":
          window.__txs.push(params[0]);
          return rpc(method, params);
        case "eth_signTypedData_v4":
          window.__signed.push(JSON.parse(params[1]));
          return rpc(method, params);
        default:
          return rpc(method, params);
      }
    },
    on(e, f) {
      (listeners[e] ??= []).push(f);
    },
    removeListener(e, f) {
      listeners[e] = (listeners[e] || []).filter((x) => x !== f);
    },
  };
  window.ethereum = provider;
  const info = {
    uuid: "6f1c2c1e-e2e0-4d1v-8000-000000000001",
    name: "E2E Wallet",
    icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'/%3E",
    rdns: "dev.diviso.e2e",
  };
  const announce = () => window.dispatchEvent(new CustomEvent("eip6963:announceProvider", { detail: Object.freeze({ info, provider }) }));
  window.addEventListener("eip6963:requestProvider", announce);
  announce();
})();
