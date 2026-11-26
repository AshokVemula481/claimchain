"use client";

import { Wallet } from "lucide-react";
import { useSessionStore } from "@/store/session";
import { useUIStore } from "@/store/ui";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { WalletConnectors } from "@/components/common/wallet-connectors";

export function ConnectWalletModal() {
  const { connectModalOpen, setConnectModalOpen } = useUIStore();
  const { setRole } = useSessionStore();

  return (
    <Dialog open={connectModalOpen} onOpenChange={setConnectModalOpen}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="mb-1 flex h-12 w-12 items-center justify-center rounded-2xl gradient-primary text-white shadow-glow">
            <Wallet className="h-5 w-5" />
          </div>
          <DialogTitle>Connect your wallet</DialogTitle>
          <DialogDescription>
            Link a web3 wallet to sign transactions and anchor claim events on-chain. This demo uses
            a simulated connection.
          </DialogDescription>
        </DialogHeader>

        <WalletConnectors
          showAttemptLater
          redirectTo="/customer/dashboard"
          onConnected={async () => {
            await setRole("customer");
            setConnectModalOpen(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
