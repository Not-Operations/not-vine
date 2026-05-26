const { UsageError } = require("./errors");
const { apiRequest } = require("./filevine-api");

const RESOURCE_METADATA = {
  projects: {
    description: "List or fetch Filevine projects.",
    listPath: "/projects",
    getPath: (id) => `/projects/${encodeURIComponent(id)}`,
    examples: [
      "not-vine projects list --query limit=10",
      "not-vine projects get 12345",
    ],
  },
  contacts: {
    description: "List or fetch contacts.",
    listPath: "/contacts",
    getPath: (id) => `/contacts/${encodeURIComponent(id)}`,
    examples: [
      "not-vine contacts list --query search=Smith",
      "not-vine contacts get 12345",
    ],
  },
  tasks: {
    description: "List or fetch tasks.",
    listPath: "/tasks",
    getPath: (id) => `/tasks/${encodeURIComponent(id)}`,
    examples: [
      "not-vine tasks list --query projectId=12345",
      "not-vine tasks get 12345",
    ],
  },
  documents: {
    description: "List or fetch documents.",
    listPath: "/documents",
    getPath: (id) => `/documents/${encodeURIComponent(id)}`,
    examples: [
      "not-vine documents list --query projectId=12345",
      "not-vine documents get 12345",
    ],
  },
  "project-types": {
    description: "List or fetch project type metadata.",
    listPath: "/ProjectTypes",
    getPath: (id) => `/ProjectTypes/${encodeURIComponent(id)}`,
    examples: [
      "not-vine project-types list",
      "not-vine project-types get 12345",
    ],
  },
  collections: {
    description: "List a project collection section by selector.",
    listPath: (_id, options) => {
      if (!options.projectId || !options.selector) {
        throw new UsageError("Collections require `--project-id` and `--selector`.", {
          code: "missing_collection_options",
        });
      }
      return `/Projects/${encodeURIComponent(options.projectId)}/Collections/${encodeURIComponent(options.selector)}`;
    },
    examples: [
      "not-vine collections list --project-id 12345 --selector Depositions",
    ],
  },
};

function getResourceNames() {
  return Object.keys(RESOURCE_METADATA);
}

function getResourceMetadata(name) {
  return RESOURCE_METADATA[name];
}

function resolvePath(pathOrBuilder, id, options) {
  return typeof pathOrBuilder === "function" ? pathOrBuilder(id, options) : pathOrBuilder;
}

async function runResourceCommand(resourceName, subcommand, args, options) {
  const metadata = getResourceMetadata(resourceName);
  if (!metadata) {
    throw new UsageError(`Unknown resource "${resourceName}".`, {
      code: "unknown_resource",
      hint: `Use one of: ${getResourceNames().join(", ")}`,
    });
  }

  if (subcommand === "list") {
    const path = resolvePath(metadata.listPath, null, options);
    return apiRequest({
      method: "GET",
      path,
      query: options.query,
      dryRun: options.dryRun,
    });
  }

  if (subcommand === "get") {
    if (!metadata.getPath) {
      throw new UsageError(`"${resourceName}" does not support get.`, {
        code: "unsupported_resource_command",
      });
    }
    const id = args[0];
    if (!id) {
      throw new UsageError(`Usage: not-vine ${resourceName} get <id>`, {
        code: "missing_resource_id",
      });
    }
    return apiRequest({
      method: "GET",
      path: resolvePath(metadata.getPath, id, options),
      query: options.query,
      dryRun: options.dryRun,
    });
  }

  throw new UsageError(`Unknown "${resourceName}" subcommand "${subcommand || ""}".`, {
    code: "unknown_resource_subcommand",
    hint: `Use: not-vine ${resourceName} list${metadata.getPath ? " | get <id>" : ""}`,
  });
}

module.exports = {
  RESOURCE_METADATA,
  getResourceMetadata,
  getResourceNames,
  runResourceCommand,
};
