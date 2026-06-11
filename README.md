# maestria-catalog-service

Standalone polyrepo for the catalog service. gRPC server that owns the
course catalog (courses, modules, lessons, resources) and the
`maestria_catalog` PostgreSQL database.

This repo is part of the `test-microservicios` polyrepo platform. The
topology hub is [maestria-architecture](https://github.com/test-microservicios/maestria-architecture).

## Overview

| Field | Value |
|-------|-------|
| Runtime | Node.js 22 (NestJS 11 microservice) |
| Transport | gRPC, port `50052` |
| Proto package | `catalog` |
| Contracts | [maestria-grpc-contracts](https://github.com/test-microservicios/maestria-grpc-contracts) — `catalog.proto` mirrored in `contracts/` |
| Persistence | PostgreSQL via Prisma — **owns** the `maestria_catalog` database |
| Auth | None. Auth0 validation lives in `maestria-api-gateway` only. |

## Persistence boundary

This service **owns** the `maestria_catalog` PostgreSQL database. It does
not share a DB with any other service. This is the per-service database
topology defined in the platform-architecture design (replacing the
monorepo's shared-DB-with-per-service-schema approach).

| Resource | Owner |
|----------|-------|
| `maestria_catalog` | `maestria-catalog-service` (this repo) |
| `maestria_enrollment` | `maestria-enrollment-service` |
| `maestria_sales` | `maestria-sales-service` |

The `maestria-infra` repo provisions these databases on first boot. See
[maestria-infra README](https://github.com/test-microservicios/maestria-infra#databases-provisioned-on-first-boot).

### Schema management

The Prisma schema is the service's contract for its data model. It is
pushed via `npx prisma db push`:

- In CI, on every push / pull request, against an ephemeral `postgres:15`
 service container.
- In local docker compose, by running the same command against the
 `maestria-infra` postgres host before bringing this service up.

There is no central `db-init` service in the polyrepo. Each service
owns its schema lifecycle.

## Local development

```bash
# 1. Start shared infra (postgres on :5432, plus rabbitmq, minio)
docker network create maestria_network
docker compose -f <maestria-infra>/docker-compose.yml up -d

# 2. Create the catalog DB if this is the first boot against a fresh
#    postgres volume. The init script in maestria-infra does this
#    automatically on first boot; subsequent runs reuse the existing DB.

# 3. Push the Prisma schema to maestria_catalog
DATABASE_URL=postgresql://udemy_admin:udemy_password@localhost:5432/maestria_catalog \
 npx prisma db push

# 4. Start the service
DATABASE_URL=postgresql://udemy_admin:udemy_password@localhost:5432/maestria_catalog \
 npm run start:dev
```

The service expects `catalog.proto` at `contracts/catalog.proto` (default
`PROTO_PATH=contracts`) or at whatever `PROTO_PATH` you set in the
environment.

## Build

```bash
npm run build
```

Produces `dist/main.js` ready to run with `node dist/main`. The
Prisma client is generated at build time inside the Docker image.

## Docker

```bash
docker compose up --build
```

The standalone image:

- Listens on `:50052`.
- Reads `DATABASE_URL` from the compose environment; the default DSN
 targets the `maestria_catalog` database on the `maestria-infra`
 postgres host.
- Reads protos from `/app/protos/` (populated from `contracts/` at
 build time).
- Joins the external `maestria_network` from `maestria-infra`.
- Waits for `postgres` to be healthy before starting (so the
 `maestria_catalog` DB exists).

## CI

`.github/workflows/ci.yml` runs:

1. `npm ci` — install dependencies.
2. `npx prisma generate` — generate the Prisma client.
3. `npx prisma db push` — push the schema to an ephemeral
 `postgres:15` service container with `POSTGRES_DB=maestria_catalog`.
 This is the polyrepo replacement for the monorepo's `db-init` central
 service.
4. `npm test` — `jest` unit tests + the structural `autonomy.test.js`
 and `contracts-sync.test.js` suites, with `DATABASE_URL` pointing at
 the ephemeral postgres.
5. `docker build` — standalone image build.
6. Boot smoke test — starts the image, opens a TCP socket on 50052,
 confirms the gRPC port is listening.

## Contract sync

`contracts/catalog.proto` and `contracts/index.ts` are byte-equal mirrors
of the source files in
[maestria-grpc-contracts](https://github.com/test-microservicios/maestria-grpc-contracts).
`test/contracts-sync.test.js` enforces that locally.

## Repository layout

```
maestria-catalog-service/
├── contracts/              # catalog.proto + generated index.ts (local copy)
├── prisma/
│ └── schema.prisma         # owns the maestria_catalog schema
├── src/                    # NestJS source
│ ├── main.ts               # proto path -> join(cwd, 'contracts')
│ ├── app.module.ts
│ ├── app.controller.ts     # gRPC controller
│ ├── app.controller.spec.ts
│ ├── app.service.ts
│ └── catalog.service.ts    # Prisma-backed business logic
├── test/                   # jest test suites (autonomy + contracts-sync)
├── Dockerfile              # standalone (no monorepo prefix paths)
├── docker-compose.yml      # joins external maestria_network
├── .github/workflows/ci.yml
└── README.md
```
