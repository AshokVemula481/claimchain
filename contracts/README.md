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
| `npm run coverage` | Run tests with `solidity-coverage` (line and branch metrics). |
| `npm run gas` | Run tests with the gas reporter enabled. |
| `npm run node` | Start a local JSON-RPC chain on `http://127.0.0.1:8545`. |
| `npm run deploy:local` | Deploy `RoleManager` and `PolicyRegistry` to the `local` chain. |
| `npm run deploy:hardhat` | Deploy both contracts to the ephemeral in-process Hardhat chain. |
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
| `ClaimRegistry` (C-1) | Holder submits own claim; insurer/admin assign; verifier self-claims; assigned verifier verifies/flags; assigned verifier or issuing insurer/admin requests info; claimant responds | `submitClaim`, `assignVerifier`, `claimForVerification`, `verifyClaim`, `flagClaim`, `requestInfo`, `respondToInfo`, `getClaim`, `claimCount`, `claimsOfClaimant`, `documentOwner` | `ClaimSubmitted`, `ClaimAssigned`, `EvidenceVerified`, `ClaimFlagged`, `InfoRequested`, `InfoProvided`, `ClaimStatusChanged` |

`PolicyRegistry` stores amounts as unit-agnostic `uint256` values in the
smallest unit of the future payout asset; Section D decides that asset. Policy
ids are sequential from `1`, and holder pagination is capped at
`MAX_PAGE_SIZE = 100`.

## Claim lifecycle (C-1)

```mermaid
stateDiagram-v2
    [*] --> Submitted: submitClaim
    Submitted --> UnderVerification: assignVerifier / claimForVerification
    UnderVerification --> Verified: verifyClaim
    UnderVerification --> InfoRequested: flagClaim / requestInfo
    Verified --> InfoRequested: requestInfo
    InfoRequested --> UnderVerification: respondToInfo
    Verified --> Approved: C-2 approve
    Verified --> Rejected: C-2 reject
    Approved --> Paid: C-2 payout hook
```

## Function-by-role (ClaimRegistry C-1)

| Role / caller | Functions |
| --- | --- |
| Policy holder (claimant) | `submitClaim`, `respondToInfo`, read views |
| Insurer / Admin | `assignVerifier`, `requestInfo` (issuing insurer or admin) |
| Verifier (`VERIFIER_ROLE`) | `claimForVerification`, `verifyClaim`, `flagClaim`, `requestInfo` when assigned |
| Anyone | `getClaim`, `claimCount`, `claimsOfClaimant`, `documentOwner` |

## Frontend-difference notes (ClaimRegistry C-1)

- Frontend `claimService.flag()` moved claims to `info_requested` with no confidence/report; contract `flagClaim` follows that status move but also requires `reportHash`, `confidence 0..100`, sets `flagged=true`, and emits `ClaimFlagged`.
- Frontend `submit` auto-anchored `txHash` and stored many display fields (claimNumber, names, location, fraudScore); contract stores only on-chain hashes/ids/amounts/status, and tx anchoring remains an off-chain/indexer concern.
- Frontend verifier report used checklist/comments/recommendation; contract stores `reportHash` + `confidence` + `flagged`, keeping detailed report content off-chain by hash reference.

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

`.env` is gitignored in both the repository root and this package. Configuration
variables are lazy, so local commands do not require Sepolia values.

## Security

Never commit private keys or `.env` files. Use a throwaway wallet funded with a
small amount of test ETH for Sepolia. `RoleManager` grants the deployer the
default admin role; grant a trusted successor before the last admin renounces,
otherwise role management is permanently frozen.
