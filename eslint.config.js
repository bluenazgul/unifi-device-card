import js from "@eslint/js";
import globals from "globals";

export default [
  {
    files: ["src/**/*.js", "tests/**/*.mjs", "scripts/**/*.mjs", "build.js"],
    rules: {
      ...js.configs.recommended.rules,
      "no-duplicate-imports": "error",
      "no-unreachable-loop": "error",
      "no-unused-expressions": "error",
      "no-promise-executor-return": "error",
    },
  },
  {
    files: ["src/**/*.js"],
    languageOptions: {
      globals: { ...globals.browser, __VERSION__: "readonly" },
    },
  },
  {
    files: ["tests/**/*.mjs", "scripts/**/*.mjs", "build.js"],
    languageOptions: { globals: globals.nodeBuiltin },
  },
  {
    files: ["tests/**/*.mjs"],
    languageOptions: { globals: { document: "readonly", window: "readonly" } },
  },
];
