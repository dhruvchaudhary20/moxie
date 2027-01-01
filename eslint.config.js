const { defineConfig } = require("eslint/config");
const expo = require("eslint-config-expo/flat");
module.exports = defineConfig([
  expo,
  {
    ignores: [
      "src/generated/**",
      "dist/**",
      "vendor/**",
      "artifacts/**",
      ".tools/**",
      "server/data/**",
      "src/inference/bridge.js",
    ],
  },
]);
