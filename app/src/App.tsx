import { useMemo } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WagmiProvider } from "wagmi";
import { RainbowKitProvider, lightTheme } from "@rainbow-me/rainbowkit";
import { createPublicClient, http, type PublicClient } from "viem";
import { config } from "./lib/config";
import { chain, wagmiConfig } from "./wagmi";
import { Ctx } from "./hooks/useDiviso";
import { Layout } from "./components/Layout";
import { NotConfigured } from "./components/NotConfigured";
import { RequireContracts } from "./components/RequireContracts";
import { Landing } from "./pages/Landing";
import { Dashboard } from "./pages/Dashboard";
import { Create } from "./pages/Create";
import { Receipt } from "./pages/Receipt";
import { ScheduleDetail } from "./pages/ScheduleDetail";
import { Schedules } from "./pages/Schedules";
import { Activity } from "./pages/Activity";
import { Recipients } from "./pages/Recipients";
import { How } from "./pages/How";
import { Agent } from "./pages/Agent";
import { Deploy } from "./pages/Deploy";
import { NotFound } from "./pages/NotFound";

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 5_000, refetchOnWindowFocus: false } },
});

const base = lightTheme({ accentColor: "#641532", borderRadius: "large" });
const rkTheme = {
  ...base,
  radii: { ...base.radii, connectButton: "9999px", actionButton: "9999px" },
  fonts: { body: '"Inter Variable", ui-sans-serif, system-ui, sans-serif' },
  shadows: { ...base.shadows, connectButton: "0 10px 24px -12px rgb(100 21 50 / 0.7)" },
};

export function App() {
  const client = useMemo(
    () =>
      chain
        ? (createPublicClient({ chain, transport: http(chain.rpcUrls.default.http[0], { retryCount: 2, timeout: 20_000 }), pollingInterval: 2_000 }) as PublicClient)
        : undefined,
    [],
  );
  if (!chain || !wagmiConfig || !config.network || !client) return <NotConfigured />;
  const ctx = { cfg: config, network: config.network, chain, client };
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider theme={rkTheme} initialChain={chain}>
          <Ctx.Provider value={ctx}>
            <BrowserRouter>
              <Routes>
                <Route element={<Layout />}>
                  <Route index element={<Landing />} />
                  <Route path="how" element={<How />} />
                  <Route path="agent" element={<Agent />} />
                  <Route path="deploy" element={<Deploy />} />
                  <Route path="recipients" element={<Recipients />} />
                  <Route element={<RequireContracts />}>
                    <Route path="app" element={<Dashboard />} />
                    <Route path="create" element={<Create />} />
                    <Route path="d/:id" element={<Receipt />} />
                    <Route path="s/:id" element={<ScheduleDetail />} />
                    <Route path="schedules" element={<Schedules />} />
                    <Route path="activity" element={<Activity />} />
                  </Route>
                  <Route path="*" element={<NotFound />} />
                </Route>
              </Routes>
            </BrowserRouter>
          </Ctx.Provider>
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
