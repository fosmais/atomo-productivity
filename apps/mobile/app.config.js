/* eslint-disable @typescript-eslint/no-require-imports -- Expo reads this file as CommonJS */
// app.json plus the Firebase file, when it is there. It holds public identifiers (safe to commit); the service account key is not it.
const fs = require("node:fs");
const path = require("node:path");

module.exports = ({ config }) => fs.existsSync(path.join(__dirname, "google-services.json"))
  ? { ...config, android: { ...config.android, googleServicesFile: "./google-services.json" } }
  : config;
