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
| `npm run deploy:local` | Deploy `RoleManager` to the `local` chain. |
| `npm run deploy:hardhat` | Deploy to the ephemeral in-process Hardhat chain. |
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
