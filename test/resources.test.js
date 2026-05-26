const assert = require("node:assert/strict");
const test = require("node:test");

const { getResourceNames, RESOURCE_METADATA } = require("../src/resources");

test("expected starter resources are advertised", () => {
  assert.deepEqual(getResourceNames(), [
    "projects",
    "contacts",
    "tasks",
    "documents",
    "project-types",
    "collections",
  ]);
});

test("collections path requires project ID and selector", () => {
  const path = RESOURCE_METADATA.collections.listPath(null, {
    projectId: "123",
    selector: "Depositions",
  });
  assert.equal(path, "/Projects/123/Collections/Depositions");
});
