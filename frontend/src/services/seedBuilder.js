import companySeed from '../data/seed/company.json' with { type: 'json' };
import departmentSeed from '../data/seed/departments.json' with { type: 'json' };
import productSeed from '../data/seed/products.json' with { type: 'json' };
import modelSeed from '../data/seed/dependencyModels.json' with { type: 'json' };
import demandTemplates from '../data/seed/demandTemplates.json' with { type: 'json' };
import scenarioTemplates from '../data/seed/scenarioTemplates.json' with { type: 'json' };
import historyTemplates from '../data/seed/historyTemplates.json' with { type: 'json' };
import optimisationTemplates from '../data/seed/optimisationTemplates.json' with { type: 'json' };
import validationExamples from '../data/seed/validationExamples.json' with { type: 'json' };
import { analyseCapacity, optimiseProductionModel, solveProductionModel } from '../../../shared/mathEngine.mjs';

const periodAtOffset = (offset) => {
  const date = new Date(Date.UTC(2026, 11 + offset, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
};

function makeModel(seed) {
  const order = seed.departmentOrder;
  const values = order.map(() => order.map(() => 0));
  for (const edge of seed.edges) {
    const i = order.indexOf(edge.from);
    const j = order.indexOf(edge.to);
    if (i < 0 || j < 0) throw new Error(`Dependency ${edge.from} → ${edge.to} references a department outside ${seed.name}.`);
    values[i][j] = edge.coefficient;
  }
  return { ...seed, values };
}

function sumDemand(demand, modelId, period, order, factor = 1, products = []) {
  const total = demand.filter((item) => item.modelId === modelId && item.period === period)
    .reduce((sum, item) => sum + item.quantity, 0);
  if (total > 0) {
    const vector = Array(order.length).fill(0);
    const finalIndex = order.indexOf(modelSeed.find((model) => model.id === modelId).finalDepartmentId);
    vector[finalIndex] = total * factor;
    return vector;
  }
  const vector = Array(order.length).fill(0);
  const finalId = modelSeed.find((model) => model.id === modelId).finalDepartmentId;
  const productTotal = products.filter((product) => product.modelId === modelId).reduce((sum, product) => sum + product.baseDemand, 0);
  vector[order.indexOf(finalId)] = productTotal * factor;
  return vector;
}

function capacitiesFor(model, departments, multiplier = 1, capacityRecords = []) {
  return model.departmentOrder.map((id) => {
    const record = capacityRecords.find((item) => item.modelId === model.id && item.departmentId === id);
    return (record?.capacity ?? departments.find((item) => item.id === id).capacity) * multiplier;
  });
}

function inventoryFor(model, departments, multiplier = 1, inventoryRecords = []) {
  return model.departmentOrder.map((id) => {
    const record = inventoryRecords.find((item) => item.modelId === model.id && item.departmentId === id);
    const department = departments.find((item) => item.id === id);
    return Math.max(0, (record?.onHand ?? department.inventory) - (record?.reserved ?? department.reserved)) * multiplier;
  });
}

function resultWithAnalysis(result, model, departments, capacities, inventory, inventoryRecords = []) {
  const capacityAnalysis = analyseCapacity(result.productionVector, capacities, inventory).map((row, i) => ({
    ...row,
    departmentId: model.departmentOrder[i],
    name: departments.find((item) => item.id === model.departmentOrder[i]).name,
    unit: model.activityUnit,
    sourceType: 'calculated_result',
    sourceDescription: 'Calculated from the saved production vector and the applicable synthetic stock/capacity assumptions.',
    derivedFrom: ['productionVector', 'inventoryRecords', 'capacityRecords'],
    onHand: inventoryRecords.find((entry) => entry.modelId === model.id && entry.departmentId === model.departmentOrder[i])?.onHand ?? inventory[i],
    reserved: inventoryRecords.find((entry) => entry.modelId === model.id && entry.departmentId === model.departmentOrder[i])?.reserved ?? 0,
  }));
  return { ...result, capacityAnalysis };
}

export function buildSeedDataset() {
  const departments = departmentSeed.map((item) => ({ ...item, active: true }));
  const models = modelSeed.map(makeModel);
  const products = productSeed.map((item) => ({ ...item }));
  const demand = models.flatMap((model) => demandTemplates.map((template, i) => {
    const product = products.filter((item) => item.modelId === model.id)[template.productIndex];
    return {
      id: `order-${model.id}-${String(i + 1).padStart(3, '0')}`,
      modelId: model.id,
      productId: product.id,
      product: product.name,
      department: model.finalDepartmentId,
      customer: template.customer,
      quantity: template.quantity,
      unit: product.unit,
      period: periodAtOffset(template.monthOffset),
      description: `Illustrative ${product.code} demo order for ${template.customer}; not a confirmed customer order.`,
      sourceType: template.sourceType,
      sourceDescription: template.sourceDescription,
      applicableProduct: product.name,
      applicableDepartment: model.finalDepartmentId,
    };
  }));

  const inventoryRecords = [];
  const capacityRecords = [];
  for (const model of models) {
    model.departmentOrder.forEach((departmentId, index) => {
      const department = departments.find((item) => item.id === departmentId);
      inventoryRecords.push({
        id: `stock-${model.id}-${departmentId}`,
        modelId: model.id,
        departmentId,
        onHand: department.inventory + (index % 4) * 3,
        reserved: department.reserved + (index % 3),
        unit: model.activityUnit,
        asOf: '2026-12-01',
        sourceType: 'illustrative_assumption',
        sourceDescription: `Synthetic educational stock record. On-hand = department seed ${department.inventory} MEU + ${index % 4} × 3 MEU; reserved = seed ${department.reserved} MEU + ${index % 3} MEU. Not a measured inventory record.`,
        applicableDepartment: department.name,
      });
      capacityRecords.push({
        id: `capacity-${model.id}-${departmentId}`,
        modelId: model.id,
        departmentId,
        capacity: Math.round(department.capacity * (1 + (index % 3) * 0.04)),
        unit: model.activityUnit,
        period: '2026-12',
        sourceType: 'illustrative_assumption',
        sourceDescription: `Synthetic educational capacity record. Capacity = rounded department seed ${department.capacity} MEU × (1 + (${index} mod 3) × 0.04). Not a measured capacity record.`,
        applicableDepartment: department.name,
      });
    });
  }

  const scenarios = scenarioTemplates.map((template) => {
    const model = models.find((item) => item.id === template.modelId);
    const demandVector = sumDemand(demand, model.id, periodAtOffset(template.periodOffset), model.departmentOrder, template.demandFactor);
    const inputMatrix = model.values.map((row) => row.map((value) => value * template.edgeFactor));
    const capacities = capacitiesFor(model, departments, template.capacityFactor, capacityRecords);
    const inventory = inventoryFor(model, departments, template.inventoryFactor, inventoryRecords);
    const calculation = resultWithAnalysis(
      solveProductionModel(model.departmentOrder, inputMatrix, demandVector),
      model, departments, capacities, inventory, inventoryRecords,
    );
    const optimisation = optimiseProductionModel({
      departmentOrder: model.departmentOrder,
      inputMatrix,
      demandVector,
      capacities,
      inventory,
      productionCosts: model.departmentOrder.map(() => model.costPerUnit),
      shortagePenalty: model.shortagePenalty,
    });
    const baselineDemand = sumDemand(demand, model.id, periodAtOffset(template.periodOffset), model.departmentOrder);
    const baselineCalculation = resultWithAnalysis(
      solveProductionModel(model.departmentOrder, model.values, baselineDemand),
      model,
      departments,
      capacitiesFor(model, departments, 1, capacityRecords),
      inventoryFor(model, departments, 1, inventoryRecords),
      inventoryRecords,
    );
    const baselineOptimisation = optimiseProductionModel({
      departmentOrder: model.departmentOrder,
      inputMatrix: model.values,
      demandVector: baselineDemand,
      capacities: capacitiesFor(model, departments, 1, capacityRecords),
      inventory: inventoryFor(model, departments, 1, inventoryRecords),
      productionCosts: model.departmentOrder.map(() => model.costPerUnit),
      shortagePenalty: model.shortagePenalty,
    });
    return {
      ...template,
      period: periodAtOffset(template.periodOffset),
      resultSourceType: 'calculated_result',
      resultSourceDescription: 'Calculated by the solver and optimiser from the scenario assumptions described above.',
      derivedFrom: ['demandVector', 'inputMatrix', 'capacities', 'inventory'],
      departmentOrder: model.departmentOrder,
      inputMatrix,
      demandVector,
      capacities,
      inventory,
      baselineCalculation: {
        ...baselineCalculation,
        sourceType: 'calculated_result',
        sourceDescription: 'Calculated from the fictional baseline demand, dependency matrix, inventory, and capacity assumptions.',
        derivedFrom: ['demandVector', 'inputMatrix', 'inventoryRecords', 'capacityRecords'],
      },
      baselineOptimisation: {
        ...baselineOptimisation,
        sourceType: 'calculated_result',
        sourceDescription: 'Calculated by the linear optimiser from fictional baseline inputs and illustrative cost settings.',
        derivedFrom: ['demandVector', 'inputMatrix', 'capacities', 'inventory', 'costPerUnit', 'shortagePenalty'],
      },
      baselineCapacityAnalysis: baselineCalculation.capacityAnalysis,
      calculation: {
        ...calculation,
        sourceType: 'calculated_result',
        sourceDescription: 'Calculated from this scenario’s illustrative demand and dependency assumptions.',
        derivedFrom: ['demandVector', 'inputMatrix'],
      },
      optimisation: {
        ...optimisation,
        sourceType: 'calculated_result',
        sourceDescription: 'Calculated by the linear optimiser from this scenario’s inputs and illustrative cost settings.',
        derivedFrom: ['demandVector', 'inputMatrix', 'capacities', 'inventory', 'costPerUnit', 'shortagePenalty'],
      },
      capacityAnalysis: calculation.capacityAnalysis,
      createdAt: `${periodAtOffset(template.periodOffset)}-15T12:00:00.000Z`,
    };
  });

  const history = historyTemplates.map((template, index) => {
    const model = models.find((item) => item.id === template.modelId);
    const demandVector = sumDemand(demand, model.id, template.month, model.departmentOrder, template.demandFactor, products);
    const capacities = capacitiesFor(model, departments, 1, capacityRecords);
    const inventory = inventoryFor(model, departments, 1, inventoryRecords);
    const calculation = resultWithAnalysis(
      solveProductionModel(model.departmentOrder, model.values, demandVector),
      model, departments, capacities, inventory, inventoryRecords,
    );
    return {
      id: template.id,
      modelId: model.id,
      period: template.month,
      sourceType: 'calculated_result',
      sourceDescription: `Synthetic teaching result calculated from the illustrative ${template.month} demand factor and the saved illustrative model. This is not recorded production history.`,
      derivedFrom: ['demandTemplates', 'dependencyModels', 'inventoryRecords', 'capacityRecords'],
      departmentOrder: model.departmentOrder,
      inputMatrix: model.values,
      identityMatrix: calculation.identityMatrix,
      demandVector,
      productionVector: calculation.productionVector,
      intermediateProduction: calculation.intermediateProduction,
      systemMatrix: calculation.systemMatrix,
      diagnostics: calculation.diagnostics,
      capacityAnalysis: calculation.capacityAnalysis,
      createdAt: `${template.month}-15T12:00:00.000Z`,
    };
  });

  const optimisationCases = optimisationTemplates.map((template) => {
    const model = models.find((item) => item.id === template.modelId);
    const demandVector = sumDemand(demand, model.id, '2026-12', model.departmentOrder, template.demandFactor);
    const capacities = capacitiesFor(model, departments, template.capacityFactor, capacityRecords);
    const inventory = inventoryFor(model, departments, template.inventoryFactor, inventoryRecords);
    return {
      ...template,
      period: '2026-12',
      resultSourceType: 'calculated_result',
      resultSourceDescription: 'Calculated by the LP optimiser from the listed illustrative case assumptions.',
      derivedFrom: ['demandFactor', 'capacityFactor', 'inventoryFactor', 'dependencyModels', 'optimisation settings'],
      departmentOrder: model.departmentOrder,
      inputMatrix: model.values,
      demandVector,
      capacities,
      inventory,
      result: {
        ...optimiseProductionModel({
          departmentOrder: model.departmentOrder,
          inputMatrix: model.values,
          demandVector,
          capacities,
          inventory,
          productionCosts: model.departmentOrder.map(() => model.costPerUnit),
          shortagePenalty: model.shortagePenalty,
        }),
        sourceType: 'calculated_result',
        sourceDescription: 'Calculated by the LP optimiser from the listed illustrative case assumptions.',
        derivedFrom: ['demandVector', 'inputMatrix', 'capacities', 'inventory', 'costPerUnit', 'shortagePenalty'],
      },
    };
  });

  return {
    schemaVersion: companySeed.schemaVersion,
    company: { ...companySeed.company },
    activeModelId: companySeed.activeModelId,
    departments,
    products,
    models,
    demand,
    inventoryRecords,
    capacityRecords,
    scenarios,
    history,
    optimisationCases,
    validationExamples: validationExamples.map((item) => ({ ...item })),
    nextCalculationId: 1,
    nextScenarioId: 1,
  };
}
