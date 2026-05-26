const { ApiError, AuthError, UsageError } = require("./errors");
const { DEFAULT_SCOPE } = require("./constants");
const { requireConfig, saveConfig, saveTokenSet } = require("./store");

const READ_METHODS = new Set(["GET", "HEAD"]);
const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function sanitizeUrlForError(url) {
  try {
    const parsed = new URL(url);
    return parsed.search ? `${parsed.origin}${parsed.pathname}?[query redacted]` : parsed.toString();
  } catch (_error) {
    return "[invalid URL]";
  }
}

function summarizePayload(payload) {
  if (!payload) {
    return "";
  }
  if (typeof payload === "string") {
    return "Response body omitted.";
  }
  if (isPlainObject(payload)) {
    const code = payload.error || payload.code || payload.error_code;
    const description = payload.error_description || payload.message || payload.detail;
    if (code && description) {
      return `${code}: ${description}`;
    }
    if (code) {
      return String(code);
    }
  }
  return "Response body omitted.";
}

async function parseResponseBody(response) {
  const text = await response.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch (_error) {
    return text;
  }
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, options);
  const payload = options.method === "HEAD" ? null : await parseResponseBody(response);
  if (!response.ok) {
    const summary = summarizePayload(payload);
    throw new ApiError(
      `HTTP ${response.status} from ${sanitizeUrlForError(url)}${summary ? `. ${summary}` : ""}`,
      {
        code: "filevine_http_error",
        details: {
          status: response.status,
          url: sanitizeUrlForError(url),
        },
      }
    );
  }
  return { response, payload };
}

async function postForm(url, formFields) {
  const { payload } = await requestJson(url, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      accept: "application/json",
    },
    body: new URLSearchParams(formFields).toString(),
  });
  return payload;
}

function assertCredentials(config) {
  if (!config.clientId || !config.clientSecret || !config.pat) {
    throw new AuthError(
      "Filevine PAT authentication needs client credentials and a personal access token.",
      {
        code: "missing_filevine_auth",
        hint: "Run `not-vine setup --client-id ... --client-secret ... --pat ...`, or set FILEVINE_CLIENT_ID, FILEVINE_CLIENT_SECRET, and FILEVINE_PAT.",
      }
    );
  }
}

function tokenIsUsable(tokenSet) {
  if (!tokenSet?.accessToken) {
    return false;
  }
  if (!tokenSet.expiresAt) {
    return true;
  }
  const nowSeconds = Math.floor(Date.now() / 1000);
  return Number(tokenSet.expiresAt) - nowSeconds > 60;
}

async function requestBearerToken(config) {
  assertCredentials(config);
  return postForm(`${config.identityBaseUrl.replace(/\/$/, "")}/connect/token`, {
    token: config.pat,
    grant_type: "personal_access_token",
    scope: DEFAULT_SCOPE,
    client_id: config.clientId,
    client_secret: config.clientSecret,
  });
}

async function getValidAccessToken(config) {
  if (tokenIsUsable(config.tokenSet)) {
    return config.tokenSet.accessToken;
  }
  const tokenPayload = await requestBearerToken(config);
  const updatedConfig = await saveTokenSet(tokenPayload);
  return updatedConfig.tokenSet.accessToken;
}

function extractFirstUserOrg(payload) {
  const candidates = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.items)
      ? payload.items
      : Array.isArray(payload?.data)
        ? payload.data
        : [];

  const first = candidates[0] || payload;
  if (!isPlainObject(first)) {
    return {};
  }

  return {
    userId: first.userId || first.UserID || first.userID || first.user?.id || first.User?.ID || null,
    orgId: first.orgId || first.OrgID || first.orgID || first.org?.id || first.Org?.ID || null,
  };
}

async function fetchUserOrgs(config, accessToken) {
  const { payload } = await requestJson(config.userOrgsUrl, {
    method: "POST",
    headers: {
      accept: "application/json",
      authorization: `Bearer ${accessToken}`,
    },
  });
  return payload;
}

async function authenticateWithPat() {
  const config = await requireConfig();
  assertCredentials(config);
  const tokenPayload = await requestBearerToken(config);
  let updatedConfig = await saveTokenSet(tokenPayload);
  const userOrgs = await fetchUserOrgs(updatedConfig, updatedConfig.tokenSet.accessToken);
  const ids = extractFirstUserOrg(userOrgs);
  updatedConfig = await saveConfig({
    orgId: ids.orgId || updatedConfig.orgId,
    userId: ids.userId || updatedConfig.userId,
  });
  return {
    region: updatedConfig.region,
    apiBaseUrl: updatedConfig.apiBaseUrl,
    hasToken: Boolean(updatedConfig.tokenSet?.accessToken),
    expiresAt: updatedConfig.tokenSet?.expiresAt || null,
    userId: updatedConfig.userId || null,
    orgId: updatedConfig.orgId || null,
    userOrgs,
  };
}

function normalizeMethod(method) {
  const normalized = String(method || "").trim().toUpperCase();
  if (!READ_METHODS.has(normalized) && !WRITE_METHODS.has(normalized)) {
    throw new UsageError("Request method must be GET, HEAD, POST, PUT, PATCH, or DELETE.", {
      code: "invalid_method",
    });
  }
  return normalized;
}

function parseQuery(queryText) {
  if (!queryText) {
    return {};
  }
  return String(queryText)
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .reduce((query, part) => {
      const separatorIndex = part.search(/[:=]/);
      if (separatorIndex <= 0) {
        throw new UsageError("`--query` entries must look like `key=value`.", {
          code: "invalid_query",
        });
      }
      query[part.slice(0, separatorIndex).trim()] = part.slice(separatorIndex + 1).trim();
      return query;
    }, {});
}

function buildUrl(config, requestPath, query = {}) {
  if (!requestPath) {
    throw new UsageError("A request path is required.", { code: "missing_path" });
  }

  const baseUrl = config.apiBaseUrl.replace(/\/$/, "");
  const url = requestPath.startsWith("http://") || requestPath.startsWith("https://")
    ? new URL(requestPath)
    : new URL(`${baseUrl}${requestPath.startsWith("/") ? "" : "/"}${requestPath}`);

  if (url.protocol !== "https:") {
    throw new UsageError("Refusing to call a non-HTTPS URL.", { code: "insecure_url" });
  }

  Object.entries(query).forEach(([key, value]) => {
    url.searchParams.set(key, value);
  });

  return url.toString();
}

function authHeaders(config, accessToken) {
  const headers = {
    accept: "application/json",
    authorization: `Bearer ${accessToken}`,
  };
  if (config.orgId) {
    headers["x-fv-orgid"] = String(config.orgId);
  }
  if (config.userId) {
    headers["x-fv-userid"] = String(config.userId);
  }
  return headers;
}

async function apiRequest({ method, path, query, body, write = false, dryRun = false }) {
  const normalizedMethod = normalizeMethod(method);
  if (WRITE_METHODS.has(normalizedMethod) && write !== true && dryRun !== true) {
    throw new UsageError("Write methods require `--write`.", {
      code: "write_confirmation_required",
      hint: "Re-run with `--dry-run` to preview, or `--write` only when you intend to modify Filevine data.",
    });
  }

  const config = await requireConfig();
  const url = buildUrl(config, path, parseQuery(query));

  if (dryRun) {
    return {
      dry_run: true,
      would_send: {
        method: normalizedMethod,
        url: sanitizeUrlForError(url),
        write: WRITE_METHODS.has(normalizedMethod),
        has_body: body !== undefined,
      },
    };
  }

  const accessToken = await getValidAccessToken(config);
  const headers = authHeaders(config, accessToken);
  if (body !== undefined) {
    headers["content-type"] = "application/json";
  }

  const { response, payload } = await requestJson(url, {
    method: normalizedMethod,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  return {
    status: response.status,
    ok: response.ok,
    data: payload,
    rate_limit: {
      limit: response.headers.get("ratelimit-limit"),
      remaining: response.headers.get("ratelimit-remaining"),
    },
  };
}

module.exports = {
  apiRequest,
  authenticateWithPat,
  buildUrl,
  extractFirstUserOrg,
  getValidAccessToken,
  parseQuery,
  requestBearerToken,
  __private: {
    authHeaders,
    normalizeMethod,
    sanitizeUrlForError,
    tokenIsUsable,
  },
};
