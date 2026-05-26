const fs = require("node:fs/promises");

const { authenticateWithPat, apiRequest } = require("./filevine-api");
const { redactedConfig, clearConfig, getConfig, saveConfig } = require("./store");
const { getResourceNames, RESOURCE_METADATA } = require("./resources");

async function readJsonBody({ body, bodyFile }) {
  if (body !== undefined) {
    return JSON.parse(body);
  }
  if (!bodyFile) {
    return undefined;
  }
  const text = bodyFile === "-"
    ? await new Promise((resolve, reject) => {
        let input = "";
        process.stdin.setEncoding("utf8");
        process.stdin.on("data", (chunk) => {
          input += chunk;
        });
        process.stdin.on("end", () => resolve(input));
        process.stdin.on("error", reject);
      })
    : await fs.readFile(bodyFile, "utf8");
  return text.trim() ? JSON.parse(text) : undefined;
}

async function setup(options) {
  const config = await saveConfig({
    region: options.region,
    identityBaseUrl: options.identityBaseUrl,
    apiBaseUrl: options.apiBaseUrl,
    userOrgsUrl: options.userOrgsUrl,
    clientId: options.clientId,
    clientSecret: options.clientSecret,
    pat: options.pat,
    orgId: options.orgId,
    userId: options.userId,
  });
  return {
    configured: true,
    config: redactedConfig(config),
    note: "Credentials are stored in ~/.not-vine/config.json with mode 0600. Environment variables override stored values.",
  };
}

async function authStatus() {
  const config = await getConfig();
  return {
    configured: Boolean(config?.clientId && config?.clientSecret),
    has_pat: Boolean(config?.pat),
    has_token: Boolean(config?.tokenSet?.accessToken),
    token_expires_at: config?.tokenSet?.expiresAt || null,
    org_id: config?.orgId || null,
    user_id: config?.userId || null,
    region: config?.region || null,
    api_base_url: config?.apiBaseUrl || null,
  };
}

async function revoke() {
  await clearConfig();
  return { revoked: true };
}

async function rawRequest(options) {
  return apiRequest({
    method: options.method,
    path: options.path,
    query: options.query,
    body: await readJsonBody(options),
    write: options.write,
    dryRun: options.dryRun,
  });
}

function agentContext() {
  return {
    package: "not-vine",
    command: "not-vine",
    purpose: "Unofficial CLI for Filevine API gateway work.",
    auth: {
      primary_flow: "service-account PAT exchange",
      required_env: [
        "FILEVINE_CLIENT_ID",
        "FILEVINE_CLIENT_SECRET",
        "FILEVINE_PAT",
      ],
      optional_env: [
        "FILEVINE_REGION",
        "FILEVINE_ORG_ID",
        "FILEVINE_USER_ID",
        "FILEVINE_API_BASE_URL",
      ],
    },
    safe_defaults: {
      writes_require: "--write",
      dry_run: "not-vine request POST /path --body-file payload.json --dry-run",
      output: "JSON by default in --agent mode",
    },
    resources: Object.fromEntries(
      getResourceNames().map((name) => [
        name,
        {
          description: RESOURCE_METADATA[name].description,
          examples: RESOURCE_METADATA[name].examples,
        },
      ])
    ),
    escape_hatch: "not-vine request GET /v2/path --query key=value",
  };
}

module.exports = {
  agentContext,
  authStatus,
  authenticateWithPat,
  rawRequest,
  revoke,
  setup,
};
