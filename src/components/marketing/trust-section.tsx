import { Lock, ShieldCheck, Fingerprint, ScrollText, Network, KeyRound } from "lucide-react";
import { FadeIn } from "@/components/common/page-transition";

const PILLARS = [
  {
    icon: Fingerprint,
    title: "Hash-anchored evidence",
    description: "Documents are content-addressed. A single byte change breaks the on-chain hash.",
  },
  {
    icon: ScrollText,
    title: "Append-only history",
    description: "Claims move through a fixed state machine — no silent edits, ever.",
  },
  {
    icon: KeyRound,
    title: "Wallet-signed actions",
    description: "Each decision is cryptographically signed by the responsible party.",
  },
  {
    icon: Network,
    title: "Independent verifiers",
    description: "Hospitals, garages and surveyors verify evidence separately from insurers.",
  },
  {
    icon: Lock,
    title: "Least-privilege roles",
    description: "Customers, verifiers, insurers and auditors see only what they should.",
  },
  {
    icon: ShieldCheck,
    title: "Reconcilable audit trail",
    description: "Every event maps to a block, actor and transaction for full traceability.",
  },
];

export function TrustSection() {
  return (
    <section id="security" className="py-20 sm:py-28">
      <div className="mx-auto grid w-full max-w-7xl gap-14 px-4 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:px-8">
        <FadeIn className="space-y-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            Trust &amp; security
          </p>
          <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            Built on verifiable truth, not paperwork
          </h2>
          <p className="text-muted-foreground">
            Traditional claims rely on siloed records and manual reconciliation. ClaimChain makes
            the entire lifecycle independently verifiable, so disputes become a lookup rather than
            an investigation.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            {["SOC 2 aligned", "GDPR aware", "Zero-custody design"].map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-border bg-secondary/40 px-3 py-1 text-xs font-medium text-muted-foreground"
              >
                {tag}
              </span>
            ))}
          </div>
        </FadeIn>

        <div className="grid gap-4 sm:grid-cols-2">
          {PILLARS.map((pillar, i) => (
            <FadeIn key={pillar.title} delay={i * 0.05}>
              <div className="h-full rounded-2xl border border-border bg-card p-5 shadow-soft">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-success/10 text-success">
                  <pillar.icon className="h-4.5 w-4.5" />
                </span>
                <h3 className="mt-4 text-sm font-semibold text-foreground">{pillar.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  {pillar.description}
                </p>
              </div>
            </FadeIn>
          ))}
        </div>
      </div>
    </section>
  );
}
