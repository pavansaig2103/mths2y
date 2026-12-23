import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSeedDataset } from '../frontend/src/services/seedBuilder.js';
import { solveProductionModel } from '../shared/mathEngine.mjs';

test('Aurelia seed has the requested scale and all seeded results are reproducible', () => {
  const dataset = buildSeedDataset();
  assert.equal(dataset.company.name, 'AURELIA MOTOR WORKS');
  assert.equal(dataset.departments.length, 6);
  assert.equal(dataset.products.length, 3);
  assert.equal(dataset.models.length, 1);
  assert.equal(dataset.models[0].edges.length, 6);
  assert.equal(dataset.demand.length, 9);
  assert.equal(dataset.inventoryRecords.length, 6);
  assert.equal(dataset.capacityRecords.length, 6);
  assert.equal(dataset.history.length, 3);
  assert.equal(dataset.scenarios.length, 3);
  assert.equal(dataset.optimisationCases.length, 3);
  assert.equal(dataset.validationExamples.length, 3);

  for (const model of dataset.models) {
    assert.equal(model.values.length, model.departmentOrder.length);
    assert.ok(model.values.every((row) => row.length === model.departmentOrder.length));
    assert.ok(model.edges.every((edge) => edge.reason && edge.coefficient > 0));
    const latestRun = dataset.history.find((item) => item.modelId === model.id);
    assert.ok(latestRun);
    const reproduced = solveProductionModel(latestRun.departmentOrder, latestRun.inputMatrix, latestRun.demandVector);
    reproduced.productionVector.forEach((value, index) => assert.ok(Math.abs(value - latestRun.productionVector[index]) < 1e-9));
    assert.ok(latestRun.productionVector.every((value) => value >= 0));
  }
  assert.ok(dataset.scenarios.every((scenario) => scenario.optimisation.status === 'optimal'));
  assert.ok(dataset.optimisationCases.every((item) => item.result.status === 'optimal'));
});
