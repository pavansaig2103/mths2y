import { beforeEach, describe, expect, it, vi } from 'vitest';
import { optimiseProductionModel, solveProductionModel } from '../../../shared/mathEngine.mjs';
import { clearMemoryDatasetForTests } from './storageService';
import { get, post, put, remove } from './dataService';

describe('browser production data workflows', () => {
  beforeEach(() => {
    localStorage.clear();
    clearMemoryDatasetForTests();
    vi.stubGlobal('fetch', vi.fn(async (endpoint, options) => {
      const request = JSON.parse(options.body);
      const data = endpoint === '/api/solve'
        ? solveProductionModel(request.departmentOrder, request.inputMatrix, request.demandVector)
        : optimiseProductionModel(request);
      return { ok: true, status: 200, json: async () => ({ success: true, data }) };
    }));
  });

  it('persists demand CRUD and keeps optional departments out of the active production plan', async () => {
    const departments = (await get('/departments')).data;
    const distribution = departments.find((item) => item._id === 'distribution');
    const created = (await post('/demand', {
      product: 'Custom assembly', customer: 'Example account', department: distribution._id,
      quantity: 12, unit: 'units', period: '2026-12', description: 'Priority order',
    })).data;
    expect(created.customer).toBe('Example account');
    await put(`/demand/${created.id}`, { quantity: 18, customer: 'Updated account', description: 'Revised order' });
    expect((await get('/demand?period=2026-12')).data.find((item) => item.id === created.id)).toMatchObject({
      quantity: 18, customer: 'Updated account', description: 'Revised order',
    });
    await remove(`/demand/${created.id}`);
    expect((await get('/demand?period=2026-12')).data.some((item) => item.id === created.id)).toBe(false);

    const added = (await post('/departments', {
      name: 'Optional test activity', code: 'OPTTEST', capacity: 10, active: false,
    })).data;
    expect(added.inWorkflow).toBe(false);
    expect(added.active).toBe(false);
    expect((await get('/dependencies')).data.departmentOrder).not.toContain(added.id);

    expect((await get('/dependencies')).data.modelId).toBe('industrial-motors');
    expect((await get('/dependencies')).data.departmentOrder).toContain('distribution');
    expect((await get('/dependencies')).data).toMatchObject({
      finalDepartmentId: 'distribution',
      sourceType: 'illustrative_assumption',
      unitConvention: expect.stringContaining('1:1 conversion'),
    });
    const current = (await get('/dependencies')).data;
    const editedValues = current.values.map((row) => [...row]);
    editedValues[1][2] = 0.31;
    await put('/dependencies', { departmentOrder: current.departmentOrder, values: editedValues });
    const updated = (await get('/dependencies')).data;
    expect(updated.edges.find((edge) => edge.from === 'raw-processing' && edge.to === 'component-manufacturing')).toMatchObject({
      coefficient: 0.31,
      sourceType: 'illustrative_assumption',
      sourceDescription: expect.stringContaining('no source evidence'),
      unit: expect.stringContaining('MEU'),
    });
    expect(updated.modelId).toBe('industrial-motors');
  });

  it('distinguishes fictional seed inputs from user-entered records and solver outputs', async () => {
    const seededDemand = (await get('/demand?period=2026-12')).data;
    expect(seededDemand[0]).toMatchObject({
      sourceType: 'illustrative_assumption',
      unit: 'motors',
      sourceDescription: expect.stringContaining('Not a customer record'),
    });

    const entered = (await post('/demand', {
      product: 'Teaching order', customer: 'Example account', department: 'distribution',
      quantity: 3, unit: 'motors', period: '2026-12',
    })).data;
    expect(entered).toMatchObject({
      sourceType: 'customer_record',
      sourceDescription: expect.stringContaining('Verify against the original order'),
    });

    const calculation = (await post('/calculations', { period: '2026-12' })).data;
    expect(calculation).toMatchObject({
      sourceType: 'calculated_result',
      derivedFrom: ['demandVector', 'inputMatrix'],
    });
    expect(calculation.capacityAnalysis).toEqual(expect.arrayContaining([
      expect.objectContaining({ sourceType: 'calculated_result', unit: 'motor-equivalent units (MEU)' }),
    ]));
  });

  it('saves reproducible calculations and isolated scenario comparisons', async () => {
    const config = (await get('/dependencies')).data;
    const inventory = (await get('/inventory')).data;
    const demandLines = (await get('/demand?period=2026-12')).data;
    const demandVector = config.departmentOrder.map((id) => demandLines
      .filter((line) => (line.department?._id || line.department) === id)
      .reduce((sum, line) => sum + line.quantity, 0));

    const calculation = (await post('/calculations', { period: '2026-12' })).data;
    expect((await get('/calculations')).data.some((item) => item.id === calculation.id)).toBe(true);

    const scenario = (await post('/scenarios', {
      name: 'Independent demand increase',
      departmentOrder: config.departmentOrder,
      inputMatrix: config.values.map((row) => [...row]),
      demandVector: demandVector.map((value) => value * 1.1),
      capacities: inventory.map((item) => item.capacity),
      inventory: inventory.map((item) => Math.max(0, item.inventory - item.reserved)),
      period: '2026-12',
    })).data;
    expect(scenario.baselineCalculation.productionVector).toEqual(calculation.productionVector);
    expect(scenario.calculation.productionVector).not.toEqual(calculation.productionVector);
    expect((await get('/scenarios')).data.some((item) => item.id === scenario.id)).toBe(true);

    const copy = (await post(`/scenarios/${scenario.id}/duplicate`)).data;
    expect(copy.name).toBe(`Copy of ${scenario.name}`);
    await remove(`/scenarios/${copy.id}`);
    expect((await get('/scenarios')).data.some((item) => item.id === copy.id)).toBe(false);
    expect((await get('/calculations')).data.some((item) => item.id === calculation.id)).toBe(true);
  });
});
