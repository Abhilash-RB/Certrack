import js from "@eslint/js";
import globals from "globals";
export default [
  { ignores: ["node_modules/**", "uploads/**"] },
  {
    ...js.configs.recommended,
    files: ["src/**/*.js", "test/**/*.js"],
    languageOptions: { globals: globals.node },
    rules: {
      "no-unused-vars": [
        "error",
        { args: "none", varsIgnorePattern: "^password_hash$" },
      ],
      "no-empty": ["error", { allowEmptyCatch: true }],
    },
  },
];
