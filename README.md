# not-vine

Unofficial command-line tool for Filevine API gateway work.

This is a small, agent-friendly CLI in the same spirit as `not-manage`: it favors safe defaults, JSON output, explicit write confirmation, and a raw request escape hatch while the higher-level Filevine commands mature.

## Status

`not-vine` is an early scaffold. It implements Filevine's service-account personal access token flow and a handful of read helpers. Treat it as a thin operator tool, not a full Filevine SDK.

## Install

```sh
npm install -g not-vine
```

For local development:

```sh
npm install
npm link
```

## Authentication

Filevine's gateway PAT flow needs:

- a Filevine client ID
- a Filevine client secret
- a Filevine personal access token

Configure once:

```sh
not-vine setup \
  --region us \
  --client-id "$FILEVINE_CLIENT_ID" \
  --client-secret "$FILEVINE_CLIENT_SECRET" \
  --pat "$FILEVINE_PAT"
```

Then exchange the PAT for a bearer token and store the first discovered org/user IDs:

```sh
not-vine auth login
not-vine auth status
```

Environment variables override stored config:

```sh
FILEVINE_CLIENT_ID=...
FILEVINE_CLIENT_SECRET=...
FILEVINE_PAT=...
FILEVINE_ORG_ID=...
FILEVINE_USER_ID=...
```

The stored config lives at `~/.not-vine/config.json` with file mode `0600`.

## Commands

```sh
not-vine projects list --query limit=10
not-vine projects get 12345
not-vine contacts list --query search=Smith
not-vine tasks list --query projectId=12345
not-vine documents list --query projectId=12345
not-vine project-types list
not-vine collections list --project-id 12345 --selector Depositions
```

Raw requests are available for endpoints that do not have first-class helpers:

```sh
not-vine request GET /projects --query limit=10
not-vine request POST /projects/12345/notes --body-file note.json --dry-run
not-vine request POST /projects/12345/notes --body-file note.json --write
```

Write methods require `--write`; use `--dry-run` to preview the URL and method.

## Agent Mode

```sh
not-vine --agent agent-context
```

`--agent` enables compact JSON and no-input defaults so another agent can safely inspect available commands.

## Filevine Notes

Filevine's current support docs describe:

- service-account gateway auth through `https://identity.filevine.com/connect/token`
- `GetUserOrgsWithToken` to discover the user/org IDs required for later gateway requests
- `Authorization`, `x-fv-orgid`, and `x-fv-userid` headers on subsequent API calls
- rate-limit headers named `RateLimit-Limit` and `RateLimit-Remaining`

The public Stoplight docs also expose an Export action for the original JSON configuration, but the raw export URL is not stable from static HTML. This repo intentionally starts narrow rather than mirroring the whole API.

## Development

```sh
npm run check
npm run pack:check
```
