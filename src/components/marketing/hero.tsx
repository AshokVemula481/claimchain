"use client";

import { motion } from "framer-motion";
import { ArrowRight, BadgeCheck, Blocks, FilePlus2, ShieldCheck, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useSessionStore } from "@/store/session";
import { ROLE_CONFIG } from "@/lib/constants";

const STAKEHOLDERS = [
  { role: "customer" as const, label: "Policyholder" },
  { role: "verifier" as const, label: "Verifier" },
  { role: "insurer" as const, label: "Insurer" },
  { role: "admin" as const, label: "Auditor" },
];

export function Hero() {
  const router = useRouter();
  const { role, setRole, wallet } = useSessionStore();

  const launch = async (roleKey: (typeof STAKEHOLDERS)[number]["role"]) => {
    await setRole(roleKey);
    router.push(ROLE_CONFIG[roleKey].home);
  };

  return (
    <section className="relative overflow-hidden pt-32 pb-20 sm:pt-40">
      <div className="absolute inset-0 bg-grid [mask-image:radial-gradient(70%_60%_at_50%_0%,black,transparent)]" />
      <div className="absolute inset-0 bg-radial-glow" />
      <div className="absolute -top-24 left-1/2 h-72 w-[42rem] -translate-x-1/2 rounded-full bg-primary/20 blur-[120px]" />

      <div className="relative mx-auto grid w-full max-w-7xl gap-14 px-4 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:px-8">
        <div className="space-y-8">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="inline-flex items-center gap-2 rounded-full border border-border glass px-3.5 py-1.5 text-xs font-medium text-muted-foreground"
          >
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            Powered by a tamper-proof event ledger
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.05 }}
            className="font-display text-4xl font-semibold leading-[1.05] tracking-tight text-foreground sm:text-5xl lg:text-6xl"
          >
            Transparent. <span className="text-gradient">Tamper-proof.</span>
            <br />
            Instant claims.
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.12 }}
            className="max-w-xl text-base text-muted-foreground sm:text-lg"
          >
            ClaimChain anchors every insurance claim, verification and payout on-chain — giving
            policyholders, verifiers and insurers one trusted, auditable source of truth. Health,
            vehicle, life and property cover in a single platform.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.18 }}
            className="flex flex-wrap items-center gap-3"
          >
            <Button
              size="lg"
              variant="gradient"
              onClick={() => launch("customer")}
              className="gap-2"
            >
              Launch the demo
              <ArrowRight />
            </Button>
            <Button asChild size="lg" variant="outline">
              <a href="#how-it-works">See how it works</a>
            </Button>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.28 }}
            className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground"
          >
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-success" />
              Non-custodial
            </span>
            <span className="text-border">•</span>
            <span className="flex items-center gap-1.5">
              <BadgeCheck className="h-4 w-4 text-primary" />
              Immutable audit trail
            </span>
            <span className="text-border">•</span>
            <span className="flex items-center gap-1.5">
              <Blocks className="h-4 w-4 text-info" />
              {wallet ? "Wallet connected" : "Connect any wallet"}
            </span>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.34 }}
            className="flex flex-wrap items-center gap-2 border-t border-border pt-5"
          >
            <span className="text-xs font-medium text-muted-foreground">Try a role:</span>
            {STAKEHOLDERS.map((s) => (
              <button
                key={s.role}
                onClick={() => launch(s.role)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  role === s.role
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-border text-muted-foreground hover:border-primary/40 hover:text-foreground"
                }`}
              >
                {s.label}
              </button>
            ))}
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 24 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="relative"
        >
          <HeroVisual />
        </motion.div>
      </div>
    </section>
  );
}

function HeroVisual() {
  const steps = [
    { label: "Claim submitted", done: true },
    { label: "Evidence verified", done: true },
    { label: "Insurer approved", done: true },
    { label: "Payout settled", done: false },
  ];

  return (
    <div className="relative">
      <div className="absolute -right-6 -top-6 hidden rounded-2xl border border-border glass p-3 shadow-lift sm:block animate-float">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-success/12 text-success">
            <BadgeCheck className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs font-semibold text-foreground">$18,240 settled</p>
            <p className="text-[10px] text-muted-foreground">in 3.2 days avg.</p>
          </div>
        </div>
      </div>

      <div className="rounded-3xl border border-border glass-strong p-6 shadow-glow">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl gradient-primary text-white">
              <FilePlus2 className="h-5 w-5" />
            </span>
            <div>
              <p className="font-display text-sm font-semibold text-foreground">
                Claim CLM-2026-2412
              </p>
              <p className="font-mono text-[11px] text-muted-foreground">
                0x71C4…9A3f · Vehicle
              </p>
            </div>
          </div>
          <span className="rounded-full border border-success/25 bg-success/12 px-2.5 py-0.5 text-xs font-medium text-success">
            Approved
          </span>
        </div>

        <div className="mt-6 space-y-4">
          {steps.map((step, i) => (
            <motion.div
              key={step.label}
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.5 + i * 0.14, duration: 0.4 }}
              className="flex items-center gap-3"
            >
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-semibold ${
                  step.done
                    ? "bg-success/15 text-success"
                    : "bg-secondary text-muted-foreground"
                }`}
              >
                {step.done ? <BadgeCheck className="h-4 w-4" /> : i + 1}
              </span>
              <span className={`text-sm ${step.done ? "text-foreground" : "text-muted-foreground"}`}>
                {step.label}
              </span>
              {step.done && (
                <span className="ml-auto font-mono text-[10px] text-muted-foreground">confirmed</span>
              )}
            </motion.div>
          ))}
        </div>

        <div className="mt-6 grid grid-cols-3 gap-3 border-t border-border pt-5">
          {[
            { label: "Coverage", value: "$68,000" },
            { label: "Claimed", value: "$14,900" },
            { label: "Fraud risk", value: "12 / 100" },
          ].map((stat) => (
            <div key={stat.label}>
              <p className="text-[11px] text-muted-foreground">{stat.label}</p>
              <p className="font-display text-sm font-semibold text-foreground">{stat.value}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="absolute -bottom-6 -left-6 hidden rounded-2xl border border-border glass p-3 shadow-lift sm:block animate-float [animation-delay:1.5s]">
        <p className="text-[10px] text-muted-foreground">Latest block</p>
        <p className="font-mono text-xs font-semibold text-foreground">#6,482,391</p>
      </div>
    </div>
  );
}
