const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");

const { DEFAULT_REGION, REGIONS } = require("./constants");

const CONFIG_DIR = process.env.NOT_VINE_CONFIG_DIR || path.join(os.homedir(), ".not-vine");
const CONFIG_PATH = path.join(CONFIG_DIR, "config.json");

function normalizeRegion(regionInput = DEFAULT_REGION) {
  const region = String(regionInput || DEFAULT_REGION).trim().toLowerCase();
  if (!REGIONS[region]) {
    throw new Error(`Unsupported Filevine region "${regionInput}". Use "us" or "ca".`);
  }
  return region;
}

function resolveRegion(regionInput) {
  const region = normalizeRegion(regionInput);
  return {
    region,
    ...REGIONS[region],
  };
}

function redactedConfig(config) {
  if (!config) {
    return null;
  }
  return {
    ...config,
    clientSecret: config.clientSecret ? "[stored]" : null,
    pat: config.pat ? "[stored]" : null,
    tokenSet: config.tokenSet ? {
      tokenType: config.tokenSet.tokenType,
      expiresAt: config.tokenSet.expiresAt,
      hasAccessToken: Boolean(config.tokenSet.accessToken),
    } : null,
  };
}

async function readConfig() {
  try {
    const text = await fs.readFile(CONFIG_PATH, "utf8");
    return JSON.parse(text);
  } catch (error) {
    if (error.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

async function writeConfig(config) {
  await fs.mkdir(CONFIG_DIR, { recursive: true, mode: 0o700 });
  await fs.writeFile(CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
  await fs.chmod(CONFIG_PATH, 0o600);
}

async function saveConfig(input) {
  const existing = await readConfig();
  const regionInfo = resolveRegion(input.region || existing?.region || DEFAULT_REGION);
  const config = {
    region: regionInfo.region,
    identityBaseUrl: input.identityBaseUrl || existing?.identityBaseUrl || regionInfo.identityBaseUrl,
    apiBaseUrl: input.apiBaseUrl || existing?.apiBaseUrl || regionInfo.apiBaseUrl,
    userOrgsUrl: input.userOrgsUrl || existing?.userOrgsUrl || regionInfo.userOrgsUrl,
    clientId: input.clientId || existing?.clientId || null,
    clientSecret: input.clientSecret || existing?.clientSecret || null,
    pat: input.pat || existing?.pat || null,
    orgId: input.orgId || existing?.orgId || null,
    userId: input.userId || existing?.userId || null,
    tokenSet: input.tokenSet || existing?.tokenSet || null,
  };
  await writeConfig(config);
  return config;
}

function readEnvConfig() {
  const regionInfo = resolveRegion(process.env.FILEVINE_REGION || DEFAULT_REGION);
  return {
    region: regionInfo.region,
    identityBaseUrl: process.env.FILEVINE_IDENTITY_BASE_URL || regionInfo.identityBaseUrl,
    apiBaseUrl: process.env.FILEVINE_API_BASE_URL || regionInfo.apiBaseUrl,
    userOrgsUrl: process.env.FILEVINE_USER_ORGS_URL || regionInfo.userOrgsUrl,
    clientId: process.env.FILEVINE_CLIENT_ID || null,
    clientSecret: process.env.FILEVINE_CLIENT_SECRET || null,
    pat: process.env.FILEVINE_PAT || null,
    orgId: process.env.FILEVINE_ORG_ID || null,
    userId: process.env.FILEVINE_USER_ID || null,
    tokenSet: process.env.FILEVINE_ACCESS_TOKEN ? {
      tokenType: "Bearer",
      accessToken: process.env.FILEVINE_ACCESS_TOKEN,
      expiresAt: null,
    } : null,
  };
}

function mergeConfig(storedConfig, envConfig) {
  return {
    ...(storedConfig || {}),
    ...Object.fromEntries(
      Object.entries(envConfig).filter(([, value]) => value !== null && value !== undefined)
    ),
  };
}

async function getConfig() {
  return mergeConfig(await readConfig(), readEnvConfig());
}

async function requireConfig() {
  const config = await getConfig();
  if (!config.clientId || !config.clientSecret) {
    throw new Error("Filevine client credentials are missing. Run `not-vine setup` or set FILEVINE_CLIENT_ID and FILEVINE_CLIENT_SECRET.");
  }
  return config;
}

async function clearConfig() {
  await fs.rm(CONFIG_PATH, { force: true });
}

async function saveTokenSet(tokenSetInput) {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const expiresIn = Number(tokenSetInput.expires_in || tokenSetInput.expiresIn || 0);
  const tokenSet = {
    tokenType: tokenSetInput.token_type || tokenSetInput.tokenType || "Bearer",
    accessToken: tokenSetInput.access_token || tokenSetInput.accessToken,
    refreshToken: tokenSetInput.refresh_token || tokenSetInput.refreshToken || null,
    scope: tokenSetInput.scope || null,
    expiresAt: expiresIn > 0 ? nowSeconds + expiresIn : tokenSetInput.expiresAt || null,
  };
  if (!tokenSet.accessToken) {
    throw new Error("Filevine token response is missing access_token.");
  }
  return saveConfig({ tokenSet });
}

module.exports = {
  CONFIG_PATH,
  clearConfig,
  getConfig,
  normalizeRegion,
  readConfig,
  redactedConfig,
  requireConfig,
  saveConfig,
  saveTokenSet,
};
