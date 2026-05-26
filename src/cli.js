const { version } = require("../package.json");
const { UsageError } = require("./errors");
const { hasFlag, parseOptions, readBooleanOption, readFlagOption, readStringOption } = require("./options");
const { agentContext, authStatus, authenticateWithPat, rawRequest, revoke, setup } = require("./commands");
const { getResourceMetadata, getResourceNames, runResourceCommand } = require("./resources");

const HELP_FLAGS = new Set(["-h", "--help"]);
const VERSION_FLAGS = new Set(["-v", "--version"]);
const GLOBAL_BOOLEAN_FLAGS = new Set(["agent", "compact", "json", "no-input", "yes"]);

function parseGlobalBoolean(value, flagName) {
  if (value === undefined || value === "") {
    return true;
  }
  if (value === "true") {
    return true;
  }
  if (value === "false") {
    return false;
  }
  throw new UsageError(`\`--${flagName}\` must be \`true\` or \`false\`.`, {
    code: "invalid_global_flag",
  });
}

function readGlobalFlags(args) {
  const values = {
    agent: false,
    compact: false,
    json: false,
    noInput: false,
    yes: false,
  };

  for (let index = 0; index < args.length; index += 1) {
    const token = args[index];
    if (!token.startsWith("--")) {
      continue;
    }

    const [flagName, inlineValue] = token.slice(2).split("=", 2);
    if (!GLOBAL_BOOLEAN_FLAGS.has(flagName)) {
      continue;
    }

    let value = inlineValue;
    if (value === undefined && (args[index + 1] === "true" || args[index + 1] === "false")) {
      value = args[index + 1];
      index += 1;
    }

    values[flagName.replace(/-([a-z])/g, (_match, char) => char.toUpperCase())] =
      parseGlobalBoolean(value, flagName);
  }

  if (values.agent) {
    values.compact = true;
    values.json = true;
    values.noInput = true;
    values.yes = true;
  }

  return {
    agent: values.agent,
    compact: values.compact,
    json: values.json,
    noInput: values.noInput,
    yes: values.yes,
  };
}

function printRootHelp() {
  console.log(`not-vine ${version}`);
  console.log("");
  console.log("Usage:");
  console.log("  not-vine setup --client-id ... --client-secret ... --pat ...");
  console.log("  not-vine auth login");
  console.log("  not-vine auth status");
  console.log("  not-vine request <method> <path> [--query key=value] [--body '{...}']");
  console.log("  not-vine <resource> list|get [options]");
  console.log("");
  console.log("Resources:");
  getResourceNames().forEach((name) => {
    console.log(`  ${name.padEnd(14, " ")} ${getResourceMetadata(name).description}`);
  });
  console.log("");
  console.log("Global flags:");
  console.log("  --agent       JSON, compact, no-input defaults for agent use");
  console.log("  --json        JSON output");
  console.log("  --compact     Compact JSON output");
}

function printResourceHelp(name) {
  const metadata = getResourceMetadata(name);
  if (!metadata) {
    throw new UsageError(`Unknown resource "${name}".`, { code: "unknown_resource" });
  }
  console.log(`not-vine ${name}`);
  console.log("");
  console.log(metadata.description);
  console.log("");
  console.log("Usage:");
  console.log(`  not-vine ${name} list [--query key=value]`);
  if (metadata.getPath) {
    console.log(`  not-vine ${name} get <id> [--query key=value]`);
  }
  if (metadata.examples?.length) {
    console.log("");
    console.log("Examples:");
    metadata.examples.forEach((example) => console.log(`  ${example}`));
  }
}

function printOutput(value, flags) {
  if (value === undefined) {
    return;
  }
  const spaces = flags.compact ? 0 : 2;
  console.log(JSON.stringify(value, null, spaces));
}

function readCommonOptions(parsed) {
  return {
    apiBaseUrl: readStringOption(parsed, "api-base-url"),
    body: readStringOption(parsed, "body"),
    bodyFile: readStringOption(parsed, "body-file"),
    clientId: readStringOption(parsed, "client-id"),
    clientSecret: readStringOption(parsed, "client-secret"),
    dryRun: readFlagOption(parsed, "dry-run"),
    identityBaseUrl: readStringOption(parsed, "identity-base-url"),
    orgId: readStringOption(parsed, "org-id"),
    pat: readStringOption(parsed, "pat"),
    projectId: readStringOption(parsed, "project-id"),
    query: readStringOption(parsed, "query"),
    region: readStringOption(parsed, "region"),
    selector: readStringOption(parsed, "selector"),
    userId: readStringOption(parsed, "user-id"),
    userOrgsUrl: readStringOption(parsed, "user-orgs-url"),
    write: readFlagOption(parsed, "write"),
    yes: readBooleanOption(parsed, "yes"),
  };
}

async function runCommand(args, flags) {
  if (args.length === 0 || hasFlag(args, ...HELP_FLAGS)) {
    printRootHelp();
    return undefined;
  }
  if (args.some((arg) => VERSION_FLAGS.has(arg))) {
    return { version };
  }

  const [command, subcommand, ...rest] = args;

  if (command === "setup") {
    const { parsed } = parseOptions(args.slice(1));
    const options = readCommonOptions(parsed);
    return setup(options);
  }

  if (command === "auth") {
    const { parsed } = parseOptions(rest);
    const options = readCommonOptions(parsed);
    if (subcommand === "login") {
      return authenticateWithPat();
    }
    if (subcommand === "status" || !subcommand) {
      return authStatus();
    }
    if (subcommand === "revoke") {
      if (!flags.yes && !options.yes) {
        throw new UsageError("`auth revoke` requires `--yes`.", {
          code: "confirmation_required",
        });
      }
      return revoke();
    }
  }

  if (command === "agent-context") {
    return agentContext();
  }

  if (command === "request") {
    const { parsed, positional } = parseOptions(rest);
    const options = readCommonOptions(parsed);
    return rawRequest({
      ...options,
      method: subcommand,
      path: positional[0],
    });
  }

  if (getResourceMetadata(command)) {
    if (HELP_FLAGS.has(subcommand)) {
      printResourceHelp(command);
      return undefined;
    }
    const { parsed, positional } = parseOptions(rest);
    const options = readCommonOptions(parsed);
    return runResourceCommand(command, subcommand, positional, options);
  }

  throw new UsageError(`Unknown command "${command}".`, {
    code: "unknown_command",
    hint: "Run `not-vine --help`.",
  });
}

async function main(args = process.argv.slice(2)) {
  const flags = readGlobalFlags(args);
  const filteredArgs = args.filter((arg) => {
    if (!arg.startsWith("--")) {
      return true;
    }
    const [flagName] = arg.slice(2).split("=", 2);
    return !GLOBAL_BOOLEAN_FLAGS.has(flagName);
  });
  const output = await runCommand(filteredArgs, flags);
  printOutput(output, flags);
}

module.exports = {
  main,
  runCommand,
  __private: {
    readCommonOptions,
    readGlobalFlags,
  },
};
