import {
  Blocks,
  Clock4,
  FileSearch,
  Fingerprint,
  ShieldCheck,
  Waypoints,
} from "lucide-react";
import { FadeIn } from "@/components/common/page-transition";

const FEATURES = [
  {
    icon: Blocks,
    title: "On-chain claim ledger",
    description:
      "Every submission, verification and settlement is written to an immutable ledger with a verifiable transaction hash.",
    accent: "from-indigo-500/20 to-violet-500/10",
  },
  {
    icon: Fingerprint,
    title: "Tamper-proof evidence",
    description:
      "Documents are hashed and pinned to IPFS. Any change to a file invalidates its fingerprint instantly.",
    accent: "from-sky-500/20 to-blue-500/10",
  },
  {
    icon: Clock4,
    title: "Faster settlements",
    description:
      "Automated status transitions and a shared verification queue cut approval time from weeks to days.",
    accent: "from-emerald-500/20 to-teal-500/10",
  },
  {
    icon: FileSearch,
    title: "Fraud risk scoring",
    description:
      "A transparent risk score surfaces anomalies to reviewers before a payout is authorised.",
    accent: "from-amber-500/20 to-orange-500/10",
  },
  {
    icon: Waypoints,
    title: "Role-based workflows",
    description:
      "Purpose-built experiences for policyholders, verifiers, insurers and auditors — one source of truth.",
    accent: "from-fuchsia-500/20 to-purple-500/10",
  },
  {
    icon: ShieldCheck,
    title: "Full audit trail",
    description:
      "Search and reconcile every event by actor, block and transaction with copy-to-clipboard explorer links.",
    accent: "from-teal-500/20 to-cyan-500/10",
  },
];

export function Features() {
  return (
    <section id="features" className="relative py-20 sm:py-28">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <FadeIn className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">Features</p>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            Everything a modern claims desk needs
          </h2>
          <p className="mt-4 text-muted-foreground">
            Built for trust at every step — from the first document upload to the final settlement
            transaction.
          </p>
        </FadeIn>

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature, i) => (
            <FadeIn key={feature.title} delay={i * 0.05}>
              <article className="group h-full rounded-2xl border border-border bg-card p-6 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-lift">
                <span
                  className={`flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br text-foreground ${feature.accent}`}
                >
                  <feature.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-5 font-display text-base font-semibold text-foreground">
                  {feature.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {feature.description}
                </p>
              </article>
            </FadeIn>
          ))}
        </div>
      </div>
    </section>
  );
}
