import { beforeEach, describe, expect, it } from 'vitest';
import { clearMemoryDatasetForTests, getDataset, resetDataset, STORAGE_KEY, updateDataset } from './storageService';

describe('versioned browser dataset storage', () => {
  beforeEach(() => {
    localStorage.clear();
    clearMemoryDatasetForTests();
  });

  it('persists edits in one versioned storage record across a dataset reload', () => {
    const initial = getDataset();
    updateDataset((dataset) => { dataset.departments[0].name = 'Edited procurement'; });
    expect(localStorage.length).toBe(1);
    expect(localStorage.getItem(STORAGE_KEY)).toContain('"schemaVersion":1');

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
    expect(restored.demand).toHaveLength(100);
    expect(restored.scenarios).toHaveLength(15);
    expect(restored.departments[0].capacity).toBeGreaterThan(1);
    expect(localStorage.length).toBe(1);
  });
});
