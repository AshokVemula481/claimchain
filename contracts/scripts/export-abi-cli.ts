import { exportAbi } from "./export-abi";

exportAbi()
  .then((files) => {
    console.log(`Exported ${files.length} generated files to src/contracts`);
  })
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`ABI export failed: ${message}`);
    process.exitCode = 1;
  });
