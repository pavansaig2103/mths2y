import { beforeEach, describe, expect, it } from 'vitest';
import { clearMemoryDatasetForTests, DATASET_VERSION, getDataset, resetDataset, STORAGE_KEY, updateDataset } from './storageService';

describe('versioned browser dataset storage', () => {
  beforeEach(() => {
    localStorage.clear();
    clearMemoryDatasetForTests();
  });

  it('persists edits in one versioned storage record across a dataset reload', () => {
    const initial = getDataset();
    updateDataset((dataset) => { dataset.departments[0].name = 'Edited procurement'; });
    expect(localStorage.length).toBe(1);
    expect(localStorage.getItem(STORAGE_KEY)).toContain(`"schemaVersion":${DATASET_VERSION}`);

    clearMemoryDatasetForTests();
    expect(getDataset().departments[0].name).toBe('Edited procurement');
    expect(initial.departments[0].name).not.toBe('Edited procurement');
  });

  it('reset restores the read-only seed data after user changes', () => {
    updateDataset((dataset) => {
      dataset.demand = [];
      dataset.scenarios = [];
      dataset.departments[0].capacity = 1;
    });
    const restored = resetDataset();
    expect(restored.demand).toHaveLength(9);
    expect(restored.scenarios).toHaveLength(3);
    expect(restored.departments[0].capacity).toBeGreaterThan(1);
    expect(localStorage.length).toBe(1);
  });

  it('replaces the previous large sample dataset with the current compact version', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ schemaVersion: 1, demand: Array(100).fill({}) }));
    clearMemoryDatasetForTests();

    const current = getDataset();

    expect(current.schemaVersion).toBe(DATASET_VERSION);
    expect(current.demand).toHaveLength(9);
    expect(current.departments).toHaveLength(6);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).schemaVersion).toBe(DATASET_VERSION);
  });

  it.each([2, 3])('migrates schema v%s data in place without changing saved values', (version) => {
    const previous = getDataset();
    previous.schemaVersion = version;
    previous.departments[0].capacity = 123;
    previous.demand[0].quantity = 17;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(previous));
    clearMemoryDatasetForTests();

    const current = getDataset();

    expect(current.schemaVersion).toBe(4);
    expect(current.departments[0].capacity).toBe(123);
    expect(current.demand[0].quantity).toBe(17);
    expect(current.demand[0]).toMatchObject({ sourceType: 'illustrative_assumption', unit: 'motors' });
    expect(current.models[0].edges[0]).toMatchObject({
      sourceType: 'illustrative_assumption',
      unit: expect.stringContaining('MEU'),
      applicableDepartment: 'raw-processing',
    });
    expect(current.history[0].identityMatrix).toHaveLength(current.history[0].departmentOrder.length);
  });
});
