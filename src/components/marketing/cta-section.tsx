"use client";

import { ArrowRight, Wallet } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useUIStore } from "@/store/ui";
import { useSessionStore } from "@/store/session";

export function CTASection() {
  const router = useRouter();
  const { setConnectModalOpen } = useUIStore();
  const { wallet, setRole } = useSessionStore();

  return (
    <section className="py-20 sm:py-24">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl border border-border gradient-primary px-6 py-14 text-center shadow-glow sm:px-16">
          <div className="absolute inset-0 bg-grid opacity-20 [mask-image:radial-gradient(60%_60%_at_50%_40%,black,transparent)]" />
          <div className="relative mx-auto max-w-2xl space-y-6">
            <h2 className="font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              Ready to see a claim settle end-to-end?
            </h2>
            <p className="text-white/80">
              Connect a demo wallet and explore the customer, verifier, insurer and auditor
              experiences in one place.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button
                size="lg"
                className="bg-white text-primary hover:bg-white/90"
                onClick={() => {
                  if (wallet) {
                    void setRole("customer").then(() => router.push("/customer/dashboard"));
                  } else {
                    setConnectModalOpen(true);
                  }
                }}
              >
                <Wallet />
                {wallet ? "Open dashboard" : "Connect wallet"}
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"
                onClick={() => router.push("/customer/claims/new")}
              >
                Submit a demo claim
                <ArrowRight />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
