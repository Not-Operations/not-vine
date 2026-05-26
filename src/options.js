function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function normalizeOptionName(name) {
  return String(name).replace(/^--/, "");
}

function toKebabCase(name) {
  return normalizeOptionName(name).replace(/_/g, "-");
}

function toSnakeCase(name) {
  return normalizeOptionName(name).replace(/-/g, "_");
}

function optionKeyCandidates(name) {
  const normalized = normalizeOptionName(name);
  return [...new Set([normalized, toKebabCase(normalized), toSnakeCase(normalized)])];
}

function hasFlag(args, ...flags) {
  return flags.some((flag) => args.includes(flag));
}

function appendParsedValue(parsed, key, value) {
  if (!hasOwn(parsed, key)) {
    parsed[key] = value;
    return;
  }

  if (Array.isArray(parsed[key])) {
    parsed[key].push(value);
    return;
  }

  parsed[key] = [parsed[key], value];
}

function parseOptions(args) {
  const parsed = {};
  const positional = [];

  for (let index = 0; index < args.length; index += 1) {
    const token = args[index];
    if (!token.startsWith("--")) {
      positional.push(token);
      continue;
    }

    const [rawKey, ...rest] = token.slice(2).split("=");
    const inlineValue = rest.length > 0 ? rest.join("=") : null;
    if (inlineValue !== null) {
      appendParsedValue(parsed, rawKey, inlineValue);
      continue;
    }

    const next = args[index + 1];
    if (next && !next.startsWith("--")) {
      appendParsedValue(parsed, rawKey, next);
      index += 1;
      continue;
    }

    appendParsedValue(parsed, rawKey, true);
  }

  return { parsed, positional };
}

function readOptionValues(parsedOptions, name) {
  return optionKeyCandidates(name).flatMap((candidate) => {
    if (!hasOwn(parsedOptions, candidate)) {
      return [];
    }
    return Array.isArray(parsedOptions[candidate])
      ? parsedOptions[candidate]
      : [parsedOptions[candidate]];
  });
}

function readLastOptionValue(parsedOptions, name) {
  const values = readOptionValues(parsedOptions, name);
  return values.length === 0 ? undefined : values[values.length - 1];
}

function readStringOption(parsedOptions, name) {
  const value = readLastOptionValue(parsedOptions, name);
  if (value === undefined) {
    return undefined;
  }
  if (value === true) {
    throw new Error(`\`--${toKebabCase(name)}\` requires a value.`);
  }
  return String(value);
}

function readBooleanOption(parsedOptions, name) {
  const value = readLastOptionValue(parsedOptions, name);
  if (value === undefined) {
    return undefined;
  }
  if (value === true || value === false) {
    return value;
  }
  if (String(value).toLowerCase() === "true") {
    return true;
  }
  if (String(value).toLowerCase() === "false") {
    return false;
  }
  throw new Error(`\`--${toKebabCase(name)}\` must be \`true\` or \`false\`.`);
}

function readFlagOption(parsedOptions, name) {
  return readBooleanOption(parsedOptions, name) === true;
}

module.exports = {
  hasFlag,
  parseOptions,
  readBooleanOption,
  readFlagOption,
  readStringOption,
};
