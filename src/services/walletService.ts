import type { Wallet, WalletProvider } from "@/types";
import { APP_CONFIG } from "@/lib/constants";
import { mockedWalletAddress } from "@/lib/mock";
import { ServiceError, delay, mockId } from "./base";

/**
 * Wallet service — mock implementation.
 *
 * TODO(web3): Replace with wagmi/ethers.js.
 *   - connect:  const [connector] = useConnect(); await connector.connect()
 *   - sign:     await signer.sendTransaction(tx)
 *   - balance:  await provider.getBalance(address)
 */

export interface SignedTransaction {
  txHash: string;
  blockNumber: number;
  gasUsed: number;
  from: string;
  to: string;
  valueEth: number;
}

function randomHex(length: number): string {
  const chars = "0123456789abcdef";
  let out = "";
  for (let i = 0; i < length; i += 1) out += chars[Math.floor(Math.random() * 16)];
  return out;
}

export const walletService = {
  async connect(provider: WalletProvider): Promise<Wallet> {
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
    await delay(250);
    // TODO(web3): connector.disconnect()
  },

  async refreshBalance(address: string): Promise<number> {
    void address;
    await delay(400);
    // TODO(web3): return Number(formatEther(await provider.getBalance(address)))
    return Number((1.2 + Math.random() * 4).toFixed(3));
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
    return `${APP_CONFIG.explorerBaseUrl}/tx/${txHash}`;
  },

  addressUrl(address: string): string {
    return `${APP_CONFIG.explorerBaseUrl}/address/${address}`;
  },

  newRequestId(): string {
    return mockId("wallet_req");
  },
};
