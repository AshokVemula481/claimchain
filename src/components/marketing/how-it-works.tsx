import { FilePlus2, ScanSearch, Gavel, Banknote } from "lucide-react";
import { FadeIn } from "@/components/common/page-transition";

const STEPS = [
  {
    icon: FilePlus2,
    step: "01",
    title: "Submit a claim",
    description:
      "Select a policy, describe the incident and attach evidence. Files are hashed and anchored in seconds.",
  },
  {
    icon: ScanSearch,
    step: "02",
    title: "Verification",
    description:
      "An independent verifier reviews the evidence against a structured checklist and signs the report.",
  },
  {
    icon: Gavel,
    step: "03",
    title: "Insurer decision",
    description:
      "The insurer reviews the verifier report and fraud score, then approves, rejects or requests more information.",
  },
  {
    icon: Banknote,
    step: "04",
    title: "Payout settled",
    description:
      "Approved claims are queued for settlement. The payout transaction closes the loop on-chain.",
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="relative py-20 sm:py-28">
      <div className="absolute inset-0 bg-grid [mask-image:radial-gradient(60%_50%_at_50%_50%,black,transparent)]" />
      <div className="relative mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <FadeIn className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            How it works
          </p>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            Four steps from incident to settlement
          </h2>
        </FadeIn>

        <div className="relative mt-16">
          <div className="absolute left-0 right-0 top-9 hidden h-px bg-gradient-to-r from-transparent via-border to-transparent lg:block" />
          <div className="grid gap-8 lg:grid-cols-4">
            {STEPS.map((item, i) => (
              <FadeIn key={item.step} delay={i * 0.08} className="relative">
                <div className="flex flex-col items-center text-center">
                  <span className="relative z-10 flex h-[72px] w-[72px] items-center justify-center rounded-2xl border border-border glass-strong shadow-soft">
                    <item.icon className="h-6 w-6 text-primary" />
                  </span>
                  <span className="mt-4 font-mono text-xs font-semibold text-primary">
                    {item.step}
                  </span>
                  <h3 className="mt-1 font-display text-base font-semibold text-foreground">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm text-muted-foreground">{item.description}</p>
                </div>
              </FadeIn>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
