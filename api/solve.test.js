const { test } = require('node:test');
const assert = require('node:assert/strict');
const solveHandler = require('./solve');
const optimiseHandler = require('./optimise');
const healthHandler = require('./health');

function responseCapture() {
  return {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test('serverless solve returns the independently checked production vector', async () => {
  const res = responseCapture();
  await solveHandler({
    method: 'POST',
    body: {
      departmentOrder: ['Raw', 'Assembly', 'Packaging'],
      inputMatrix: [[0, 2, 0.1], [0, 0, 1], [0, 0, 0]],
      demandVector: [0, 0, 100],
    },
  }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.data.productionVector, [210, 100, 100]);
});

test('serverless solve reports invalid dimensions as a safe 422', async () => {
  const res = responseCapture();
  await solveHandler({ method: 'POST', body: { departmentOrder: ['A', 'B'], inputMatrix: [[0]], demandVector: [1, 1] } }, res);
  assert.equal(res.statusCode, 422);
  assert.equal(res.body.success, false);
});

test('serverless optimisation returns a constrained solution and objective', async () => {
  const res = responseCapture();
  await optimiseHandler({
    method: 'POST',
    body: { departmentOrder: ['A'], inputMatrix: [[0]], demandVector: [8], capacities: [5], inventory: [3] },
  }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.data.productionVector, [5]);
  assert.deepEqual(res.body.data.unmetDemandVector, [0]);
  assert.equal(res.body.data.objectiveValue, 5);
});

test('health function exposes only runtime readiness', () => {
  const res = responseCapture();
  healthHandler({ method: 'GET' }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.data, { service: 'vercel-functions', status: 'ok' });
});
