# Changelog

All notable changes to this service are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Initial repository scaffold.
- Runnable service baseline: Fastify app with `/health/live`, `/health/ready`,
  `/metrics` and `/api-docs`; verification of the gateway's tenant context on
  `/v1`; migrations at startup as the migration role; `companies` table with
  row-level security; transactional outbox relayed to `access.events`;
  idempotent consumer of `identity.events` (inbox, retries, `access.dlt`)
  that stores companies from `identity.company.created`;
  Dockerfile and image publishing in CI.
