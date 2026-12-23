import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyseCapacity,
  identityMatrix,
  multiplyMatrixVector,
  optimiseProductionModel,
  solveProductionModel,
  subtractMatrices,
} from '../shared/mathEngine.mjs';

test('constructs identity and system matrices in the declared row-column orientation', () => {
  const matrix = [[0, 2, 0.1], [0, 0, 1], [0, 0, 0]];
  assert.deepEqual(identityMatrix(3), [[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
  assert.deepEqual(subtractMatrices(identityMatrix(3), matrix), [[1, -2, -0.1], [0, 1, -1], [0, 0, 1]]);
  assert.deepEqual(multiplyMatrixVector(matrix, [210, 100, 100]), [210, 100, 0]);
});

test('solves the specified independent triangular model and returns intermediate demand', () => {
  const result = solveProductionModel(
    ['Raw', 'Assembly', 'Packaging'],
    [[0, 2, 0.1], [0, 0, 1], [0, 0, 0]],
    [0, 0, 100],
  );
  assert.deepEqual(result.productionVector, [210, 100, 100]);
  assert.deepEqual(result.intermediateProduction, [210, 100, 0]);
  assert.deepEqual(result.systemMatrix, [[1, -2, -0.1], [0, 1, -1], [0, 0, 1]]);
  assert.ok(result.diagnostics.residualNorm < 1e-10);
  assert.equal(result.diagnostics.spectralRadius, 0);
});

test('handles zero demand, independent activities, and productive circular dependencies', () => {
  assert.deepEqual(solveProductionModel(['A', 'B'], [[0, 0], [0, 0]], [0, 0]).productionVector, [0, 0]);
  const cycle = solveProductionModel(['A', 'B'], [[0, 0.2], [0.3, 0]], [10, 5]);
  assert.ok(Math.abs(cycle.diagnostics.spectralRadius - Math.sqrt(0.06)) < 1e-10);
  assert.ok(cycle.diagnostics.isProductive);
  assert.ok(cycle.productionVector.every((value) => value >= 0));
});

test('rejects singular matrices, invalid dimensions, coefficients, and non-numeric values', () => {
  assert.throws(() => solveProductionModel(['A'], [[1]], [1]), /singular/);
  assert.throws(() => solveProductionModel(['A', 'B'], [[0]], [1, 1]), /square/);
  assert.throws(() => solveProductionModel(['A', 'B'], [[0], [0, 0]], [1, 1]), /square/);
  assert.throws(() => solveProductionModel(['A'], [[-0.1]], [1]), /negative/);
  assert.throws(() => solveProductionModel(['A'], [[null]], [1]), /numeric values/);
});

test('reports ill-conditioning without rounding meaningful production', () => {
  const result = solveProductionModel(
    ['A', 'B'],
    [[0, 0.999999999999], [0.999999999999, 0]],
    [1e-14, 1e-14],
  );
  assert.ok(result.diagnostics.isIllConditioned);
  assert.ok(result.productionVector[0] > 1e-3);
});

test('calculates usable inventory offsets, near-capacity and bottleneck severity', () => {
  const rows = analyseCapacity([100, 50, 120], [100, 100, 100], [20, 0, 0], 80);
  assert.deepEqual(rows.map((row) => row.netProduction), [80, 50, 120]);
  assert.deepEqual(rows.map((row) => row.status), ['near', 'within', 'exceeding']);
  assert.deepEqual(rows.map((row) => row.shortage), [0, 0, 20]);
});

test('optimises a capacity-constrained plan and reports external unmet demand', () => {
  const result = optimiseProductionModel({
    departmentOrder: ['A'],
    inputMatrix: [[0]],
    demandVector: [8],
    capacities: [5],
    inventory: [0],
  });
  assert.deepEqual(result.productionVector, [5]);
  assert.deepEqual(result.unmetDemandVector, [3]);
  assert.equal(result.objectiveValue, 3005);
  assert.ok(result.constraints.length >= 3);
});

test('does not report missing intermediate inputs as customer shortfall', () => {
  const result = optimiseProductionModel({
    departmentOrder: ['Raw', 'Finished'],
    inputMatrix: [[0, 1], [0, 0]],
    demandVector: [0, 10],
    capacities: [5, 10],
    inventory: [0, 0],
  });
  assert.ok(Math.abs(result.productionVector[0] - 5) < 1e-12);
  assert.ok(Math.abs(result.productionVector[1] - 5) < 1e-12);
  assert.ok(Math.abs(result.unmetDemandVector[0]) < 1e-12);
  assert.ok(Math.abs(result.unmetDemandVector[1] - 5) < 1e-12);
});
