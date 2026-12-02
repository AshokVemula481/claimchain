"use client";

import { useEffect } from "react";
import { ChevronDown, Copy, LogOut, Wallet, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { truncateAddress } from "@/lib/format";
import { APP_CONFIG } from "@/lib/constants";
import { walletService } from "@/services";
import { useSessionStore } from "@/store/session";
import { useUIStore } from "@/store/ui";
import { useCopyToClipboard } from "@/hooks/useUtilities";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function WalletButton() {
  const { wallet, isConnecting, disconnect, refreshBalance } = useSessionStore();
  const { setConnectModalOpen } = useUIStore();
  const { copy } = useCopyToClipboard();
  const walletAddress = wallet?.address;

  useEffect(() => {
    if (walletAddress) void refreshBalance();
  }, [walletAddress, refreshBalance]);

  if (!wallet) {
    return (
      <Button
        variant="gradient"
        size="sm"
        onClick={() => setConnectModalOpen(true)}
        disabled={isConnecting}
        className="gap-2"
      >
        <Wallet />
        <span className="hidden sm:inline">Connect Wallet</span>
        <span className="sm:hidden">Connect</span>
      </Button>
    );
  }

  const addressUrl = walletService.addressUrl(wallet.address);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2 font-mono text-xs">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-70" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
          </span>
          {truncateAddress(wallet.address, 6, 4)}
          <ChevronDown className="h-3.5 w-3.5 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>Connected wallet</DropdownMenuLabel>
        <div className="px-2 pb-2">
          <p className="font-mono text-sm text-foreground">
            {truncateAddress(wallet.address, 10, 6)}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {wallet.network} · {wallet.balanceEth.toFixed(4)} {APP_CONFIG.nativeCurrency}
          </p>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={async () => {
            await copy(wallet.address);
            toast.success("Address copied");
          }}
        >
          <Copy />
          Copy address
        </DropdownMenuItem>
        {addressUrl && (
          <DropdownMenuItem asChild>
            <a href={addressUrl} target="_blank" rel="noreferrer">
              <ExternalLink />
              View on explorer
            </a>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={() => void refreshBalance()}>
          <Wallet />
          Refresh balance
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="text-destructive focus:text-destructive"
          onClick={() => {
            disconnect();
            toast.message("Wallet disconnected");
          }}
        >
          <LogOut />
          Disconnect
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
