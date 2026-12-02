import Link from "next/link";
import { ArrowLeft, BadgeCheck, Blocks, ShieldCheck } from "lucide-react";
import { WalletConnectors } from "@/components/common/wallet-connectors";
import { Logo } from "@/components/layout/logo";
import { APP_CONFIG } from "@/lib/constants";
import { getChainId, isChainMode } from "@/lib/chain/config";

export const metadata = { title: "Connect Wallet" };

const PERKS = [
  { icon: Blocks, text: "Anchor and verify every claim event on-chain" },
  { icon: BadgeCheck, text: "Track settlement status in real time" },
  { icon: ShieldCheck, text: "Non-custodial — you keep control of your keys" },
];

export default function ConnectPage() {
  const chainMode = isChainMode();

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-4 py-24">
      <div className="absolute inset-0 bg-grid [mask-image:radial-gradient(60%_60%_at_50%_40%,black,transparent)]" />
      <div className="absolute -top-24 left-1/2 h-72 w-[40rem] -translate-x-1/2 rounded-full bg-primary/20 blur-[120px]" />

      <div className="relative mb-8">
        <Logo />
      </div>

      <div className="relative grid w-full max-w-4xl overflow-hidden rounded-3xl border border-border glass-strong shadow-glow lg:grid-cols-2">
        <div className="hidden flex-col justify-between gradient-primary p-8 text-white lg:flex">
          <div className="space-y-4">
            <h1 className="font-display text-2xl font-semibold tracking-tight">
              Welcome to {APP_CONFIG.name}
            </h1>
            <p className="text-sm text-white/80">
              Sign in with a web3 wallet to access your insurance workspace.
            </p>
          </div>
          <ul className="space-y-3">
            {PERKS.map((perk) => (
              <li key={perk.text} className="flex items-center gap-3 text-sm text-white/90">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15">
                  <perk.icon className="h-4 w-4" />
                </span>
                {perk.text}
              </li>
            ))}
          </ul>
          <p className="text-xs text-white/60">
            {chainMode ? "Hardhat Local" : APP_CONFIG.chainName} · Chain ID{" "}
            {chainMode ? getChainId() : APP_CONFIG.chainId}
          </p>
        </div>

        <div className="p-8">
          <div className="mb-6">
            <h2 className="font-display text-lg font-semibold text-foreground">
              {chainMode ? "Connect a local dev account" : "Connect a wallet"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {chainMode
                ? "Choose one of the four Hardhat accounts. The role is detected from RoleManager on chain 31337."
                : "Choose a provider to continue. This is a simulation for demo purposes."}
            </p>
          </div>
          <WalletConnectors redirectTo="/customer/dashboard" />
          <Link
            href="/"
            className="mt-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}
