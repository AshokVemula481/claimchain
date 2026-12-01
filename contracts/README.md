# ClaimChain contracts

Solidity contracts for ClaimChain. This is an independent npm package so its
Hardhat toolchain does not affect the Next.js frontend in the repository root.

## Requirements

- Node.js 18 or newer (Hardhat 2 requirement; verified locally with Node 24).
- npm 10 or newer.

## Setup

```bash
cd contracts
npm install
npm run compile
```

## Commands

| Command | Description |
| --- | --- |
| `npm run compile` | Compile Solidity sources. |
| `npm test` | Run the TypeScript/Mocha contract tests with gas reporting. |
| `npm run test:property` | Run invariant property tests (set `PROPERTY_RUNS` to override 50 runs). |
| `npm run coverage` | Run tests with `solidity-coverage` (line and branch metrics). |
| `npm run gas` | Run tests with the gas reporter enabled. |
| `npm run lint:sol` | Run Solhint static analysis on Solidity sources. |
| `npm run node` | Start a local JSON-RPC chain on `http://127.0.0.1:8545`. |
| `npm run deploy:local` | Deploy contracts to the `local` chain. |
| `npm run deploy:hardhat` | Deploy contracts to the ephemeral in-process Hardhat chain. |
| `npm run export:abi` | Generate typed ABI/deployment/enum modules in `src/contracts`. |
| `npm run preflight:sepolia` | Check Sepolia chain id, deployer balance and estimated deployment gas. |
| `npm run deploy:sepolia` | Deploy to Sepolia and write `deployments/sepolia.json`. |
| `npm run verify:sepolia` | Verify deployed contracts on Etherscan. |
| `npm run setup:sepolia` | Grant configured roles and optionally mint demo MockUSDC. |
| `npm run clean` | Remove artifacts, cache and generated types. |
| `npm run typecheck` | Type-check the contract package only. |

Hardhat 3 is a newer major release, but it dropped support for
`solidity-coverage` and `hardhat-gas-reporter`. This package intentionally uses
Hardhat 2.30.0 — the latest release compatible with those required tools and
with branch coverage reporting.

## Folder structure

```text
contracts/
  contracts/     Solidity sources (interfaces and implementations)
  deployments/   Deployment records written by scripts/deploy.ts
  scripts/       Deployment scripts
  test/          TypeScript tests (Mocha + Chai + ethers v6)
  hardhat.config.ts
  .env.example
```

## Contract overview

| Contract | Roles / access | Functions | Events |
| --- | --- | --- | --- |
| `RoleManager` | `DEFAULT_ADMIN_ROLE`, `INSURER_ROLE`, `VERIFIER_ROLE`; admin grants/revokes, members renounce | `isAdmin`, `isInsurer`, `isVerifier` | OpenZeppelin `RoleGranted`, `RoleRevoked` |
| `PolicyRegistry` | `INSURER_ROLE` issues; issuing insurer or admin changes status; admin sets claim registry; only claim registry consumes coverage | `issuePolicy`, `suspendPolicy`, `reactivatePolicy`, `cancelPolicy`, `markExpired`, `isActive`, `remainingCoverage`, `setClaimRegistry`, `consumeCoverage`, `getPolicy`, `policyCount`, `policiesOfHolder` | `PolicyIssued`, `PolicyStatusChanged`, `CoverageConsumed`, `ClaimRegistrySet` |
| `ClaimRegistry` | Holder submits/responds; insurer/admin assign/request/approve/reject; verifier self-claims/verifies/flags; payout vault marks paid | `submitClaim`, `assignVerifier`, `claimForVerification`, `verifyClaim`, `flagClaim`, `requestInfo`, `respondToInfo`, `approveClaim`, `rejectClaim`, `setPayoutVault`, `markPaid`, `getPayoutInfo`, `getClaim`, `claimCount`, `claimsOfClaimant`, `documentOwner`, `outstandingApproved` | `ClaimSubmitted`, `ClaimAssigned`, `EvidenceVerified`, `ClaimFlagged`, `InfoRequested`, `InfoProvided`, `ClaimApproved`, `ClaimRejected`, `ClaimPaid`, `PayoutVaultSet`, `ClaimStatusChanged` |
| `MockUSDC` | Demo-only ERC20, 6 decimals; admin mints | `decimals`, `mint` | ERC20 `Transfer` |
| `PayoutVault` | Insurer deposits/withdraws; anyone settles approved claims; admin pauses | `depositFunds`, `withdrawFunds`, `settleClaim`, `canSettle`, `pause`, `unpause`, `insurerBalances`, `totalInsurerBalance`, `settled` | `FundsDeposited`, `FundsWithdrawn`, `ClaimSettled` |

`PolicyRegistry` stores amounts as unit-agnostic `uint256` values in the
smallest unit of the future payout asset; Section D decides that asset. Policy
ids are sequential from `1`, and holder pagination is capped at
`MAX_PAGE_SIZE = 100`.

## Claim lifecycle

```mermaid
stateDiagram-v2
    [*] --> Submitted: submitClaim
    Submitted --> UnderVerification: assignVerifier / claimForVerification
    UnderVerification --> Verified: verifyClaim
    UnderVerification --> InfoRequested: flagClaim / requestInfo
    Verified --> InfoRequested: requestInfo
    InfoRequested --> UnderVerification: respondToInfo
    Verified --> Approved: approveClaim
    Verified --> Rejected: rejectClaim
    Approved --> Paid: settleClaim -> markPaid
```

## Function-by-role (ClaimRegistry)

| Role / caller | Functions |
| --- | --- |
| Policy holder (claimant) | `submitClaim`, `respondToInfo`, read views |
| Insurer / Admin | `assignVerifier`, `requestInfo`, `approveClaim`, `rejectClaim` (issuing insurer or admin; conflict-of-interest blocks self-approve/reject) |
| Verifier (`VERIFIER_ROLE`) | `claimForVerification`, `verifyClaim`, `flagClaim`, `requestInfo` when assigned |
| Payout vault | `markPaid` |
| Admin | `setPayoutVault` |
| Anyone | `getClaim`, `getPayoutInfo`, `claimCount`, `claimsOfClaimant`, `documentOwner`, `outstandingApproved` |

## Payout money flow

```mermaid
flowchart LR
    I[Insurer wallet] -->|approve + depositFunds USDC| V[PayoutVault]
    V -->|tracks insurerBalances / totalInsurerBalance| V
    A[Anyone] -->|settleClaim claimId| V
    V -->|checks canSettle: Approved, not settled, insurer balance, vault liquidity| CR[ClaimRegistry.getPayoutInfo]
    V -->|markPaid claimId| CR2[ClaimRegistry]
    CR2 -->|Approved -> Paid, outstandingApproved -= approvedAmount| CR2
    V -->|safeTransfer USDC to claimant| C[Claimant wallet]
    I -->|withdrawFunds free balance only| V
```

**Decimals:** `MockUSDC` uses 6 decimals (USDC-style). All policy/claim amounts are unit-agnostic `uint256` smallest units; the demo assumes the same 6-decimal asset for coverage and payout accounting.

**Insurer isolation:** `PayoutVault.insurerBalances[insurer]` is debited on settlement; withdrawals are limited to `balance - ClaimRegistry.outstandingApproved(insurer)`. One insurer cannot withdraw funds reserved for another insurer's approved claims.

**Pause:** `pause()/unpause()` are admin-only. Pausing blocks `depositFunds` and `settleClaim`; `withdrawFunds` remains available so insurers can recover free balance unless governance chooses differently (current implementation allows withdraw while paused).

## Gas optimizations

Internal claim and policy records use packed `uint128` amounts, `uint40`
timestamps, and shared slots for status/confidence/flags. External function
signatures, return structs, events, and public storage getters are unchanged.
Storage reads are cached in approval/coverage paths, and document/pagination
loops use checked bounds with unchecked increments.

Measured with the Hardhat gas reporter (optimizer runs = 200) using the same
fixture and transaction sequence before and after the changes:

| Method | Before gas | After gas | Change |
| --- | ---: | ---: | ---: |
| `submitClaim` (1 document) | 362,456 | 297,729 | -64,727 (-17.9%) |
| `submitClaim` (10 documents) | 746,424 | 680,815 | -65,609 (-8.8%) |
| `approveClaim` | 155,750 | 102,087 | -53,663 (-34.5%) |
| `settleClaim` | 162,518 | 146,719 | -15,799 (-9.7%) |
| `depositFunds` | 115,064 | 115,064 | no change |

`depositFunds` is dominated by the ERC20 transfer and the fee-on-transfer
balance check, so there was no safe behavioral change that reduced gas.
`documentHashes` remain in contract storage: each additional document still
costs roughly 50,000 gas, so large files should stay off chain with only their
hashes submitted.

## Frontend-difference notes

- Frontend `claimService.flag()` moved claims to `info_requested` with no confidence/report; contract `flagClaim` follows that status move but also requires `reportHash`, `confidence 0..100`, sets `flagged=true`, and emits `ClaimFlagged`.
- Frontend `submit` auto-anchored `txHash` and stored many display fields; contract stores only on-chain hashes/ids/amounts/status, and tx anchoring remains an off-chain/indexer concern.
- Frontend verifier report used checklist/comments/recommendation; contract stores `reportHash` + `confidence` + `flagged`.
- Frontend approve/reject/settle are service calls; contracts enforce status guards, conflict-of-interest, coverage reservation, payout vault auth, and ERC20 settlement.

## Frontend mapping

The frontend model lives in `src/types/index.ts` and `src/services/policyService.ts`.
The contracts follow its values rather than adding new names.

| Frontend | Solidity | Notes |
| --- | --- | --- |
| `type: "health"` | `PolicyType.Health` (0) | Same order as the frontend union. |
| `type: "vehicle"` | `PolicyType.Vehicle` (1) | |
| `type: "life"` | `PolicyType.Life` (2) | |
| `type: "property"` | `PolicyType.Property` (3) | |
| `status: "active"` | `PolicyStatus.Active` (0) | Issued policies start here. |
| `status: "pending"` | `PolicyStatus.Pending` (1) | Written by `suspendPolicy`; `reactivatePolicy` accepts only this status before `endDate`. |
| `status: "expired"` | `PolicyStatus.Expired` (2) | Written by `markExpired`; terminal. |
| `status: "lapsed"` | `PolicyStatus.Lapsed` (3) | Written by `cancelPolicy`; terminal. The frontend has no `cancelled` value. |
| `type` | `policyType` | `type` is a Solidity keyword. |
| `customerId` | `holder` | |
| `insurerId` | `issuer` | |
| `hash` | `termsHash` | |
| `createdAt` | `issuedAt` | Unix timestamp instead of ISO string. |

Frontend-only display fields (`policyNumber`, `customerName`, `insurerName`,
`deductible`, `currency`, `assetDescription`, `txHash`) are not stored on chain.

## Environment variables

Copy `.env.example` to `.env` and fill in values only for the network you use:

- `SEPOLIA_RPC_URL`: JSON-RPC endpoint for Sepolia.
- `DEPLOYER_PRIVATE_KEY`: private key of the deployment wallet.
- `ETHERSCAN_API_KEY`: Etherscan API key used by `hardhat verify`.
- `ADMIN_ADDRESS`: initial `RoleManager` admin; defaults to the deployer.
- `PAYOUT_ASSET_ADDRESS`: external payout asset; when omitted, MockUSDC is deployed.
- `INSURER_ADDRESSES`, `VERIFIER_ADDRESSES`: comma-separated addresses for `setup:sepolia`.
- `MINT_TO`: comma-separated addresses for optional demo MockUSDC minting.

`.env` is gitignored in both the repository root and this package. Configuration
variables are lazy, so local commands do not require Sepolia values.

## Deploying to Sepolia

Use a throwaway wallet with a small amount of test ETH from a Sepolia faucet.
Set `SEPOLIA_RPC_URL`, `DEPLOYER_PRIVATE_KEY` and `ETHERSCAN_API_KEY` in
`contracts/.env`. Optionally set `ADMIN_ADDRESS` (defaults to the deployer) and
`PAYOUT_ASSET_ADDRESS` to reuse an existing asset instead of deploying MockUSDC.
Never commit `.env` or any private key.

Run the commands in this order:

```bash
npm run compile
npm run preflight:sepolia
npm run deploy:sepolia
npm run verify:sepolia
INSURER_ADDRESSES=0x...,0x... VERIFIER_ADDRESSES=0x... MINT_TO=0x... npm run setup:sepolia
npm run export:abi
```

`preflight:sepolia` prints the deployer address, ETH balance, admin address and
estimated deployment gas; it refuses to continue without an RPC URL/key or when
the balance is too low. `deploy:sepolia` writes `deployments/sepolia.json` with
chain id, addresses, transaction hashes, block numbers, constructor arguments
and timestamp. `verify:sepolia` reuses those constructor arguments and tolerates
already-verified contracts. `setup:sepolia` skips roles that are already
granted. The export script reads `deployments/sepolia.json` when it exists, so
re-run `npm run export:abi` and commit `src/contracts` after deployment.

## Security

Never commit private keys or `.env` files. Use a throwaway wallet funded with a
small amount of test ETH for Sepolia. `RoleManager` grants the deployer the
default admin role; grant a trusted successor before the last admin renounces,
otherwise role management is permanently frozen.
