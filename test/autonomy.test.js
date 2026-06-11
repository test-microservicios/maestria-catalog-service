// Test: maestria-catalog-service must be a standalone polyrepo
// (service-autonomy spec, scenario "Independent service repo").
//
// Encodes the contract for slice3:
// - repo has its own Dockerfile, docker-compose.yml, CI workflow
// - proto loading is repo-local (contracts/ directory, not ../grpc-contracts)
// - PostgreSQL persistence owned by this service: database name is
// `maestria_catalog` (no ?schema=catalog trick from the monorepo)
// - main.ts reads contracts from join(process.cwd(), 'contracts')
// - Dockerfile copies contracts/ -> /app/protos/ + prisma
// - docker-compose joins the external maestria_network from maestria-infra
// - CI runs prisma db push against a postgres:15 service container before
// running unit tests
// - catalog prisma schema uses env("DATABASE_URL") (no hardcoded DSN)
//
// The polyrepo design states that each service repo is independently
// buildable and deployable. A monorepo-only artifact (e.g. ../grpc-contracts
// proto path, ?schema=catalog URL, db-init central service) is a regression.

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

const FORBIDDEN_MONOREPO_HINTS = [
 '..',
 '../grpc-contracts',
];

function readIfExists(p) {
 if (!fs.existsSync(p)) return null;
 return fs.readFileSync(p, 'utf8');
}

describe('maestria-catalog-service standalone autonomy', () => {
 describe('repo layout', () => {
 it('has its own Dockerfile at the repo root', () => {
 expect(fs.existsSync(path.join(ROOT, 'Dockerfile'))).toBe(true);
 });

 it('has its own docker-compose.yml at the repo root', () => {
 expect(fs.existsSync(path.join(ROOT, 'docker-compose.yml'))).toBe(true);
 });

 it('has a CI workflow under .github/workflows/ci.yml', () => {
 expect(fs.existsSync(path.join(ROOT, '.github', 'workflows', 'ci.yml'))).toBe(true);
 });

 it('has its own README at the repo root', () => {
 expect(fs.existsSync(path.join(ROOT, 'README.md'))).toBe(true);
 });

 it('has a local contracts/ directory for proto consumption', () => {
 expect(fs.existsSync(path.join(ROOT, 'contracts'))).toBe(true);
 });

 it('owns its Prisma schema at prisma/schema.prisma', () => {
 expect(fs.existsSync(path.join(ROOT, 'prisma', 'schema.prisma'))).toBe(true);
 });
 });

 describe('proto consumption (grpc-contracts-distribution)', () => {
 it('contracts/ contains catalog.proto', () => {
 expect(fs.existsSync(path.join(ROOT, 'contracts', 'catalog.proto'))).toBe(true);
 });

 it('contracts/ contains the generated index.ts from grpc-contracts', () => {
 expect(fs.existsSync(path.join(ROOT, 'contracts', 'index.ts'))).toBe(true);
 });
 });

 describe('runtime proto path is repo-local', () => {
 let mainTs;
 beforeAll(() => {
 mainTs = readIfExists(path.join(ROOT, 'src', 'main.ts'));
 });

 it('src/main.ts exists', () => {
 expect(mainTs).not.toBeNull();
 });

 it('src/main.ts uses join(process.cwd(), "contracts") as the default proto path', () => {
 expect(mainTs).toMatch(/join\s*\(\s*process\.cwd\(\)\s*,\s*['"]contracts['"]\s*\)/);
 });

 it('src/main.ts does NOT reference "../grpc-contracts" (monorepo-relative path)', () => {
 const stripped = (mainTs || '').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
 for (const hint of FORBIDDEN_MONOREPO_HINTS) {
 expect(stripped).not.toContain(hint);
 }
 });
 });

 describe('Dockerfile is standalone (no monorepo prefix paths)', () => {
 let dockerfile;
 beforeAll(() => {
 dockerfile = readIfExists(path.join(ROOT, 'Dockerfile'));
 });

 it('Dockerfile exists', () => {
 expect(dockerfile).not.toBeNull();
 });

 it('Dockerfile does not COPY with monorepo prefix paths like catalog-service/package*.json', () => {
 expect(dockerfile).not.toMatch(/COPY\s+catalog-service\//);
 expect(dockerfile).not.toMatch(/COPY\s+\.\/catalog-service\//);
 });

 it('Dockerfile copies contracts/ to /app/protos/', () => {
 expect(dockerfile).toMatch(/COPY\s+contracts\/\s*\/app\/protos\//);
 });

 it('Dockerfile runs `npx prisma generate` during the build', () => {
 expect(dockerfile).toMatch(/prisma\s+generate/);
 });

 it('Dockerfile exposes50052 (catalog gRPC port)', () => {
 expect(dockerfile).toMatch(/EXPOSE\s+50052/);
 });
 });

 describe('catalog owns its PostgreSQL database (maestria_catalog)', () => {
 let compose;
 beforeAll(() => {
 compose = readIfExists(path.join(ROOT, 'docker-compose.yml'));
 });

 it('docker-compose.yml exists', () => {
 expect(compose).not.toBeNull();
 });

 it('default DATABASE_URL points at the `maestria_catalog` database', () => {
 // The compose file declares the env var. The substring `maestria_catalog`
 // must appear in the DSN.
 expect(compose).toMatch(/maestria_catalog/);
 });

 it('drops the monorepo `?schema=catalog` pattern from the DSN', () => {
 expect(compose).not.toMatch(/\?schema=catalog/);
 });

 it('declares the external maestria_network', () => {
 expect(compose).toMatch(/maestria_network/);
 expect(compose).toMatch(/external:\s*true/);
 });

 it('attaches catalog-service to maestria_network', () => {
 expect(compose).toMatch(/catalog-service:[\s\S]*?networks:[\s\S]*?maestria_network/);
 });

 it('does NOT include sibling service blocks (user/media/enrollment/sales/api-gateway)', () => {
 const forbidden = ['user-service:', 'media-service:', 'enrollment-service:', 'sales-service:', 'api-gateway:'];
 for (const block of forbidden) {
 expect(compose).not.toMatch(new RegExp(block.replace('-', '\\-')));
 }
 });

 let prisma;
 beforeAll(() => {
 prisma = readIfExists(path.join(ROOT, 'prisma', 'schema.prisma'));
 });

 it('prisma schema uses env("DATABASE_URL") (no hardcoded DSN)', () => {
 expect(prisma).not.toBeNull();
 expect(prisma).toMatch(/url\s*=\s*env\(\s*['"]DATABASE_URL['"]\s*\)/);
 });
 });

 describe('CI runs prisma db push + tests + docker build', () => {
 let ci;
 beforeAll(() => {
 ci = readIfExists(path.join(ROOT, '.github', 'workflows', 'ci.yml'));
 });

 it('CI workflow exists', () => {
 expect(ci).not.toBeNull();
 });

 it('CI uses Node.js 22', () => {
 expect(ci).toMatch(/node-version:\s*['"]?22['"]?/);
 });

 it('CI runs `npm test`', () => {
 expect(ci).toMatch(/npm\s+test/);
 });

 it('CI runs `npx prisma db push` (push schema before tests)', () => {
 expect(ci).toMatch(/prisma\s+db\s+push/);
 });

 it('CI provides a postgres:15 service container', () => {
 expect(ci).toMatch(/postgres:15/);
 });

 it('CI runs `docker build` as a final gate', () => {
 expect(ci).toMatch(/docker\s+build/);
 });
 });
});
