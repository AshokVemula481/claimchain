import type { ContractTransactionResponse } from "ethers";
import { ServiceError } from "@/services/base";
import { mapChainError } from "./errors";

export type TxStatus = "confirmed" | "reverted";

export interface TxResult {
  txHash: string;
  blockNumber: number;
  gasUsed: number;
  status: TxStatus;
}

export interface ExecuteWriteOptions {
  onSubmitted?: (txHash: string) => void;
}

/**
 * Sends a contract write, waits for its receipt, and maps any revert/network
 * failure through the shared chain error mapper.
 */
export async function executeContractWrite(
  submit: () => Promise<ContractTransactionResponse>,
  options: ExecuteWriteOptions = {},
): Promise<TxResult> {
  try {
    const tx = await submit();
    options.onSubmitted?.(tx.hash);

    const receipt = await tx.wait();
    if (!receipt) {
      throw new ServiceError(
        "The transaction was dropped before it was mined. Please try again.",
        "CHAIN_ERROR",
      );
    }

    if (receipt.status !== 1) {
      throw new ServiceError(
        "The transaction reverted on-chain. No changes were made.",
        "CONTRACT_ERROR",
      );
    }

    return {
      txHash: receipt.hash,
      blockNumber: receipt.blockNumber,
      gasUsed: Number(receipt.gasUsed),
      status: "confirmed",
    };
  } catch (error) {
    throw mapChainError(error);
  }
}
