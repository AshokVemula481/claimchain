#!/usr/bin/env node

import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONTRACTS_DIR = path.join(ROOT, "contracts");
const STATE_DIR = path.join(ROOT, ".chain");
const PID_FILE = path.join(STATE_DIR, "hardhat-node.pid");
const LOG_FILE = path.join(STATE_DIR, "hardhat-node.log");
const EMPTY_ENV_FILE = path.join(STATE_DIR, "empty.env");
const RPC_URL = "http://127.0.0.1:8545";
const RPC_HOST = "127.0.0.1";
const RPC_PORT = 8545;
const CHAIN_ID = 31337;
const LOCAL_DEPLOYMENT = path.join(CONTRACTS_DIR, "deployments", "local.json");
const FRONTEND_DEPLOYMENT = path.join(ROOT, "src", "contracts", "deployments.ts");
const ARTIFACT_FILES = [LOCAL_DEPLOYMENT, FRONTEND_DEPLOYMENT];

const DEV_ACCOUNTS = {
  admin: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
  insurer: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
  verifier: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
  customer: "0x90F79bf6EB2c4f870365E785982E1f101E93b906",
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function childEnv() {
  const env = { ...process.env };
  delete env.ADMIN_ADDRESS;
  delete env.PAYOUT_ASSET_ADDRESS;
  env.DOTENV_CONFIG_PATH = EMPTY_ENV_FILE;
  env.HARDHAT_DISABLE_TELEMETRY_PROMPT = "true";
  return env;
}

function npmInvocation(script) {
  if (process.platform === "win32") {
    return {
      command: process.env.ComSpec ?? "cmd.exe",
      args: ["/d", "/s", "/c", `npm run ${script}`],
    };
  }
  return { command: "npm", args: ["run", script] };
}

function runContractScript(script) {
  const { command, args } = npmInvocation(script);
  const result = spawnSync(command, args, {
    cwd: CONTRACTS_DIR,
    env: childEnv(),
    stdio: "inherit",
  });

  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`npm run ${script} failed with exit code ${result.status}`);
  }
}

function readPid() {
  try {
    const value = Number(fs.readFileSync(PID_FILE, "utf8").trim());
    return Number.isInteger(value) && value > 0 ? value : undefined;
  } catch {
    return undefined;
  }
}

function isProcessAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function isPortOpen() {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: RPC_HOST, port: RPC_PORT });
    const finish = (open) => {
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(500);
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
  });
}

async function rpc(method, params = []) {
  const response = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(1500),
  });

  if (!response.ok) {
    throw new Error(`RPC ${method} returned HTTP ${response.status}`);
  }

  const payload = await response.json();
  if (payload.error) {
    throw new Error(payload.error.message ?? JSON.stringify(payload.error));
  }
  return payload.result;
}

function logTail(lineCount = 20) {
  try {
    const lines = fs.readFileSync(LOG_FILE, "utf8").split(/\r?\n/);
    return lines.slice(-lineCount).join("\n");
  } catch {
    return "";
  }
}

async function waitForRpc(timeoutMs = 120_000) {
  const deadline = Date.now() + timeoutMs;
  let lastError;

  while (Date.now() < deadline) {
    try {
      const chainId = Number(BigInt(await rpc("eth_chainId")));
      if (chainId !== CHAIN_ID) {
        throw new Error(`RPC chainId is ${chainId}; expected ${CHAIN_ID}`);
      }
      return;
    } catch (error) {
      lastError = error;
      await sleep(500);
    }
  }

  throw new Error(
    `Timed out waiting for ${RPC_URL}. Last error: ${
      lastError instanceof Error ? lastError.message : String(lastError)
    }\n${logTail()}`,
  );
}

async function startNode() {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.writeFileSync(EMPTY_ENV_FILE, "");

  const existingPid = readPid();
  if (existingPid && isProcessAlive(existingPid)) {
    throw new Error(
      `Hardhat node is already running with PID ${existingPid}. Run "npm run chain:down" first.`,
    );
  }
  fs.rmSync(PID_FILE, { force: true });

  if (await isPortOpen()) {
    throw new Error(
      `Port ${RPC_PORT} is already in use. Stop the existing process before running chain:up.`,
    );
  }

  fs.writeFileSync(LOG_FILE, "");
  const logFd = fs.openSync(LOG_FILE, "a");
  const { command, args } = npmInvocation("node");
  const child = spawn(command, args, {
    cwd: CONTRACTS_DIR,
    env: childEnv(),
    detached: true,
    windowsHide: true,
    stdio: ["ignore", logFd, logFd],
  });

  child.unref();
  fs.closeSync(logFd);

  if (!child.pid) {
    throw new Error("Failed to start the Hardhat node process");
  }

  fs.writeFileSync(PID_FILE, `${child.pid}\n`);
  console.log(`Hardhat node starting with PID ${child.pid}...`);

  try {
    await waitForRpc();
  } catch (error) {
    await stopNode(true);
    throw error;
  }

  console.log(`Hardhat node ready at ${RPC_URL} (chainId ${CHAIN_ID}).`);
}

async function stopNode(quiet = false) {
  const pid = readPid();
  fs.rmSync(PID_FILE, { force: true });

  if (!pid) {
    if (!quiet) console.log("No Hardhat node PID file found; nothing to stop.");
    return;
  }

  if (!isProcessAlive(pid)) {
    if (!quiet) console.log(`Hardhat node PID ${pid} is not running.`);
    return;
  }

  if (process.platform === "win32") {
    const result = spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], {
      stdio: quiet ? "ignore" : "inherit",
    });
    if (result.error) throw result.error;
  } else {
    try {
      process.kill(-pid, "SIGTERM");
    } catch {
      try {
        process.kill(pid, "SIGTERM");
      } catch {
        // The process exited between the liveness check and the signal.
      }
    }
  }

  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (!(await isPortOpen())) break;
    await sleep(250);
  }

  if (!quiet) {
    console.log(`Stopped Hardhat node (PID ${pid}) and finished chain cleanup.`);
  }
}

function snapshotArtifacts() {
  return ARTIFACT_FILES.map((file) => ({
    file,
    content: fs.existsSync(file) ? fs.readFileSync(file, "utf8") : undefined,
  }));
}

function restoreArtifacts(snapshot) {
  for (const entry of snapshot) {
    if (entry.content === undefined) {
      fs.rmSync(entry.file, { force: true });
    } else {
      fs.writeFileSync(entry.file, entry.content, "utf8");
    }
  }
}

function readDeployment() {
  return JSON.parse(fs.readFileSync(LOCAL_DEPLOYMENT, "utf8"));
}

function assertAddressParity(snapshot, deployment) {
  const baseline = snapshot.find((entry) => entry.file === LOCAL_DEPLOYMENT);
  if (!baseline?.content) return;

  const previous = JSON.parse(baseline.content);
  const expected = previous.addresses ?? {};
  const actual = deployment.addresses ?? {};
  const names = new Set([...Object.keys(expected), ...Object.keys(actual)]);

  for (const name of names) {
    const before = typeof expected[name] === "string" ? expected[name].toLowerCase() : undefined;
    const after = typeof actual[name] === "string" ? actual[name].toLowerCase() : undefined;
    if (before !== after) {
      throw new Error(
        `Deployment address mismatch for ${name}: checked-in ${before ?? "missing"}, fresh ${after ?? "missing"}`,
      );
    }
  }
}

function printSummary(deployment) {
  const addresses = deployment.addresses ?? {};
  console.log("");
  console.log("=== ClaimChain local chain ready ===");
  console.log(`Chain ID: ${CHAIN_ID}`);
  console.log(`RPC URL:  ${RPC_URL}`);
  console.log(`Node PID: ${readPid() ?? "unknown"}`);
  console.log("");
  console.log("Hardhat role accounts:");
  console.log(`  #0 admin:    ${DEV_ACCOUNTS.admin}`);
  console.log(`  #1 insurer:  ${DEV_ACCOUNTS.insurer}`);
  console.log(`  #2 verifier: ${DEV_ACCOUNTS.verifier}`);
  console.log(`  #3 customer: ${DEV_ACCOUNTS.customer}`);
  console.log("");
  console.log("Contract addresses:");
  for (const name of [
    "RoleManager",
    "PolicyRegistry",
    "ClaimRegistry",
    "PayoutVault",
    "MockUSDC",
    "PayoutAsset",
  ]) {
    console.log(`  ${name}: ${addresses[name] ?? "missing"}`);
  }
  console.log("");
  console.log("Set these environment variables for the frontend:");
  console.log("  NEXT_PUBLIC_DATA_SOURCE=chain");
  console.log(`  NEXT_PUBLIC_CHAIN_ID=${CHAIN_ID}`);
  console.log(`  NEXT_PUBLIC_RPC_URL=${RPC_URL}`);
  console.log("");
  console.log('Run "npm run chain:down" to stop the node.');
}

async function up() {
  const snapshot = snapshotArtifacts();
  let started = false;

  try {
    await startNode();
    started = true;

    runContractScript("deploy:local");
    runContractScript("setup:local");
    runContractScript("seed:local");
    runContractScript("export:abi");

    const deployment = readDeployment();
    assertAddressParity(snapshot, deployment);
    printSummary(deployment);

    restoreArtifacts(snapshot);
    console.log("Deployment artifacts preserved: addresses match the checked-in local deployment.");
  } catch (error) {
    if (started) await stopNode(true);
    restoreArtifacts(snapshot);
    throw error;
  }
}

async function main() {
  const action = process.argv[2] ?? "up";

  if (action === "down") {
    await stopNode();
    return;
  }

  if (action !== "up") {
    throw new Error(`Unknown action "${action}". Use "up" or "down".`);
  }

  await up();
}

main().then(
  () => {
    setTimeout(() => process.exit(0), 100);
  },
  (error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`chain:${process.argv[2] ?? "up"} failed: ${message}`);
    setTimeout(() => process.exit(1), 100);
  },
);
