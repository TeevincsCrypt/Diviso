import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useAccount, useSwitchChain } from "wagmi";
import { useDiviso } from "../hooks/useDiviso";
import { AEVUM } from "../lib/chain";
import { explain } from "../lib/errors";
import { Wordmark } from "./Logo";
import { Button } from "./ui";
import { ErrorBoundary } from "./ErrorBoundary";
import { cx } from "../lib/cx";

const NAV = [
  { to: "/app", label: "Dashboard" },
  { to: "/create", label: "Pay" },
  { to: "/schedules", label: "Schedules" },
  { to: "/activity", label: "Activity" },
  { to: "/recipients", label: "Recipients" },
  { to: "/agent", label: "Keeper" },
  { to: "/how", label: "How it works" },
];

function WrongNetwork() {
  const { chain } = useDiviso();
  const { isConnected, chainId } = useAccount();
  const { switchChain, isPending, error } = useSwitchChain();
  if (!isConnected || chainId === chain.id) return null;
  return (
    <div className="border-b border-amber-200 bg-amber-50" role="alert">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm text-amber-900 sm:px-6">
        <p>
          Your wallet is on another network (chain {chainId}). Diviso runs on <b>{chain.name}</b> (chain {chain.id}).
          {error && <span className="block text-red-700">{explain(error)}</span>}
        </p>
        {/* wagmi adds the network to the wallet first if it doesn't know it (wallet_addEthereumChain). */}
        <Button className="py-1.5" busy={isPending} onClick={() => switchChain({ chainId: chain.id })}>
          Switch to {chain.name}
        </Button>
      </div>
    </div>
  );
}

export function Layout() {
  const { chain, cfg } = useDiviso();
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link to="/" aria-label="Diviso home">
            <Wordmark />
          </Link>
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                className={({ isActive }) =>
                  cx("rounded-full px-3 py-1.5 text-sm font-medium", isActive ? "bg-wine-100 text-wine-800" : "text-muted hover:text-wine-700")
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
          <ConnectButton accountStatus={{ smallScreen: "avatar", largeScreen: "address" }} chainStatus="icon" showBalance={false} />
        </div>
        <nav className="flex gap-1 overflow-x-auto px-4 pb-2 lg:hidden" aria-label="Main (mobile)">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              className={({ isActive }) =>
                cx("shrink-0 rounded-full px-3 py-1 text-sm font-medium", isActive ? "bg-wine-100 text-wine-800" : "text-muted")
              }
            >
              {n.label}
            </NavLink>
          ))}
        </nav>
        <WrongNetwork />
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <ErrorBoundary resetKey={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-xs text-muted sm:px-6">
          <p>
            {chain.name} (chain {chain.id}) · test tokens only, no real value. Based on Aevum Starter Kit (MIT, PQA Labs).
          </p>
          <p className="flex flex-wrap gap-3">
            <a className="hover:text-wine-700" href={AEVUM.faucet} target="_blank" rel="noreferrer">
              Faucet
            </a>
            <a className="hover:text-wine-700" href={AEVUM.explorer} target="_blank" rel="noreferrer">
              Explorer
            </a>
            <a className="hover:text-wine-700" href={AEVUM.discord} target="_blank" rel="noreferrer">
              QDay Discord
            </a>
            <Link className="hover:text-wine-700" to="/deploy">
              Deploy
            </Link>
            <a className="hover:text-wine-700" href={cfg.optional.repoUrl} target="_blank" rel="noreferrer">
              Source (MIT)
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}
