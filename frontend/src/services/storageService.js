import { buildSeedDataset } from './seedBuilder';

export const DATASET_VERSION = 4;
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

function migratePreviousDataset(dataset) {
  const seed = buildSeedDataset();
  const seedModels = new Map(seed.models.map((model) => [model.id, model]));
  const activityUnitByModel = new Map(seed.models.map((model) => [model.id, model.activityUnit]));
  const departmentById = new Map(seed.departments.map((department) => [department.id, department]));

  for (const model of dataset.models || []) {
    const seeded = seedModels.get(model.id);
    if (!seeded) continue;
    model.activityUnit ||= seeded.activityUnit;
    model.unitConvention ||= seeded.unitConvention;
    model.finalDepartmentId ||= seeded.finalDepartmentId;
    model.costUnit ||= seeded.costUnit;
    model.costSourceType ||= seeded.costSourceType;
    model.costSourceDescription ||= seeded.costSourceDescription;
    model.shortagePenaltyUnit ||= seeded.shortagePenaltyUnit;
    model.shortagePenaltySourceType ||= seeded.shortagePenaltySourceType;
    model.shortagePenaltySourceDescription ||= seeded.shortagePenaltySourceDescription;
    model.edges = (model.edges || []).map((edge) => {
      const original = seeded.edges.find((item) => item.from === edge.from && item.to === edge.to);
      const unchanged = original?.coefficient === edge.coefficient;
      return {
        ...edge,
        reason: edge.reason || (unchanged ? original.reason : 'User-configured production input coefficient.'),
        unit: edge.unit || (unchanged ? original.unit : `${model.activityUnit} supplier activity / ${model.activityUnit} receiving output`),
        sourceType: edge.sourceType || 'illustrative_assumption',
        sourceDescription: edge.sourceDescription || (unchanged
          ? original.sourceDescription
          : 'Stored before provenance tracking; no source evidence was recorded, so treat this coefficient as an illustrative assumption.'),
        applicableProduct: edge.applicableProduct || 'All products in this workflow unless a product-specific recipe is added.',
        applicableDepartment: edge.applicableDepartment || edge.to,
      };
    });
  }

  for (const department of dataset.departments || []) {
    department.sourceType ||= 'illustrative_assumption';
    department.sourceDescription ||= 'Stored before provenance tracking; department and capacity origins were not recorded. Verify before operational use.';
  }
  for (const product of dataset.products || []) {
    product.sourceType ||= 'illustrative_assumption';
    product.sourceDescription ||= 'Stored before provenance tracking; product and base-demand origins were not recorded.';
    product.unit ||= 'motors';
  }
  for (const record of dataset.demand || []) {
    const isUserEntry = String(record.id || '').startsWith('order-user');
    record.sourceType ||= isUserEntry ? 'customer_record' : 'illustrative_assumption';
    record.sourceDescription ||= isUserEntry
      ? 'Stored user-entered order; verify against its original order before treating it as confirmed.'
      : 'Stored before provenance tracking; no customer source was recorded, so treat this as illustrative data.';
    record.unit ||= 'motors';
  }
  for (const record of dataset.inventoryRecords || []) {
    record.sourceType ||= 'illustrative_assumption';
    record.sourceDescription ||= 'Stored before provenance tracking; no verifiable inventory record was attached.';
    record.unit ||= activityUnitByModel.get(record.modelId) || 'motor-equivalent units (MEU)';
  }
  for (const record of dataset.capacityRecords || []) {
    record.sourceType ||= 'illustrative_assumption';
    record.sourceDescription ||= 'Stored before provenance tracking; no verifiable capacity plan was attached.';
    record.unit ||= activityUnitByModel.get(record.modelId) || 'motor-equivalent units (MEU)';
  }
  for (const record of dataset.history || []) {
    record.sourceType = 'calculated_result';
    record.sourceDescription ||= 'Stored calculation result; it was derived from the saved demand and dependency inputs, not recorded production history.';
    record.derivedFrom ||= ['demandVector', 'inputMatrix'];
    record.identityMatrix ||= (record.departmentOrder || []).map((_, row) => (record.departmentOrder || []).map((__, column) => row === column ? 1 : 0));
  }
  for (const record of dataset.scenarios || []) {
    record.sourceType ||= 'illustrative_assumption';
    record.sourceDescription ||= 'Stored before provenance tracking; scenario inputs have no recorded source and should be treated as assumptions.';
    record.resultSourceType ||= 'calculated_result';
    record.resultSourceDescription ||= 'Calculated from the scenario inputs stored with this record.';
    record.derivedFrom ||= ['demandVector', 'inputMatrix', 'capacities', 'inventory'];
    for (const key of ['calculation', 'baselineCalculation', 'optimisation', 'baselineOptimisation']) {
      if (!record[key]) continue;
      record[key].sourceType ||= 'calculated_result';
      record[key].sourceDescription ||= `Calculated from the stored scenario ${key === 'baselineCalculation' || key === 'baselineOptimisation' ? 'baseline' : 'inputs'}.`;
      record[key].derivedFrom ||= ['demandVector', 'inputMatrix', 'capacities', 'inventory'];
    }
  }
  for (const record of dataset.optimisationCases || []) {
    record.sourceType ||= 'illustrative_assumption';
    record.sourceDescription ||= 'Stored before provenance tracking; optimiser inputs have no recorded source and should be treated as assumptions.';
    record.resultSourceType ||= 'calculated_result';
    record.resultSourceDescription ||= 'Calculated from the stored optimisation inputs.';
    record.derivedFrom ||= ['demandVector', 'inputMatrix', 'capacities', 'inventory'];
    if (record.result) {
      record.result.sourceType ||= 'calculated_result';
      record.result.sourceDescription ||= record.resultSourceDescription;
      record.result.derivedFrom ||= record.derivedFrom;
    }
  }

  for (const department of dataset.departments || []) {
    const seeded = departmentById.get(department.id);
    if (seeded) department.unit ||= seeded.unit;
  }
  dataset.company.dataNotice ||= 'Preloaded Aurelia records are fictional educational values, not verified company measurements.';
  dataset.schemaVersion = DATASET_VERSION;
  return dataset;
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
      if (parsed.schemaVersion === 2 || parsed.schemaVersion === 3) {
        memoryDataset = migratePreviousDataset(parsed);
        persist(memoryDataset);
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
