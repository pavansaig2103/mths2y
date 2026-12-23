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
      description: `Confirmed ${product.code} customer order for ${template.customer}.`,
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
      });
      capacityRecords.push({
        id: `capacity-${model.id}-${departmentId}`,
        modelId: model.id,
        departmentId,
        capacity: Math.round(department.capacity * (1 + (index % 3) * 0.04)),
        unit: model.activityUnit,
        period: '2026-12',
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
      departmentOrder: model.departmentOrder,
      inputMatrix,
      demandVector,
      capacities,
      inventory,
      baselineCalculation,
      baselineOptimisation,
      baselineCapacityAnalysis: baselineCalculation.capacityAnalysis,
      calculation,
      optimisation,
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
      departmentOrder: model.departmentOrder,
      inputMatrix: model.values,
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
      departmentOrder: model.departmentOrder,
      inputMatrix: model.values,
      demandVector,
      capacities,
      inventory,
      result: optimiseProductionModel({
        departmentOrder: model.departmentOrder,
        inputMatrix: model.values,
        demandVector,
        capacities,
        inventory,
        productionCosts: model.departmentOrder.map(() => model.costPerUnit),
        shortagePenalty: model.shortagePenalty,
      }),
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
