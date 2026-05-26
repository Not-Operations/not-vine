const assert = require("node:assert/strict");
const test = require("node:test");

const { runCommand, __private } = require("../src/cli");

test("global agent flag implies compact json defaults", () => {
  assert.deepEqual(__private.readGlobalFlags(["--agent"]), {
    agent: true,
    compact: true,
    json: true,
    noInput: true,
    yes: true,
  });
});

test("agent-context returns advertised command metadata", async () => {
  const context = await runCommand(["agent-context"], { compact: true, json: true });
  assert.equal(context.package, "not-vine");
  assert.equal(context.command, "not-vine");
  assert.ok(context.resources.projects);
});
