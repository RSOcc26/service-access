# service-access

Access service: the application registry, which applications each company has enabled, roles, permissions and access groups.

Part of **CompanyCentral**, a multi-tenant, cloud-native platform built for
the *Cloud Computing Services* course (RSO 2026/27, FRI UL).
See the [architecture](https://github.com/RSOcc26/.github/blob/main/docs/architecture.md) and the
[RSOcc26 organization](https://github.com/RSOcc26) for the other services.

> **Status:** baseline. The service runs with health, metrics, API docs,
> tenant-context verification, row-level security, the outbox relay and an
> idempotent consumer that stores companies from `identity.company.created`.
> API resources and the other events below are planned, not built.

## Responsibilities

- Registry of the applications on the platform (global)
- Which applications each company has enabled
- Roles and the permissions they grant, per application
- Role assignments to users and access groups
- Answering "may this user use this application in this company, with which roles?"

## Data ownership

This service owns its own PostgreSQL database; no other service reads or
writes it directly ([ADR-0001](https://github.com/RSOcc26/.github/blob/main/docs/adr/0001-multi-tenancy.md)).

Owns: application registry, company applications, roles, permissions, role assignments, access groups.

Multi-tenancy: tenants share tables. Every tenant-owned row has a `tenant_id`,
and PostgreSQL row-level security restricts each transaction to the tenant
from the verified tenant context ([ADR-0001](https://github.com/RSOcc26/.github/blob/main/docs/adr/0001-multi-tenancy.md)). The application registry is global. Everything else (enabled applications, role assignments, access groups) is tenant-scoped.

## API

The OpenAPI 3.1 contract is [`src/api/openapi.yaml`](src/api/openapi.yaml),
served at `/api-docs`. It currently defines only the operational
endpoints; resources are added contract-first, together with their
implementation.

| Interface | Description |
|---|---|
| Health | `/health/live` and `/health/ready` for Kubernetes probes |
| Metrics | `/metrics` in Prometheus format |
| API docs | `/api-docs`, the OpenAPI document |

Planned resources (through the gateway as `/api/access/v1/...`):

| Resource | Path | Purpose |
|---|---|---|
| Applications | `/v1/applications` | The registry of applications and their manifests (global) |
| Company applications | `/v1/companies/{companyId}/applications` | Enable and disable applications for a company |
| Roles | `/v1/applications/{appId}/roles` | Roles and permissions an application defines |
| Assignments | `/v1/companies/{companyId}/assignments` | Grant and revoke roles to users and access groups |
| Access groups | `/v1/companies/{companyId}/access-groups` | Groups of users that receive roles together |
| Access check | `/v1/internal/access/check` | Internal, for the gateway and services: effective roles of a user |

## Events

Published through the transactional outbox to the `access.events` Kafka
topic, keyed by aggregate ID. It consumes `identity.events` with consumer group `access`; failures go to `access.dlt`. Consumers are idempotent
([architecture](https://github.com/RSOcc26/.github/blob/main/docs/architecture.md#5-asynchronous-communication-events)). Planned:

| Direction | Event | Description |
|---|---|---|
| Publishes | `access.application.enabled` | A company enabled an application |
| Publishes | `access.application.disabled` | A company disabled an application |
| Publishes | `access.role.assigned` | A role was granted to a user or group |
| Publishes | `access.role.revoked` | A role was revoked |
| Consumes | `identity.company.created` | Set up default roles for the new company |
| Consumes | `identity.membership.removed` | Remove the user's role assignments in that company |

## Configuration

All configuration comes from environment variables; see
[`.env.example`](.env.example). Secrets are never committed; in Kubernetes
they come from Secrets, everything else from ConfigMaps.

| Variable | Required | Description |
|---|---|---|
| `PORT` | no | HTTP port (default `3002`) |
| `LOG_LEVEL` | no | `debug`, `info`, `warn` or `error` (default `info`) |
| `DATABASE_URL` | yes | PostgreSQL URL of this service's database, runtime role |
| `DATABASE_MIGRATION_URL` | yes | Same database, migration role (used only by migrations) |
| `KAFKA_BROKERS` | yes | Comma-separated Kafka bootstrap servers |
| `KAFKA_CLIENT_ID` | no | Kafka client ID (default `service-access`) |
| `KAFKA_TOPIC` | yes | Topic this service publishes to (`access.events`) |
| `KAFKA_GROUP_ID` | yes | Consumer group (`access`) |
| `KAFKA_CONSUME_TOPICS` | yes | Topics this service reads: `identity.events` |
| `KAFKA_DLT_TOPIC` | yes | Dead-letter topic (`access.dlt`) |
| `KAFKA_SASL_MECHANISM`, `KAFKA_USERNAME`, `KAFKA_PASSWORD` | in Kubernetes | SCRAM credentials of this service's Kafka user; empty for the local broker |
| `TENANT_CONTEXT_JWKS_URL` | yes | Where to get the gateway's public keys for verifying the tenant context |
| `TENANT_CONTEXT_ISSUER` | yes | Expected issuer of the tenant context |
| `TENANT_CONTEXT_AUDIENCE` | yes | Expected audience (`service-access`) |
| `OUTBOX_RELAY_INTERVAL_SECONDS` | no | How often the outbox relay runs (default `2`) |

## Getting started

Prerequisites: Node.js 24 (see `.nvmrc`), Docker, and the local stack from the
[deploy](https://github.com/RSOcc26/deploy) repository (PostgreSQL, Kafka).

```sh
cp .env.example .env          # use the passwords from deploy/compose/.env
npm ci
npm start                     # applies migrations, then listens on PORT
npm test                      # unit tests
npm run test:integration      # against the local PostgreSQL
```

## Project structure

```
src/
  api/          HTTP routes, request validation, OpenAPI document
  domain/       business rules, independent of HTTP and storage
  data/         database access (repositories, queries)
  events/       outbox publisher and event consumers
  config/       configuration loading and validation
migrations/     versioned database migrations
test/
  unit/         fast tests with no external dependencies
  integration/  tests against a real database
docs/
  adr/          architecture decision records
```

## Deployment

Built as a container image and published to GitHub Container Registry.
Kubernetes manifests and Helm charts live in the deployment repository.

## Contributing

- Branch from `main` (`feat/…`, `fix/…`, `chore/…`) and open a pull request.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/).
- Pull requests need a review from a code owner and passing checks; they are squash-merged.
- Record notable changes in `CHANGELOG.md`.

## License

[MIT](LICENSE)
