import { deployContracts } from "./deploy-contracts";

deployContracts()
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Deployment failed: ${message}`);
    process.exitCode = 1;
  });
