import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "reference/**",
    "playwright-report/**",
    "test-results/**",
    "snapshots/**",
  ]),
  {
    files: ["lib/engine/**/*.ts"],
    rules: {
      // The engine has to run in Node, in tests and in any page, so it stays free of UI frameworks.
      "no-restricted-imports": ["error", { patterns: ["react", "react-dom", "react/*", "next", "next/*", "@/components/*", "@/app/*"] }],
      // The same bouquet must give the same picture everywhere.
      "no-restricted-properties": [
        "error",
        { object: "Math", property: "random", message: "Use the seeded generator in lib/engine/rng.ts." },
        { object: "Date", property: "now", message: "Engine code takes time as an argument." },
      ],
    },
  },
]);
