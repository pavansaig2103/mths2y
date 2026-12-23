import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSeedDataset } from '../frontend/src/services/seedBuilder.js';
import { solveProductionModel } from '../shared/mathEngine.mjs';

test('Aurelia seed has the requested scale and all seeded results are reproducible', () => {
  const dataset = buildSeedDataset();
  assert.equal(dataset.company.name, 'AURELIA INDUSTRIAL MANUFACTURING GROUP');
  assert.equal(dataset.departments.length, 18);
  assert.equal(dataset.products.length, 12);
  assert.ok(dataset.models.length >= 4);
  assert.ok(dataset.models.reduce((sum, model) => sum + model.edges.length, 0) >= 60);
  assert.equal(dataset.demand.length, 100);
  assert.ok(dataset.inventoryRecords.length >= 50);
  assert.ok(dataset.capacityRecords.length >= 50);
  assert.equal(dataset.history.length, 30);
  assert.equal(dataset.scenarios.length, 15);
  assert.equal(dataset.optimisationCases.length, 10);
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
