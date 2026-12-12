import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import net from "node:net";
import path from "node:path";

const host = "127.0.0.1";
const projectRoot = fileURLToPath(new URL("..", import.meta.url));
const startupTimeoutMs = 30_000;
const shutdownTimeoutMs = 5_000;

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function reserveFreePort() {
  const reservation = net.createServer();

  await new Promise((resolve, reject) => {
    reservation.once("error", reject);
    reservation.listen(0, host, resolve);
  });

  const address = reservation.address();
  if (!address || typeof address === "string") {
    reservation.close();
    throw new Error("Could not reserve a local TCP port for the production smoke test.");
  }

  await new Promise((resolve, reject) => {
    reservation.close((error) => (error ? reject(error) : resolve()));
  });

  return address.port;
}

function watchExit(child) {
  return new Promise((resolve) => {
    child.once("exit", (code, signal) => resolve({ code, signal }));
  });
}

function captureOutput(stream, target, append) {
  stream.on("data", (chunk) => {
    const output = chunk.toString();
    append(output);
    target.write(output);
  });
}

async function waitForServer(baseUrl, child, readOutput) {
  const deadline = Date.now() + startupTimeoutMs;

  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(
        `Next production server exited before becoming ready ` +
          `(code ${child.exitCode ?? "none"}, signal ${child.signalCode ?? "none"}).\n${readOutput()}`,
      );
    }

    try {
      await fetch(`${baseUrl}/api/health`, {
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(1_500),
      });
      return;
    } catch {
      await delay(250);
    }
  }

  throw new Error(
    `Next production server did not respond within ${startupTimeoutMs} ms.\n${readOutput()}`,
  );
}

async function runSmoke(baseUrl) {
  const smokeScript = path.join(projectRoot, "scripts", "smoke-deployment.mjs");
  const child = spawn(process.execPath, [smokeScript, "--base-url", baseUrl], {
    cwd: projectRoot,
    env: process.env,
    stdio: "inherit",
    windowsHide: true,
  });
  const { code, signal } = await watchExit(child);

  if (code !== 0) {
    throw new Error(
      `Deployment smoke failed${signal ? ` after signal ${signal}` : ` with code ${code}`}.`,
    );
  }
}

async function canConnect(port) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    const finish = (connected) => {
      socket.destroy();
      resolve(connected);
    };

    socket.setTimeout(500, () => finish(false));
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
  });
}

async function stopServer(child, exitPromise, port) {
  if (child.exitCode === null && child.signalCode === null) {
    child.kill("SIGTERM");
    const result = await Promise.race([
      exitPromise,
      delay(shutdownTimeoutMs).then(() => null),
    ]);

    if (!result && child.exitCode === null && child.signalCode === null) {
      child.kill("SIGKILL");
      await exitPromise;
    }
  }

  const deadline = Date.now() + shutdownTimeoutMs;
  while (Date.now() < deadline) {
    if (!(await canConnect(port))) {
      return;
    }
    await delay(100);
  }

  throw new Error(`Production smoke server left port ${port} listening after shutdown.`);
}

const port = await reserveFreePort();
const baseUrl = `http://${host}:${port}`;
const nextBin = path.join(projectRoot, "node_modules", "next", "dist", "bin", "next");
let capturedOutput = "";
const nextProcess = spawn(
  process.execPath,
  [nextBin, "start", "-H", host, "-p", String(port)],
  {
    cwd: projectRoot,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  },
);
const nextExit = watchExit(nextProcess);
const appendOutput = (output) => {
  capturedOutput = `${capturedOutput}${output}`.slice(-12_000);
};

captureOutput(nextProcess.stdout, process.stdout, appendOutput);
captureOutput(nextProcess.stderr, process.stderr, appendOutput);

let smokePassed = false;
try {
  await waitForServer(baseUrl, nextProcess, () => capturedOutput);
  await runSmoke(baseUrl);
  smokePassed = true;
} finally {
  await stopServer(nextProcess, nextExit, port);
}

if (smokePassed) {
  console.log(
    JSON.stringify(
      {
        baseUrl,
        paidGeneration: false,
        portReleased: true,
        productionSmoke: "passed",
      },
      null,
      2,
    ),
  );
}
