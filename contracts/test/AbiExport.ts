import { expect } from "chai";
import { readFile } from "node:fs/promises";
import * as path from "node:path";
import { exportAbi, GENERATED_HEADER } from "../scripts/export-abi";

const generatedDir = path.resolve(__dirname, "..", "..", "src", "contracts");

async function generatedFile(fileName: string): Promise<string> {
  return readFile(path.join(generatedDir, fileName), "utf8");
}

describe("ABI export", function () {
  it("writes generated modules for every supported contract", async function () {
    const files = await exportAbi();
    expect(files).to.have.length(8);

    for (const fileName of [
      "RoleManagerAbi.ts",
      "PolicyRegistryAbi.ts",
      "ClaimRegistryAbi.ts",
      "PayoutVaultAbi.ts",
      "MockUSDCAbi.ts",
      "deployments.ts",
      "enums.ts",
      "index.ts",
    ]) {
      const content = await generatedFile(fileName);
      expect(content.startsWith(GENERATED_HEADER), fileName).to.equal(true);
      expect(content).not.to.include("Reenter");
      expect(content).not.to.include("MockClaimRegistryForVault");
    }

    for (const fileName of [
      "RoleManagerAbi.ts",
      "PolicyRegistryAbi.ts",
      "ClaimRegistryAbi.ts",
      "PayoutVaultAbi.ts",
      "MockUSDCAbi.ts",
    ]) {
      expect(await generatedFile(fileName)).to.include("as const");
    }
  });

  it("exports the key contract functions used by the frontend", async function () {
    const [claimRegistry, policyRegistry, payoutVault] = await Promise.all([
      generatedFile("ClaimRegistryAbi.ts"),
      generatedFile("PolicyRegistryAbi.ts"),
      generatedFile("PayoutVaultAbi.ts"),
    ]);

    expect(claimRegistry).to.include('name: "submitClaim"');
    expect(claimRegistry).to.include('name: "approveClaim"');
    expect(policyRegistry).to.include('name: "issuePolicy"');
    expect(payoutVault).to.include('name: "settleClaim"');
    expect(payoutVault).to.include('name: "depositFunds"');
  });

  it("maps contract enums to frontend values", async function () {
    const enums = await generatedFile("enums.ts");
    expect(enums).to.include("under_verification: 1");
    expect(enums).to.include("info_requested: 2");
    expect(enums).to.include("active: 0");
    expect(enums).to.include("property: 3");
  });
});
