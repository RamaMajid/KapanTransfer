import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
// Reuse esbuild shipped alongside tsx without adding an extra direct dependency
const tsxEntry = require.resolve("tsx");
const tsxRequire = createRequire(tsxEntry);
const esbuild = tsxRequire("esbuild");

await esbuild.build({
  entryPoints: [path.resolve("src/worker/index.ts")],
  bundle: true,
  platform: "node",
  target: "node22",
  format: "cjs",
  outfile: path.resolve("dist/worker/index.js"),
  packages: "external",
  sourcemap: false,
  alias: {
    "@": path.resolve("src"),
  },
});

console.log("[worker:build] Bundled dist/worker/index.js successfully");
