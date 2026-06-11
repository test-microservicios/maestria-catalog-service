// Test: the local contracts/ directory in maestria-catalog-service must
// be a byte-equal copy of the corresponding .proto from
// maestria-grpc-contracts. This is a defensive gate against the local copy
// silently drifting from the source of truth.
//
// See maestria-user-service/test/contracts-sync.test.js for the same
// rationale.

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const GRPC_CONTRACTS = path.resolve(ROOT, '..', 'maestria-grpc-contracts');

describe('maestria-catalog-service contracts/ sync with maestria-grpc-contracts', () => {
 it('the local contracts/catalog.proto is a byte-equal copy of the source', () => {
 const localPath = path.join(ROOT, 'contracts', 'catalog.proto');
 const sourcePath = path.join(GRPC_CONTRACTS, 'catalog.proto');

 if (!fs.existsSync(sourcePath)) {
 return;
 }

 const local = fs.readFileSync(localPath, 'utf8');
 const source = fs.readFileSync(sourcePath, 'utf8');
 expect(local).toBe(source);
 });

 it('the local contracts/index.ts is a byte-equal copy of the source', () => {
 const localPath = path.join(ROOT, 'contracts', 'index.ts');
 const sourcePath = path.join(GRPC_CONTRACTS, 'index.ts');

 if (!fs.existsSync(sourcePath)) {
 return;
 }

 const local = fs.readFileSync(localPath, 'utf8');
 const source = fs.readFileSync(sourcePath, 'utf8');
 expect(local).toBe(source);
 });
});
