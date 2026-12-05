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
    <div className="border-y border-amber-200 bg-amber-50" role="alert">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm text-amber-900 sm:px-8">
        <p>
          Your wallet is on another network (chain {chainId}). Diviso runs on <b>{chain.name}</b> (chain {chain.id}).
          {error && <span className="block text-red-700">{explain(error)}</span>}
        </p>
        {/* wagmi adds the network to the wallet first if it doesn't know it (wallet_addEthereumChain). */}
        <Button className="py-2" busy={isPending} onClick={() => switchChain({ chainId: chain.id })}>
          Switch to {chain.name}
        </Button>
      </div>
    </div>
  );
}

const navCls = ({ isActive }: { isActive: boolean }) =>
  cx(
    "relative shrink-0 rounded-full px-3 py-2 text-[0.95rem] font-semibold transition",
    isActive ? "text-wine-700 after:absolute after:-bottom-0.5 after:left-1/2 after:h-1 after:w-1 after:-translate-x-1/2 after:rounded-full after:bg-wine-700" : "text-ink/70 hover:text-wine-700",
  );

export function Layout() {
  const { chain, cfg } = useDiviso();
  const { pathname } = useLocation();
  const landing = pathname === "/";
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <header className="sticky top-0 z-30 bg-paper/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-4 sm:px-8 xl:grid xl:grid-cols-[auto_1fr_auto] xl:gap-4">
          <Link to="/" aria-label="Diviso home">
            <Wordmark />
          </Link>
          <nav className="hidden items-center justify-center gap-1 xl:flex" aria-label="Main">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} className={navCls}>
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="shrink-0 whitespace-nowrap xl:col-start-3 xl:justify-self-end">
            <ConnectButton accountStatus={{ smallScreen: "avatar", largeScreen: "address" }} chainStatus="icon" showBalance={false} />
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-4 pb-3 xl:hidden" aria-label="Main (mobile)">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => cx(navCls({ isActive: false }), "text-sm", isActive && "bg-wine-100 text-wine-800")}>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <WrongNetwork />
      </header>
      <main className={cx("w-full flex-1", !landing && "mx-auto max-w-6xl px-5 py-10 sm:px-8")}>
        <ErrorBoundary resetKey={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
      <footer className="mt-16 bg-wine-900 text-wine-100">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <Wordmark light />
            <p className="mt-4 max-w-sm text-sm text-wine-200">
              One payment, divided. Split tUSD8 between up to 50 people in a single transaction on {chain.name}.
            </p>
          </div>
          <div>
            <p className="text-xs font-bold tracking-[0.18em] text-wine-300 uppercase">Product</p>
            <ul className="mt-4 space-y-2 text-sm">
              {NAV.slice(1, 7).map((n) => (
                <li key={n.to}>
                  <Link className="hover:text-white" to={n.to}>
                    {n.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-xs font-bold tracking-[0.18em] text-wine-300 uppercase">Aevum</p>
            <ul className="mt-4 space-y-2 text-sm">
              <li>
                <a className="hover:text-white" href={AEVUM.faucet} target="_blank" rel="noreferrer">
                  Faucet
                </a>
              </li>
              <li>
                <a className="hover:text-white" href={AEVUM.explorer} target="_blank" rel="noreferrer">
                  Explorer
                </a>
              </li>
              <li>
                <a className="hover:text-white" href={AEVUM.discord} target="_blank" rel="noreferrer">
                  QDay Discord
                </a>
              </li>
              <li>
                <Link className="hover:text-white" to="/deploy">
                  Deploy
                </Link>
              </li>
              <li>
                <a className="hover:text-white" href={cfg.optional.repoUrl} target="_blank" rel="noreferrer">
                  Source (MIT)
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <p className="mx-auto max-w-7xl px-5 py-5 text-xs text-wine-300 sm:px-8">
            {chain.name} (chain {chain.id}) · test tokens only, no real value. Based on Aevum Starter Kit (MIT, PQA Labs).
          </p>
        </div>
      </footer>
    </div>
  );
}
