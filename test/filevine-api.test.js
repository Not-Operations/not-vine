const assert = require("node:assert/strict");
const test = require("node:test");

const { buildUrl, extractFirstUserOrg, parseQuery, __private } = require("../src/filevine-api");

const config = {
  apiBaseUrl: "https://api.filevine.io/v2",
  orgId: "org-1",
  userId: "user-1",
};

test("buildUrl joins relative API paths and query values", () => {
  assert.equal(
    buildUrl(config, "/projects", { limit: "10" }),
    "https://api.filevine.io/v2/projects?limit=10"
  );
});

test("buildUrl rejects non-HTTPS absolute URLs", () => {
  assert.throws(() => buildUrl(config, "http://example.test/projects"), /non-HTTPS/);
});

test("parseQuery accepts comma separated key value pairs", () => {
  assert.deepEqual(parseQuery("limit=10,search:Smith"), {
    limit: "10",
    search: "Smith",
  });
});

test("extractFirstUserOrg tolerates common casing variants", () => {
  assert.deepEqual(extractFirstUserOrg([{ UserID: 42, OrgID: 99 }]), {
    userId: 42,
    orgId: 99,
  });
});

test("authHeaders includes Filevine gateway headers when configured", () => {
  assert.deepEqual(__private.authHeaders(config, "token"), {
    accept: "application/json",
    authorization: "Bearer token",
    "x-fv-orgid": "org-1",
    "x-fv-userid": "user-1",
  });
});
