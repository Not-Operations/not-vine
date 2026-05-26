const assert = require("node:assert/strict");
const test = require("node:test");

const { parseOptions, readFlagOption, readStringOption } = require("../src/options");

test("parseOptions handles inline and separated values", () => {
  const { parsed, positional } = parseOptions([
    "GET",
    "/projects",
    "--query",
    "limit=10",
    "--body={\"name\":\"Test\"}",
    "--write",
  ]);

  assert.deepEqual(positional, ["GET", "/projects"]);
  assert.equal(readStringOption(parsed, "query"), "limit=10");
  assert.equal(readStringOption(parsed, "body"), "{\"name\":\"Test\"}");
  assert.equal(readFlagOption(parsed, "write"), true);
});
