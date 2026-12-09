# Softwave Restaurant API Documentation

Standalone public GraphQL documentation for the Testing and Production environments. Schema extraction uses authenticated GraphQL introspection, [SpectaQL 3.0.9](https://github.com/anvilco/spectaql), and static GitHub Pages deployment. No Laravel application, database, or backend service is part of this repository.

## Local development

Requirements: Node.js 22 LTS and npm.

```sh
npm ci
npm test
npm run build:site
```

To generate either API reference locally, set that environment's endpoint and optional token:

```sh
TESTING_GRAPHQL_URL=https://your-testing-endpoint/graphql \
TESTING_GRAPHQL_TOKEN=your-token \
npm run generate:testing

PRODUCTION_GRAPHQL_URL=https://your-production-endpoint/graphql \
PRODUCTION_GRAPHQL_TOKEN=your-token \
npm run generate:production
```

The token is optional; omit it when introspection does not require authentication. Do not put credentials in configuration files or commit them. The generator fetches and validates a candidate introspection response, renders SpectaQL into a temporary directory, and only then promotes the generated docs and schema snapshot. A failed fetch or render leaves the existing snapshot and reference intact.

The committed Testing and Production introspection snapshots and changelogs are separate. Snapshots are kept outside the Pages `site/` output, so they are not published as website assets. **Git history remains visible in a public repository**: only configure introspection endpoints whose schema, descriptions, examples, field names, and endpoint URLs are approved for public disclosure. Authentication protects schema extraction, not the public docs generated from that schema. The endpoint URL is included in its generated API reference; the Bearer token is not. SpectaQL's config uses the reserved, non-routable `https://api.example.invalid/graphql` placeholder, which the generator replaces with the matching `TESTING_GRAPHQL_URL` or `PRODUCTION_GRAPHQL_URL` before saving the reference. Supply actual endpoints through the approved API access channel.

## GitHub Actions and secrets

Add these repository **Actions secrets** under **Settings → Secrets and variables → Actions**:

| Secret | Required | Purpose |
| --- | --- | --- |
| `TESTING_GRAPHQL_URL` | Yes | Testing GraphQL HTTP endpoint |
| `TESTING_GRAPHQL_TOKEN` | No | Optional Testing Bearer token |
| `PRODUCTION_GRAPHQL_URL` | Yes | Production GraphQL HTTP endpoint |
| `PRODUCTION_GRAPHQL_TOKEN` | No | Optional Production Bearer token |

Do not echo these secrets or pass tokens as command-line arguments. The workflows expose them only to the matching environment-generation step.

Trigger Testing using **Actions → Deploy Testing API docs → Run workflow**, or send a `repository_dispatch` event with type `testing-deployed`. Trigger Production using **Actions → Deploy Production API docs → Run workflow**, or dispatch type `production-deployed`. For example:

```sh
gh api repos/softwave-house/restaurant-api-docs/dispatches \
  -f event_type=testing-deployed
```

The workflows serialize Pages deployments with one shared concurrency group. Each checks out the latest default branch, updates only its own schema snapshot, changelog, and API reference, then builds and deploys the complete site. The other environment's last successfully generated reference is therefore retained.

## GitHub Pages setup

1. In **Settings → Pages**, choose **GitHub Actions** as the build and deployment source.
2. In **Settings → Actions → General**, allow workflows to use the declared repository permissions (including `contents: write`), and ensure branch protection permits the workflow bot to persist generated state. The workflows declare `contents: write`, `pages: write`, and `id-token: write`.
3. Configure the four secrets above, then run each workflow once to generate the two references.
4. The project Pages URL is expected at `https://softwave-house.github.io/restaurant-api-docs/`. The build defaults to the `/restaurant-api-docs` base path; links on the landing page, guides, and changelog use that prefix. SpectaQL keeps its own relative assets, search, responsive layout, and navigation.

The workflows default `PAGES_BASE_PATH` to `/restaurant-api-docs`. To build for a different subpath, set the repository Actions variable `PAGES_BASE_PATH` (for example `/another-repository`). For a custom domain, set that variable to `/`, configure the domain in **Settings → Pages**, and add the DNS records GitHub provides. Do not use a `CNAME` file until the custom domain is selected.

## Schema changes and changelog

Schema comparison is independent per environment and records added, modified, or removed operations, types, fields, arguments, and enum values. Potentially incompatible changes (including removals, changed types, and newly required arguments) are marked `BREAKING`; new additions are marked `NEW`, and other updates are marked `UPDATED`.

Changes are determined by comparing the new introspection snapshot against the previous snapshot for that same environment. If no previous snapshot exists, it establishes the baseline and creates no change entries. The Changelog page also includes a collapsible full-schema catalog for each environment, built from its introspection snapshot. It lists operations, types, fields, input fields, enum values, scalars, unions, and directives alongside the separate change history. The JSON changelogs preserve each entry's original `firstPublishedAt` across unchanged regenerations. `NEW` and `UPDATED` entries are shown for seven days from publication in their environment; breaking entries remain in the changelog indefinitely. The public page is rebuilt from the two independent JSON changelogs and snapshots on each deployment.

SpectaQL's supported configuration options are documented in its [configuration example](https://github.com/anvilco/spectaql/blob/main/config-example.yml). This project uses its documented introspection-file and target-directory options; operation badges are presented on the changelog page rather than injected into SpectaQL's generated HTML.
