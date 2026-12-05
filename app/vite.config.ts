/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { buildAgentRegistration } from "./agent-registration";

/** Serves (dev) and emits (build) the keeper's ERC-8004 registration file from env vars. */
function agentRegistration(env: Record<string, string>): Plugin {
  const paths = ["/agents/diviso-keeper.json", "/.well-known/agent-registration.json"];
  const json = () => JSON.stringify(buildAgentRegistration({ ...process.env, ...env }), null, 2) + "\n";
  return {
    name: "diviso-agent-registration",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url && paths.includes(req.url.split("?")[0])) {
          res.setHeader("content-type", "application/json");
          res.end(json());
          return;
        }
        next();
      });
    },
    generateBundle() {
      for (const p of paths) this.emitFile({ type: "asset", fileName: p.slice(1), source: json() });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ["VITE_", "VERCEL_"]);
  return {
    plugins: [react(), tailwindcss(), agentRegistration(env)],
    build: { target: "es2022", chunkSizeWarningLimit: 2500 },
    test: {
      environment: "node",
      include: ["src/**/*.test.ts"],
    },
  };
});
