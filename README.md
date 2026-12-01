# ClaimChain — Blockchain-Based Insurance Claim Management System

A premium, role-aware **frontend** for a blockchain-based insurance claim platform. Built with
Next.js (App Router) + TypeScript. Every claim, policy, verification report and settlement is
modelled as an on-chain event, and the UI ships with a structured **mock service layer** that can
be swapped for a real contract integration (ethers.js / wagmi) and REST API without touching the UI.

Tech: **Next.js 16 (Turbopack) · React 19 · TypeScript (strict) · Tailwind CSS v4 · Framer Motion ·
Recharts · Zustand · React Hook Form + Zod · Radix UI · next-themes · sonner · cmdk**

---

## Getting started

```bash
npm install
npm run dev        # http://localhost:3000
```

Other scripts:

| Command             | What it does                            |
| ------------------- | --------------------------------------- |
| `npm run dev`       | Start the dev server (Turbopack)        |
| `npm run build`     | Production build                        |
| `npm run start`     | Serve the production build              |
| `npm run typecheck` | `tsc --noEmit` (strict)                 |
| `npm run lint`      | ESLint (Next.js + React Compiler rules) |

> The folder name contains spaces, so the package is named `claimchain` (npm requires a valid name).

## Roles in the demo

The top-bar **role switcher** (or the `/connect` page) lets you drop into any of four workspaces —
or use `Ctrl/Cmd + K` for quick navigation. Each role loads a representative seeded user.

| Role     | Home path             | What you can do                                                                                              |
| -------- | --------------------- | ------------------------------------------------------------------------------------------------------------ |
| Customer | `/customer/dashboard` | Manage policies, submit claims in a 4-step wizard (drag-and-drop evidence → wallet signature), track claims. |
| Verifier | `/verifier/dashboard` | Work a verification queue, run a checklist, sign a verification report on-chain.                             |
| Insurer  | `/insurer/dashboard`  | Review verified claims, approve/reject, settle payouts, issue & manage policies.                             |
| Admin    | `/admin/dashboard`    | System-wide analytics, users & roles, on-chain audit explorer, platform settings.                            |

A representative wallet is simulated for every role; the **“Sign transaction”** modal shows the
confirm → signing → success/rejected flow that real wallets perform.

## Architecture

```
src/
├── app/                    # Next.js App Router pages (route groups per role)
│   ├── (public)/           # landing page + connect screen
│   ├── (customer)/…        # /customer/*
│   ├── (verifier)/…        # /verifier/*
│   ├── (insurer)/…         # /insurer/*
│   └── (admin)/…           # /admin/*
├── types/                  # shared domain types (Claim, Policy, Document, …)
├── lib/
│   ├── mock/               # in-memory seed database (db.ts is the only mutable store)
│   ├── constants.ts        # status/role metadata + network / contract config
│   ├── nav.ts              # per-role navigation model
│   ├── format.ts, hash.ts, utils.ts
├── services/               # the ONLY data-access layer (components never touch mock/ directly)
│   ├── walletService.ts    # wallet connect + tx signing
│   ├── claimService.ts     # submit / verify / decide / settle / stats
│   ├── policyService.ts, payoutService.ts, userService.ts, auditService.ts, …
├── store/                  # zustand stores (session/persistence, UI flags)
├── hooks/                  # useAsync, useMediaQuery, useCopyToClipboard, useNow …
└── components/
    ├── ui/                 # Radix-based primitives (button, dialog, table, …)
    ├── layout/             # sidebar, navbar, command palette, wallet button …
    ├── charts/             # recharts wrappers (trend, volume, donut, gauge)
    ├── claims/ policies/ payouts/ admin/ marketing/ …
```

**Data-flow rule:** UI components call `*Service` methods (async, simulated latency). All these
methods live in `src/services/*` and are annotated with `TODO(api)` / `TODO(web3)` markers showing
exactly where a REST call or a smart-contract call slots in.

## How to connect a real blockchain and backend later

Everything needed for a live integration is already scaffolded:

1. **Wallets — `src/services/walletService.ts`**
   Replace `connect()`/`signTransaction()` internals with wagmi (`useConnect`, `signTypedData`) or
   ethers (`browserProvider.getSigner().signMessage`). The return shapes already match
   (`Wallet`, signed-tx metadata) so the UI and stores don’t change.

2. **Contract layer — `src/services/*.ts`**
   Swap mock bodies for calls such as:
   - `claimRegistry.submit(policyId, ipfsHashes, amount)` → `claimService.submit`
   - `claimRegistry.verify/approve/settle(...)` → `claimService.verify|decide|settle`
   - `contract.queryFilter()` or a subgraph → `auditService.list`
     Update `contractAddress`, `chainId`, `explorerBaseUrl` and `nativeCurrency` in
     `src/lib/constants.ts` (`APP_CONFIG`).

3. **REST API — optional**
   Add Next.js Route Handlers or point each service at an external API. The service interfaces and
   the mock DB (`src/lib/mock/db.ts`) keep the same contract, so swap costs are low.

4. **Documents — `src/lib/hash.ts`**
   `pseudoIpfsHash()` becomes a real upload → Pinata/Web3.Storage → IPFS CID flow; the UI already
   displays and verifies CIDs.

## Domain model & statuses

- **Claim lifecycle:** `submitted → under_verification → verified → approved → paid` with
  `info_requested` and `rejected` terminal/looping paths. Every transition is a signed, hashed
  `TimelineStep` plus an `AuditEvent`.
- **Documents:** content-addressed via `ipfsHash`, marked `verifiedOnChain` by the verifier.
- **Fraud risk:** a seeded 0–100 score drives the risk badge shown throughout the UI.

## Notes on the mock data

Seed data lives in `src/lib/mock/*` (users, policies, claims, payouts, audit events,
notifications). The in-memory DB is mutable at runtime — submitting a claim, approving it, or
settling a payout updates the “chain” live, so dashboards, audit trail and detail pages reflect
your actions immediately. A page refresh resets everything to seed state.

Deleting `.next` or tweaking the seed is safe; mock mode uses no real chain interaction.

## Read-only chain mode (Phase 6C)

The service layer can load real reads from the local Hardhat deployment while keeping the demo's
mock data as the default. Chain mode never writes to contracts yet: write methods return
`ServiceError` with code `NOT_AVAILABLE` until Phase 6E.

```bash
npm run chain:up   # start Hardhat, deploy, seed and export ABIs
```

Create `.env.local` with:

```bash
NEXT_PUBLIC_DATA_SOURCE=chain
NEXT_PUBLIC_CHAIN_ID=31337
NEXT_PUBLIC_RPC_URL=http://127.0.0.1:8545
```

Then run `npm run dev` as usual. Policies, claims, users, payouts and audit events are read from the
contracts; off-chain display-only fields (descriptions, locations, deductibles) are kept in
`localStorage` under a key scoped to the chain ID and the deployment's block-1 hash. The UI falls
back to mock data when `NEXT_PUBLIC_DATA_SOURCE` is unset or set to `mock`.

Stop the local node with `npm run chain:down`. Run `npm run verify:local` from `contracts/` (or
`npm --prefix contracts run verify:local`) to re-check the deployed seed state.
