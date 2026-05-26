#!/usr/bin/env node

const { main } = require("../src/cli");

main(process.argv.slice(2)).catch((error) => {
  const { reportError } = require("../src/errors");
  const json = process.argv.includes("--json") || process.argv.includes("--agent");
  process.exitCode = reportError(error, { json });
});
