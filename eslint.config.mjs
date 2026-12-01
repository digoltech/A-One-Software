// Reuse the API's TypeScript/Node rules for shared contracts and root tooling.
import apiConfig from "./apps/api/eslint.config.js";

export default [
  ...apiConfig,
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/.next/**",
      "**/.next-*/**",
      "coverage/**",
      ".husky/_/**",
    ],
  },
];
