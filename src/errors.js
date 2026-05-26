const EXIT_CODES = {
  unknown: 1,
  usage: 2,
  auth: 3,
  network: 4,
  api: 5,
};

class CliError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.name = "CliError";
    this.category = options.category || "unknown";
    this.code = options.code || this.category;
    this.exitCode = options.exitCode || EXIT_CODES[this.category] || EXIT_CODES.unknown;
    this.hint = options.hint;
    this.docsUrl = options.docsUrl;
    this.details = options.details;
  }
}

class UsageError extends CliError {
  constructor(message, options = {}) {
    super(message, { ...options, category: "usage", exitCode: EXIT_CODES.usage });
    this.name = "UsageError";
  }
}

class AuthError extends CliError {
  constructor(message, options = {}) {
    super(message, { ...options, category: "auth", exitCode: EXIT_CODES.auth });
    this.name = "AuthError";
  }
}

class ApiError extends CliError {
  constructor(message, options = {}) {
    super(message, { ...options, category: "api", exitCode: EXIT_CODES.api });
    this.name = "ApiError";
  }
}

function toErrorEnvelope(error) {
  const isCliError = error instanceof CliError;
  const envelope = {
    error: {
      code: isCliError ? error.code : "unknown",
      category: isCliError ? error.category : "unknown",
      message: error?.message || "Command failed.",
      exit_code: isCliError ? error.exitCode : EXIT_CODES.unknown,
    },
  };

  if (isCliError && error.hint) {
    envelope.error.hint = error.hint;
  }
  if (isCliError && error.docsUrl) {
    envelope.error.docs_url = error.docsUrl;
  }
  if (isCliError && error.details) {
    envelope.error.details = error.details;
  }

  return envelope;
}

function reportError(error, { json = false, stderr = process.stderr } = {}) {
  const envelope = toErrorEnvelope(error);
  if (json) {
    stderr.write(`${JSON.stringify(envelope)}\n`);
  } else {
    stderr.write(`${envelope.error.message}\n`);
    if (envelope.error.hint) {
      stderr.write(`Hint: ${envelope.error.hint}\n`);
    }
  }
  return envelope.error.exit_code;
}

module.exports = {
  ApiError,
  AuthError,
  CliError,
  EXIT_CODES,
  UsageError,
  reportError,
  toErrorEnvelope,
};
