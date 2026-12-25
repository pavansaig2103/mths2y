import { analyseCapacity, optimiseProductionModel, solveProductionModel } from '../../../shared/mathEngine.mjs';
import { getDataset, resetDataset, updateDataset } from './storageService';
import { postCalculation } from './calculationService';

function clone(value) {
  return structuredClone(value);
}

function activeModel(dataset) {
  const model = dataset.models.find((item) => item.id === dataset.activeModelId);
  if (!model) throw new Error('The selected production workflow is not available.');
  return model;
}

function demandFor(dataset, model, period) {
  const demandVector = Array(model.departmentOrder.length).fill(0);
  for (const entry of dataset.demand) {
    if (entry.modelId === model.id && entry.period === period) {
      const index = model.departmentOrder.indexOf(entry.department);
      if (index >= 0) demandVector[index] += entry.quantity;
    }
  }
  return demandVector;
}

function departmentFor(dataset, model, id) {
  const department = dataset.departments.find((item) => item.id === id);
  if (!department) return null;
  const capacity = dataset.capacityRecords.find((item) => item.modelId === model.id && item.departmentId === id);
  const inventory = dataset.inventoryRecords.find((item) => item.modelId === model.id && item.departmentId === id);
  return {
    _id: id,
    ...department,
    capacity: capacity?.capacity ?? department.capacity,
    capacitySourceType: capacity?.sourceType ?? department.sourceType,
    capacitySourceDescription: capacity?.sourceDescription ?? department.sourceDescription,
    capacityUnit: capacity?.unit ?? department.unit,
    inventory: inventory?.onHand ?? department.inventory,
    reserved: inventory?.reserved ?? department.reserved,
    inventorySourceType: inventory?.sourceType ?? department.sourceType,
    inventorySourceDescription: inventory?.sourceDescription ?? department.sourceDescription,
    inventoryUnit: inventory?.unit ?? department.unit,
    inWorkflow: model.departmentOrder.includes(id),
    active: department.active && model.departmentOrder.includes(id),
  };
}

function modelOperationalInputs(dataset, model) {
  const departments = model.departmentOrder.map((id) => departmentFor(dataset, model, id));
  if (departments.some((item) => !item || !item.active)) {
    throw new Error('The selected workflow contains an inactive department. Reactivate it or select another workflow.');
  }
  return {
    departments,
    capacities: departments.map((item) => item.capacity),
    inventory: departments.map((item) => Math.max(0, item.inventory - item.reserved)),
  };
}

function analysisFor(result, model, operational) {
  return analyseCapacity(result.productionVector, operational.capacities, operational.inventory).map((row, i) => ({
    ...row,
    departmentId: model.departmentOrder[i],
    name: operational.departments[i].name,
    unit: model.activityUnit,
    sourceType: 'calculated_result',
    sourceDescription: 'Calculated from the saved production vector and current inventory/capacity records.',
    derivedFrom: ['productionVector', 'inventoryRecords', 'capacityRecords'],
    onHand: operational.departments[i].inventory,
    reserved: operational.departments[i].reserved,
  }));
}

function recordsForModel(dataset, key, modelId) {
  return dataset[key].filter((item) => item.modelId === modelId);
}

function setModelMatrix(model, order, values) {
  if (!Array.isArray(order) || !order.length || new Set(order).size !== order.length
    || !Array.isArray(values) || values.length !== order.length
    || values.some((row) => !Array.isArray(row) || row.length !== order.length
      || row.some((value) => typeof value !== 'number' || !Number.isFinite(value) || value < 0))) {
    throw new Error('Matrix values must be a square array of finite non-negative coefficients.');
  }
  const memberIds = new Set(model.departmentOrder);
  if (order.some((id) => !memberIds.has(id))) throw new Error('Dependency matrix contains a department outside this workflow.');
  const oldReasons = new Map(model.edges.map((edge) => [`${edge.from}:${edge.to}`, edge.reason]));
  const oldEdges = new Map(model.edges.map((edge) => [`${edge.from}:${edge.to}`, edge]));
  model.departmentOrder = [...order];
  model.values = values.map((row) => row.map(Number));
  model.edges = model.values.flatMap((row, i) => row.flatMap((coefficient, j) => {
    if (coefficient === 0) return [];
    const key = `${order[i]}:${order[j]}`;
    const prior = oldEdges.get(key);
    const unchanged = prior?.coefficient === coefficient;
    return [{
      ...(unchanged ? prior : {}),
      from: order[i],
      to: order[j],
      coefficient,
      reason: oldReasons.get(key) || 'User-configured production input coefficient.',
      unit: unchanged ? prior.unit : `${model.activityUnit} supplier activity / ${model.activityUnit} receiving output`,
      sourceType: unchanged ? prior.sourceType : 'illustrative_assumption',
      sourceDescription: unchanged ? prior.sourceDescription : 'Coefficient entered or changed in the app; no source evidence was provided, so treat it as an illustrative assumption.',
      applicableProduct: unchanged ? prior.applicableProduct : 'All products in this workflow unless a product-specific recipe is added.',
      applicableDepartment: order[j],
    }];
  }));
}

function publicDemand(dataset, model, entry) {
  const department = departmentFor(dataset, model, entry.department);
  return { ...entry, _id: entry.id, department };
}

function latestCalculation(dataset, modelId) {
  return recordsForModel(dataset, 'history', modelId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] || null;
}

async function calculate(dataset, model, period) {
  const operational = modelOperationalInputs(dataset, model);
  const demandVector = demandFor(dataset, model, period);
  const result = await postCalculation('/api/solve', {
    departmentOrder: model.departmentOrder,
    inputMatrix: model.values,
    demandVector,
  });
  const capacityAnalysis = analysisFor(result, model, operational);
  const createdAt = new Date().toISOString();
  const calculationId = `calculation-${String(dataset.nextCalculationId).padStart(5, '0')}`;
  const record = {
    ...result,
    id: calculationId,
    modelId: model.id,
    modelName: model.name,
    period,
    capacityAnalysis,
    sourceType: 'calculated_result',
    sourceDescription: 'Calculated by the numerical linear-system solver from the saved demand vector and dependency matrix.',
    derivedFrom: ['demandVector', 'inputMatrix'],
    createdAt,
  };
  updateDataset((next) => {
    next.history.unshift(clone(record));
    next.nextCalculationId += 1;
  });
  return record;
}

function capacityAnalysisForSnapshot(dataset, model, snapshot) {
  const departments = model.departmentOrder.map((id) => departmentFor(dataset, model, id));
  return analyseCapacity(
    snapshot.productionVector,
    departments.map((item) => item.capacity),
    departments.map((item) => Math.max(0, item.inventory - item.reserved)),
  ).map((row, i) => ({
    ...row,
    departmentId: model.departmentOrder[i],
    name: departments[i].name,
    unit: model.activityUnit,
    sourceType: 'calculated_result',
    sourceDescription: 'Calculated from the saved gross production vector and the current inventory/capacity records.',
    derivedFrom: ['productionVector', 'inventoryRecords', 'capacityRecords'],
    onHand: departments[i].inventory,
    reserved: departments[i].reserved,
  }));
}

async function routeGet(path, query) {
  const dataset = getDataset();
  const model = activeModel(dataset);
  const params = new URLSearchParams(query || '');
  switch (path) {
    case '/health':
      return { service: 'api', storage: 'localStorage', computation: 'vercel-serverless' };
    case '/company':
      return { ...dataset.company, activeModelId: model.id, modelName: model.name };
    case '/models':
      return dataset.models.map((item) => ({
        id: item.id, name: item.name, code: item.code, productFamily: item.productFamily,
        activityUnit: item.activityUnit, unitConvention: item.unitConvention, departmentCount: item.departmentOrder.length,
      }));
    case '/departments':
      return dataset.departments.map((item) => departmentFor(dataset, model, item.id)).filter(Boolean);
    case '/products':
      return dataset.products.filter((item) => item.modelId === model.id);
    case '/dependencies':
      return {
        departmentOrder: [...model.departmentOrder],
        values: clone(model.values),
        edges: clone(model.edges),
        modelId: model.id,
        activityUnit: model.activityUnit,
        unitConvention: model.unitConvention,
        finalDepartmentId: model.finalDepartmentId,
        sourceType: 'illustrative_assumption',
        sourceDescription: 'Fictional educational dependency model; coefficients have no verified engineering BOM source.',
        costPerUnit: model.costPerUnit,
        costUnit: model.costUnit,
        costSourceType: model.costSourceType,
        costSourceDescription: model.costSourceDescription,
        shortagePenalty: model.shortagePenalty,
        shortagePenaltyUnit: model.shortagePenaltyUnit,
        shortagePenaltySourceType: model.shortagePenaltySourceType,
        shortagePenaltySourceDescription: model.shortagePenaltySourceDescription,
      };
    case '/demand': {
      const period = params.get('period');
      return dataset.demand.filter((item) => item.modelId === model.id && (!period || item.period === period))
        .sort((a, b) => a.period.localeCompare(b.period) || a.customer.localeCompare(b.customer))
        .map((item) => publicDemand(dataset, model, item));
    }
    case '/calculations':
      return recordsForModel(dataset, 'history', model.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 50).map((item) => ({ ...item, _id: item.id }));
    case '/capacity': {
      const latest = latestCalculation(dataset, model.id);
      if (!latest) return null;
      return {
        period: latest.period,
        createdAt: latest.createdAt,
        items: capacityAnalysisForSnapshot(dataset, model, latest),
      };
    }
    case '/inventory':
      return model.departmentOrder.map((id) => departmentFor(dataset, model, id)).filter(Boolean);
    case '/scenarios':
      return recordsForModel(dataset, 'scenarios', model.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((item) => ({ ...item, _id: item.id }));
    case '/optimisation-cases':
      return recordsForModel(dataset, 'optimisationCases', model.id);
    case '/validation-examples':
      return clone(dataset.validationExamples);
    case '/workflow-comparison': {
      return Promise.all(dataset.models.filter((item) => item.active !== false).map(async (item) => {
        const demandVector = demandFor(dataset, item, params.get('period') || new Date().toISOString().slice(0, 7));
        const operational = modelOperationalInputs(dataset, item);
        const calculation = await postCalculation('/api/solve', {
          departmentOrder: item.departmentOrder,
          inputMatrix: item.values,
          demandVector,
        });
        const capacityAnalysis = analysisFor(calculation, item, operational);
        return {
          id: item.id,
          name: item.name,
          code: item.code,
          productFamily: item.productFamily,
          activityUnit: item.activityUnit,
          demandTotal: demandVector.reduce((sum, value) => sum + value, 0),
          grossProductionTotal: calculation.productionVector.reduce((sum, value) => sum + value, 0),
          bottleneckCount: capacityAnalysis.filter((row) => row.status === 'exceeding').length,
          maximumUtilisation: Math.max(0, ...capacityAnalysis.map((row) => row.utilisation || 0)),
          diagnostics: calculation.diagnostics,
        };
      }));
    }
    case '/overview': {
      const latest = latestCalculation(dataset, model.id);
      const allDemand = dataset.demand.filter((entry) => entry.modelId === model.id).reduce((sum, entry) => sum + entry.quantity, 0);
      const analysis = latest?.capacityAnalysis || [];
      return {
        departmentCount: model.departmentOrder.length,
        activeModelCount: dataset.models.filter((item) => item.active !== false).length,
        productLineCount: dataset.products.length,
        selectedProductCount: dataset.products.filter((item) => item.modelId === model.id).length,
        demandTotal: allDemand,
        latestCalculation: latest,
        scenarioCount: recordsForModel(dataset, 'scenarios', model.id).length,
        bottleneckCount: analysis.filter((item) => item.status === 'exceeding').length,
        inventoryShortages: analysis.filter((item) => item.usableInventory < item.grossRequirement).length,
        inventoryTotal: modelOperationalInputs(dataset, model).inventory.reduce((sum, value) => sum + value, 0),
      };
    }
    case '/report.csv': {
      const latest = latestCalculation(dataset, model.id);
      if (!latest) throw new Error('Run a calculation before exporting a report.');
      return csvReport(latest);
    }
    default:
      if (path.startsWith('/calculations/')) {
        const id = path.slice('/calculations/'.length);
        const result = dataset.history.find((item) => item.id === id && item.modelId === model.id);
        if (!result) throw new Error('Calculation not found.');
        return result;
      }
      throw new Error(`Unknown data service route: ${path}`);
  }
}

function csvReport(calculation) {
  const rows = [['Department', 'Gross requirement', 'Usable inventory', 'Net production', 'Capacity', 'Utilisation %', 'Shortage', 'Severity']];
  for (const row of calculation.capacityAnalysis) {
    rows.push([row.name, row.grossRequirement, row.usableInventory, row.netProduction, row.capacity, row.utilisation ?? '', row.shortage, row.severity]);
  }
  return new Blob([rows.map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\r\n')], { type: 'text/csv' });
}

async function routePost(path, body) {
  const dataset = getDataset();
  const model = activeModel(dataset);
  if (path === '/workspace') {
    if (!dataset.models.some((item) => item.id === body.activeModelId && item.active !== false)) throw new Error('Select an available production workflow.');
    updateDataset((next) => { next.activeModelId = body.activeModelId; });
    return { activeModelId: body.activeModelId };
  }
  if (path === '/dataset/reset') {
    const reset = resetDataset();
    return { company: reset.company, reset: true, schemaVersion: reset.schemaVersion };
  }
  if (path === '/calculations') return calculate(dataset, model, body.period || new Date().toISOString().slice(0, 7));
  if (path === '/optimisation') {
    const operational = modelOperationalInputs(dataset, model);
    const demandVector = demandFor(dataset, model, body.period || new Date().toISOString().slice(0, 7));
    return postCalculation('/api/optimise', {
      departmentOrder: model.departmentOrder,
      inputMatrix: model.values,
      demandVector,
      capacities: operational.capacities,
      inventory: operational.inventory,
      productionCosts: model.departmentOrder.map(() => model.costPerUnit),
      shortagePenalty: model.shortagePenalty,
    });
  }
  if (path === '/solve') return postCalculation('/api/solve', body);
  if (path === '/scenarios') return createScenario(dataset, model, body);
  if (path.startsWith('/scenarios/') && path.endsWith('/duplicate')) {
    const id = path.slice('/scenarios/'.length, -'/duplicate'.length);
    const original = dataset.scenarios.find((item) => item.id === id && item.modelId === model.id);
    if (!original) throw new Error('Scenario not found.');
    return createScenario(dataset, model, { ...original, name: `Copy of ${original.name}` });
  }
  if (path === '/departments') {
    const name = String(body.name || '').trim();
    const code = String(body.code || '').trim().toUpperCase();
    if (!name || !code) throw new Error('Department name and code are required.');
    if (dataset.departments.some((item) => item.code.toUpperCase() === code)) throw new Error('Department code must be unique.');
    const id = `${code.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
    const department = {
      id, name, code, description: body.description || '', unit: body.unit || model.activityUnit,
      capacity: nonNegative(body.capacity, 'Capacity'), inventory: nonNegative(body.inventory ?? 0, 'Inventory'),
      reserved: nonNegative(body.reserved ?? 0, 'Reserved inventory'),
      resources: Array.isArray(body.resources) ? body.resources : [], active: body.active !== false,
      sourceType: 'illustrative_assumption',
      sourceDescription: 'Department details were entered in the app. Capacity and stock values are assumptions until supported by source records.',
    };
    if (department.reserved > department.inventory) throw new Error('Reserved inventory cannot exceed on-hand inventory.');
    updateDataset((next) => {
      next.departments.push(department);
      const current = next.models.find((item) => item.id === next.activeModelId);
      if (department.active) {
        current.departmentOrder.push(id);
        current.values.forEach((row) => row.push(0));
        current.values.push(Array(current.departmentOrder.length).fill(0));
      }
      current.edges = [...current.edges];
      next.inventoryRecords.push({ id: `stock-${current.id}-${id}`, modelId: current.id, departmentId: id, onHand: department.inventory, reserved: department.reserved, unit: department.unit, asOf: new Date().toISOString().slice(0, 10), sourceType: 'illustrative_assumption', sourceDescription: 'Entered in the app without an attached stock record; treat as an assumption until verified.' });
      next.capacityRecords.push({ id: `capacity-${current.id}-${id}`, modelId: current.id, departmentId: id, capacity: department.capacity, unit: department.unit, period: new Date().toISOString().slice(0, 7), sourceType: 'illustrative_assumption', sourceDescription: 'Entered in the app without an attached capacity plan; treat as an assumption until verified.' });
    });
    return departmentFor(getDataset(), activeModel(getDataset()), id);
  }
  if (path === '/demand') {
    const quantity = nonNegative(body.quantity, 'Demand quantity');
    const period = validatePeriod(body.period);
    if (typeof body.product !== 'string' || !body.product.trim() || typeof body.department !== 'string' || !body.department) {
      throw new Error('Product and department are required.');
    }
    if (body.customer !== undefined && typeof body.customer !== 'string') throw new Error('Customer must be text.');
    if (!model.departmentOrder.includes(body.department)) throw new Error('Select a department in the current workflow.');
    const entry = {
      id: `order-user-${Date.now().toString(36)}`, modelId: model.id, product: body.product.trim(),
      productId: dataset.products.find((item) => item.modelId === model.id && item.name === body.product.trim())?.id || 'custom-output',
      department: body.department, customer: body.customer?.trim() || 'Manual planning entry', quantity,
      unit: body.unit || model.activityUnit, period, description: body.description || '',
      sourceType: 'customer_record',
      sourceDescription: 'Entered by the user as a customer order. Verify against the original order before treating it as confirmed.',
      applicableDepartment: body.department,
    };
    updateDataset((next) => { next.demand.push(entry); });
    return publicDemand(getDataset(), model, entry);
  }
  throw new Error(`Unknown create route: ${path}`);
}

async function createScenario(dataset, model, body) {
  const { name, departmentOrder, inputMatrix, demandVector, capacities, inventory, period } = body;
  if (typeof name !== 'string' || !name.trim()) throw new Error('Scenario name is required.');
  if (JSON.stringify(departmentOrder) !== JSON.stringify(model.departmentOrder)) throw new Error('Scenario department order must match the selected workflow.');
  const periodValue = validatePeriod(period || new Date().toISOString().slice(0, 7));
  const currentOperational = modelOperationalInputs(dataset, model);
  const baselineDemandVector = demandFor(dataset, model, periodValue);
  const [calculation, optimisation, baselineCalculation, baselineOptimisation] = await Promise.all([
    postCalculation('/api/solve', { departmentOrder, inputMatrix, demandVector }),
    postCalculation('/api/optimise', { departmentOrder, inputMatrix, demandVector, capacities, inventory, productionCosts: departmentOrder.map(() => model.costPerUnit), shortagePenalty: model.shortagePenalty }),
    postCalculation('/api/solve', { departmentOrder: model.departmentOrder, inputMatrix: model.values, demandVector: baselineDemandVector }),
    postCalculation('/api/optimise', { departmentOrder: model.departmentOrder, inputMatrix: model.values, demandVector: baselineDemandVector, capacities: currentOperational.capacities, inventory: currentOperational.inventory, productionCosts: departmentOrder.map(() => model.costPerUnit), shortagePenalty: model.shortagePenalty }),
  ]);
  const baselineCapacityAnalysis = analysisFor(baselineCalculation, model, currentOperational);
  const capacityAnalysis = analyseCapacity(calculation.productionVector, capacities, inventory).map((item, i) => ({
    ...item,
    departmentId: model.departmentOrder[i],
    name: currentOperational.departments[i].name,
    unit: model.activityUnit,
    sourceType: 'calculated_result',
    sourceDescription: 'Calculated from the scenario production vector and the scenario inventory/capacity assumptions.',
    derivedFrom: ['productionVector', 'scenarioInventory', 'scenarioCapacity'],
  }));
  const id = `scenario-${String(dataset.nextScenarioId).padStart(4, '0')}`;
  const scenario = {
    id, name: name.trim(), modelId: model.id, period: periodValue,
    sourceType: 'illustrative_assumption',
    sourceDescription: 'User-entered what-if assumptions for demand, dependencies, capacity, and usable inventory; not a forecast or verified operating record.',
    unit: model.activityUnit,
    demandVectorUnit: model.activityUnit,
    inputCoefficientUnit: `${model.activityUnit} supplier activity / ${model.activityUnit} receiving output`,
    capacityUnit: model.activityUnit,
    inventoryUnit: model.activityUnit,
    departmentOrder: [...departmentOrder], inputMatrix: clone(inputMatrix), demandVector: [...demandVector],
    capacities: [...capacities], inventory: [...inventory],
    baselineCalculation: {
      ...baselineCalculation,
      capacityAnalysis: baselineCapacityAnalysis,
      sourceType: 'calculated_result',
      sourceDescription: 'Calculated from the saved baseline demand and dependency inputs.',
      derivedFrom: ['demandVector', 'inputMatrix'],
    },
    baselineOptimisation: {
      ...baselineOptimisation,
      sourceType: 'calculated_result',
      sourceDescription: 'Calculated by the linear optimiser from the baseline demand, dependency, inventory, capacity, and cost assumptions.',
      derivedFrom: ['demandVector', 'inputMatrix', 'capacities', 'inventory', 'productionCosts', 'shortagePenalty'],
    },
    baselineCapacities: currentOperational.capacities,
    baselineInventory: currentOperational.inventory, baselineCapacityAnalysis,
    calculation: {
      ...calculation,
      capacityAnalysis,
      sourceType: 'calculated_result',
      sourceDescription: 'Calculated from the scenario demand and dependency inputs using the numerical linear-system solver.',
      derivedFrom: ['demandVector', 'inputMatrix'],
    },
    optimisation: {
      ...optimisation,
      sourceType: 'calculated_result',
      sourceDescription: 'Calculated by the linear optimiser from the scenario demand, dependency, inventory, capacity, and cost assumptions.',
      derivedFrom: ['demandVector', 'inputMatrix', 'capacities', 'inventory', 'productionCosts', 'shortagePenalty'],
    },
    capacityAnalysis, createdAt: new Date().toISOString(),
  };
  updateDataset((next) => {
    next.scenarios.push(scenario);
    next.nextScenarioId += 1;
  });
  return { ...scenario, _id: id };
}

function nonNegative(value, label) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`${label} must be a finite non-negative number.`);
  }
  return value;
}

function validatePeriod(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}$/.test(value) || Number(value.slice(5)) < 1 || Number(value.slice(5)) > 12) {
    throw new Error('Planning period must use YYYY-MM format.');
  }
  return value;
}

async function routePut(path, body) {
  const dataset = getDataset();
  const model = activeModel(dataset);
  if (path === '/dependencies') {
    updateDataset((next) => setModelMatrix(activeModel(next), body.departmentOrder, body.values));
    return routeGet('/dependencies');
  }
  if (path.startsWith('/departments/')) {
    const id = path.slice('/departments/'.length);
    const department = dataset.departments.find((item) => item.id === id);
    if (!department) throw new Error('Department not found.');
    const inventoryValue = body.inventory === undefined ? departmentFor(dataset, model, id)?.inventory ?? department.inventory : nonNegative(body.inventory, 'Inventory');
    const reservedValue = body.reserved === undefined ? departmentFor(dataset, model, id)?.reserved ?? department.reserved : nonNegative(body.reserved, 'Reserved inventory');
    if (reservedValue > inventoryValue) throw new Error('Reserved inventory cannot exceed on-hand inventory.');
    updateDataset((next) => {
      const item = next.departments.find((entry) => entry.id === id);
      const { active, inWorkflow, ...editable } = body;
      if (body.resources !== undefined && !Array.isArray(body.resources)) throw new Error('Resources must be an array.');
      if (body.code && next.departments.some((other) => other.id !== id && other.code.toUpperCase() === body.code.trim().toUpperCase())) {
        throw new Error('Department code must be unique.');
      }
      Object.assign(item, editable, { code: body.code ? body.code.trim().toUpperCase() : item.code });
      for (const record of next.inventoryRecords.filter((entry) => entry.departmentId === id)) {
        if (body.inventory !== undefined) {
          record.onHand = inventoryValue;
          record.sourceType = 'inventory_record';
          record.sourceDescription = 'Updated by the user in the app. Verify against the physical stock record and record its reference before operational use.';
        }
        if (body.reserved !== undefined) {
          record.reserved = reservedValue;
          record.sourceType = 'inventory_record';
          record.sourceDescription = 'Updated by the user in the app. Verify against the reservation record and record its reference before operational use.';
        }
      }
      if (body.capacity !== undefined) {
        const capacity = nonNegative(body.capacity, 'Capacity');
        next.capacityRecords.filter((entry) => entry.departmentId === id).forEach((record) => {
          record.capacity = capacity;
          record.sourceType = 'capacity_record';
          record.sourceDescription = 'Updated by the user in the app. Verify against the period capacity plan and record its reference before operational use.';
        });
      }
      const current = next.models.find((itemModel) => itemModel.id === next.activeModelId);
      if (active === false) removeDepartmentFromModel(current, id);
      if (active === true && !current.departmentOrder.includes(id)) {
        item.active = true;
        current.departmentOrder.push(id);
        current.values.forEach((row) => row.push(0));
        current.values.push(Array(current.departmentOrder.length).fill(0));
      }
    });
    return departmentFor(getDataset(), activeModel(getDataset()), id) || { ...department, ...body, inWorkflow: false, active: false };
  }
  if (path.startsWith('/inventory/')) {
    const id = path.slice('/inventory/'.length);
    const existing = departmentFor(dataset, model, id);
    if (!existing) throw new Error('Department not found in this workflow.');
    const onHand = body.inventory === undefined ? existing.inventory : nonNegative(body.inventory, 'Inventory');
    const reserved = body.reserved === undefined ? existing.reserved : nonNegative(body.reserved, 'Reserved inventory');
    if (reserved > onHand) throw new Error('Reserved inventory cannot exceed on-hand inventory.');
    updateDataset((next) => {
      const record = next.inventoryRecords.find((item) => item.modelId === model.id && item.departmentId === id);
      record.onHand = onHand;
      record.reserved = reserved;
      record.sourceType = 'inventory_record';
      record.sourceDescription = 'Updated by the user in the app. Verify against the physical stock/reservation record and record its reference before operational use.';
    });
    return departmentFor(getDataset(), activeModel(getDataset()), id);
  }
  if (path.startsWith('/demand/')) {
    const id = path.slice('/demand/'.length);
    let updated;
    updateDataset((next) => {
      const entry = next.demand.find((item) => item.id === id && item.modelId === model.id);
      if (!entry) throw new Error('Demand record not found.');
      if (body.quantity !== undefined) entry.quantity = nonNegative(body.quantity, 'Demand quantity');
      if (body.period !== undefined) entry.period = validatePeriod(body.period);
      if (body.product !== undefined) {
        if (typeof body.product !== 'string' || !body.product.trim()) throw new Error('Product is required.');
        entry.product = body.product.trim();
        entry.productId = dataset.products.find((item) => item.modelId === model.id && item.name === entry.product)?.id || 'custom-output';
      }
      if (body.customer !== undefined) {
        if (typeof body.customer !== 'string' || !body.customer.trim()) throw new Error('Customer is required.');
        entry.customer = body.customer.trim();
      }
      if (body.department !== undefined) {
        if (!model.departmentOrder.includes(body.department)) throw new Error('Select a department in the current workflow.');
        entry.department = body.department;
      }
      if (body.unit !== undefined) entry.unit = String(body.unit);
      if (body.description !== undefined) entry.description = String(body.description);
      if (body.quantity !== undefined || body.period !== undefined || body.department !== undefined || body.product !== undefined) {
        entry.sourceType = 'customer_record';
        entry.sourceDescription = 'Updated by the user in the app. Verify against the original customer order before treating it as confirmed.';
      }
      updated = clone(entry);
    });
    return publicDemand(getDataset(), model, updated);
  }
  if (path.startsWith('/scenarios/')) {
    const id = path.slice('/scenarios/'.length);
    let result;
    updateDataset((next) => {
      const scenario = next.scenarios.find((item) => item.id === id && item.modelId === model.id);
      if (!scenario) throw new Error('Scenario not found.');
      if (typeof body.name !== 'string' || !body.name.trim()) throw new Error('Scenario name is required.');
      scenario.name = body.name.trim();
      result = clone(scenario);
    });
    return result;
  }
  throw new Error(`Unknown update route: ${path}`);
}

function removeDepartmentFromModel(model, id) {
  const index = model.departmentOrder.indexOf(id);
  if (index < 0) return;
  if (model.departmentOrder.length < 2) throw new Error('A production workflow must keep at least one active department.');
  model.departmentOrder.splice(index, 1);
  model.values.splice(index, 1);
  model.values.forEach((row) => row.splice(index, 1));
  model.edges = model.edges.filter((edge) => edge.from !== id && edge.to !== id);
}

function routeDelete(path) {
  const dataset = getDataset();
  const model = activeModel(dataset);
  if (path.startsWith('/departments/')) {
    const id = path.slice('/departments/'.length);
    if (dataset.models.some((item) => item.departmentOrder.includes(id))
      || dataset.demand.some((item) => item.department === id)
      || dataset.history.some((item) => item.departmentOrder.includes(id))) {
      throw new Error('This department is referenced by a workflow or demand. Mark it inactive instead of deleting it.');
    }
    updateDataset((next) => { next.departments = next.departments.filter((item) => item.id !== id); });
    return { id };
  }
  if (path.startsWith('/demand/')) {
    const id = path.slice('/demand/'.length);
    updateDataset((next) => { next.demand = next.demand.filter((item) => item.id !== id || item.modelId !== model.id); });
    return { id };
  }
  if (path.startsWith('/scenarios/')) {
    const id = path.slice('/scenarios/'.length);
    let removed = false;
    updateDataset((next) => {
      const before = next.scenarios.length;
      next.scenarios = next.scenarios.filter((item) => item.id !== id || item.modelId !== model.id);
      removed = next.scenarios.length < before;
    });
    if (!removed) throw new Error('Scenario not found.');
    return { id };
  }
  throw new Error(`Unknown delete route: ${path}`);
}

export async function get(path, options = {}) {
  const [pathname, query = ''] = path.split('?');
  const data = await routeGet(pathname, query);
  if (pathname === '/report.csv' && options.responseType === 'blob') return { data };
  return { data };
}

export async function post(path, body = {}) {
  return { data: await routePost(path, body) };
}

export async function put(path, body = {}) {
  return { data: await routePut(path, body) };
}

export async function remove(path) {
  return { data: routeDelete(path) };
}

export function getActiveModelId() {
  return getDataset().activeModelId;
}

export function getLocalDataset() {
  return clone(getDataset());
}

export { solveProductionModel, optimiseProductionModel };
