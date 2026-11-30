import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { startSyntheticSupabaseServer } from "./supabase-mock-server.mjs";

const SUPABASE_PORT = Number(process.env.SYNTHETIC_SUPABASE_PORT || 54321);
const NEXT_PORT = Number(process.env.E2E_PORT || 3000);
const BASE_URL = `http://127.0.0.1:${NEXT_PORT}`;

async function waitForReady(url, timeoutMs = 45_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return;
    } catch {
      // keep polling
    }
    await delay(300);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function main() {
  const { server } = await startSyntheticSupabaseServer(SUPABASE_PORT);
  const nextEnv = {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${SUPABASE_PORT}`,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "synthetic-e2e-publishable-key",
    SUPABASE_SERVICE_ROLE_KEY: "synthetic-e2e-service-role-key",
    PORT: String(NEXT_PORT),
    HOSTNAME: "127.0.0.1",
  };

  const nextProc = spawn("npx", ["next", "start", "-p", String(NEXT_PORT), "-H", "127.0.0.1"], {
    env: nextEnv,
    stdio: "inherit",
  });

  try {
    await waitForReady(`${BASE_URL}/login`);
    const auditCode = await new Promise((resolve) => {
      const child = spawn("node", ["tests/e2e/ui-audit.mjs"], {
        env: { ...nextEnv, E2E_BASE_URL: BASE_URL },
        stdio: "inherit",
      });
      child.on("exit", (code) => resolve(code ?? 1));
    });
    process.exitCode = auditCode;
  } finally {
    nextProc.kill("SIGTERM");
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  if (process.env.GITHUB_ACTIONS) {
    const msg = err instanceof Error ? err.message.split("\n")[0] : String(err);
    console.log(`::error title=UI Audit Runner Error::${msg.slice(0, 400)}`);
  }
  process.exit(1);
});
