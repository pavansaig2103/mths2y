import { buildSeedDataset } from './seedBuilder';

export const DATASET_VERSION = 1;
export const STORAGE_KEY = 'aurelia-industrial-demo';
let memoryDataset;

function clone(value) {
  return structuredClone(value);
}

function persist(dataset) {
  if (typeof localStorage === 'undefined') {
    memoryDataset = dataset;
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(dataset));
    memoryDataset = dataset;
  } catch (error) {
    throw new Error(`Unable to save the demo dataset in browser storage: ${error.message}`);
  }
}

export function getDataset() {
  if (memoryDataset) return memoryDataset;
  if (typeof localStorage !== 'undefined') {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      let parsed;
      try { parsed = JSON.parse(stored); }
      catch (error) { throw new Error(`Saved demo data is not valid JSON: ${error.message}`); }
      if (parsed.schemaVersion === DATASET_VERSION) {
        memoryDataset = parsed;
        return memoryDataset;
      }
    }
  }
  memoryDataset = buildSeedDataset();
  persist(memoryDataset);
  return memoryDataset;
}

export function updateDataset(updater) {
  const next = clone(getDataset());
  const result = updater(next) || next;
  result.schemaVersion = DATASET_VERSION;
  persist(result);
  return result;
}

export function resetDataset() {
  memoryDataset = buildSeedDataset();
  persist(memoryDataset);
  return memoryDataset;
}

export function clearMemoryDatasetForTests() {
  memoryDataset = undefined;
}
