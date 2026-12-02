import type { Role, Wallet, WalletProvider } from "@/types";
import { LOCAL_CHAIN_ID } from "@/contracts";
import { APP_CONFIG } from "@/lib/constants";
import { mockedWalletAddress } from "@/lib/mock";
import { getChainId, isChainMode } from "@/lib/chain/config";
import { isDevWalletAvailable, getDevAccount, type DevAccount } from "@/lib/chain/devAccounts";
import { ServiceError, delay, mockId } from "./base";

/**
 * Wallet service.
 *
 * Mock mode keeps the original simulated connection flow. Chain mode only
 * supports the local Hardhat dev accounts until real browser wallets are
 * wired up (deferred).
 */

export interface SignedTransaction {
  txHash: string;
  blockNumber: number;
  gasUsed: number;
  from: string;
  to: string;
  valueEth: number;
}

export interface ConnectWalletInput {
  provider: WalletProvider;
  accountId?: string;
}

export type ConnectWalletArg = WalletProvider | ConnectWalletInput;

function randomHex(length: number): string {
  const chars = "0123456789abcdef";
  let out = "";
  for (let i = 0; i < length; i += 1) out += chars[Math.floor(Math.random() * 16)];
  return out;
}

function isLocalChain(): boolean {
  return isChainMode() && getChainId() === LOCAL_CHAIN_ID;
}

function normalizeInput(input: ConnectWalletArg): ConnectWalletInput {
  return typeof input === "string" ? { provider: input } : input;
}

function nodeUnavailable(): ServiceError {
  return new ServiceError(
    "Local node is not running. Run npm run chain:up and try again.",
    "NODE_UNAVAILABLE",
  );
}

let activeDevSigner: import("ethers").Wallet | null = null;
let activeDevAccountId: string | null = null;

async function detectDevRole(provider: import("ethers").Provider, address: string): Promise<Role> {
  const { getChainContracts } = await import("@/lib/chain/contracts");
  const { roleManager } = getChainContracts(provider);
  const [adminRole, insurerRole, verifierRole] = await Promise.all([
    roleManager.DEFAULT_ADMIN_ROLE() as Promise<string>,
    roleManager.INSURER_ROLE() as Promise<string>,
    roleManager.VERIFIER_ROLE() as Promise<string>,
  ]);
  const [isAdmin, isInsurer, isVerifier] = await Promise.all([
    roleManager.hasRole(adminRole, address) as Promise<boolean>,
    roleManager.hasRole(insurerRole, address) as Promise<boolean>,
    roleManager.hasRole(verifierRole, address) as Promise<boolean>,
  ]);

  if (isAdmin) return "admin";
  if (isInsurer) return "insurer";
  if (isVerifier) return "verifier";
  // There is no operator role on-chain, so an account without any role is a
  // customer. We do not force the customer role onto accounts at connect time.
  return "customer";
}

async function connectDev(accountId: string | undefined): Promise<Wallet> {
  if (!isDevWalletAvailable()) {
    throw new ServiceError(
      "The dev wallet is only available on the local Hardhat chain (chainId 31337) outside production.",
      "DEV_WALLET_UNAVAILABLE",
    );
  }

  const account: DevAccount | undefined = getDevAccount(accountId ?? "admin");
  if (!account) {
    throw new ServiceError(`Unknown dev account "${accountId}".`, "DEV_ACCOUNT_UNKNOWN");
  }

  const [{ Wallet: EthersWallet, formatEther }, { getProvider }, { mapChainError }] =
    await Promise.all([
      import("ethers"),
      import("@/lib/chain/provider"),
      import("@/lib/chain/errors"),
    ]);

  const provider = getProvider();

  try {
    const remoteChainId = Number(BigInt(await provider.send("eth_chainId", [])));
    if (remoteChainId !== LOCAL_CHAIN_ID) {
      throw new ServiceError(
        `Connected node is chain ${remoteChainId}; the dev wallet requires chain ${LOCAL_CHAIN_ID}.`,
        "WRONG_CHAIN",
      );
    }

    const signer = new EthersWallet(account.privateKey, provider);
    const [balance, role] = await Promise.all([
      provider.getBalance(account.address),
      detectDevRole(provider, account.address),
    ]);

    activeDevSigner = signer;
    activeDevAccountId = account.id;

    return {
      address: account.address,
      chainId: LOCAL_CHAIN_ID,
      network: "Hardhat Local",
      balanceEth: Number(formatEther(balance)),
      provider: "dev",
      connectedAt: new Date().toISOString(),
      accountId: account.id,
      role,
    };
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    const mapped = mapChainError(error);
    if (mapped.code === "NETWORK_ERROR") throw nodeUnavailable();
    throw mapped;
  }
}

export const walletService = {
  async connect(input: ConnectWalletArg): Promise<Wallet> {
    const { provider, accountId } = normalizeInput(input);

    if (provider === "dev") {
      return connectDev(accountId);
    }

    // Mock mode: keep the original simulated flow untouched.
    await delay(900 + Math.random() * 700);
    // TODO(web3): throw when the user rejects the connection in MetaMask.
    return {
      address: mockedWalletAddress,
      chainId: APP_CONFIG.chainId,
      network: APP_CONFIG.chainName,
      balanceEth: Number((1.2 + Math.random() * 4).toFixed(3)),
      provider,
      connectedAt: new Date().toISOString(),
    };
  },

  async disconnect(): Promise<void> {
    activeDevSigner = null;
    activeDevAccountId = null;
    if (isChainMode()) return;
    await delay(250);
    // TODO(web3): connector.disconnect()
  },

  /**
   * Restore the in-memory signer from the persisted account id after a page
   * reload. No key material is ever written to storage.
   */
  restoreDevSigner(accountId: string | undefined): void {
    if (!isDevWalletAvailable() || !accountId) return;
    const account = getDevAccount(accountId);
    if (!account) return;
    void import("ethers")
      .then(async ({ Wallet: EthersWallet }) => {
        const { getProvider } = await import("@/lib/chain/provider");
        activeDevSigner = new EthersWallet(account.privateKey, getProvider());
        activeDevAccountId = account.id;
      })
      .catch(() => {
        // A failed restore leaves the wallet disconnected from signing; the
        // user can reconnect from /connect.
      });
  },

  getActiveSigner(): import("ethers").Wallet | null {
    return activeDevSigner;
  },

  getActiveAccountId(): string | null {
    return activeDevAccountId;
  },

  async refreshBalance(address: string): Promise<number> {
    if (!isChainMode()) {
      void address;
      await delay(400);
      // TODO(web3): return Number(formatEther(await provider.getBalance(address)))
      return Number((1.2 + Math.random() * 4).toFixed(3));
    }

    try {
      const [{ formatEther }, { getProvider }] = await Promise.all([
        import("ethers"),
        import("@/lib/chain/provider"),
      ]);
      const balance = await getProvider().getBalance(address);
      return Number(formatEther(balance));
    } catch (error) {
      const { mapChainError } = await import("@/lib/chain/errors");
      throw mapChainError(error);
    }
  },

  /** Returns true when the local JSON-RPC node answers. */
  async pingLocalNode(): Promise<boolean> {
    if (!isChainMode()) return true;
    try {
      const { getProvider } = await import("@/lib/chain/provider");
      await getProvider().getBlockNumber();
      return true;
    } catch {
      return false;
    }
  },

  /**
   * Simulate signing + broadcasting a transaction. `shouldFail` lets callers
   * exercise the failure state of the sign-transaction modal.
   */
  async signTransaction(
    input: { to: string; valueEth: number; description: string },
    shouldFail = false,
  ): Promise<SignedTransaction> {
    await delay(1800 + Math.random() * 1200);
    if (shouldFail) {
      throw new ServiceError(
        "Transaction rejected in wallet: user denied the signature request.",
        "USER_REJECTED",
      );
    }
    // TODO(web3): const tx = await signer.sendTransaction({...}); await tx.wait();
    return {
      txHash: `0x${randomHex(64)}`,
      blockNumber: 6_480_000 + Math.floor(Math.random() * 5000),
      gasUsed: 21_000 + Math.floor(Math.random() * 40_000),
      from: mockedWalletAddress,
      to: input.to,
      valueEth: input.valueEth,
    };
  },

  explorerUrl(txHash: string): string {
    if (isLocalChain()) return "";
    return `${APP_CONFIG.explorerBaseUrl}/tx/${txHash}`;
  },

  addressUrl(address: string): string {
    if (isLocalChain()) return "";
    return `${APP_CONFIG.explorerBaseUrl}/address/${address}`;
  },

  newRequestId(): string {
    return mockId("wallet_req");
  },
};
