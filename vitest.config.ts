import { defineConfig } from "vitest/config";
import path from "node:path";

// Os cálculos de turno e de "dia de produção" usam o relógio local da fábrica.
process.env.TZ = "America/Sao_Paulo";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
});
