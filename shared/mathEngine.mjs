export class ModelInputError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ModelInputError';
  }
}

function validateModel(departmentOrder, inputMatrix, demandVector) {
  const n = departmentOrder?.length;
  if (!Number.isInteger(n) || n < 1 || new Set(departmentOrder).size !== n
    || departmentOrder.some((id) => typeof id !== 'string' || !id.trim())) {
    throw new ModelInputError('Department order must contain unique, non-empty identifiers.');
  }
  if (!Array.isArray(inputMatrix) || inputMatrix.length !== n
    || inputMatrix.some((row) => !Array.isArray(row) || row.length !== n)) {
    throw new ModelInputError(`Input matrix must be square with shape (${n}, ${n}).`);
  }
  if (!Array.isArray(demandVector) || demandVector.length !== n) {
    throw new ModelInputError(`Demand vector must have length ${n}.`);
  }
  if (inputMatrix.some((row) => row.some((value) => typeof value !== 'number'))
    || demandVector.some((value) => typeof value !== 'number')) {
    throw new ModelInputError('Matrix and demand entries must be numeric values.');
  }
  const matrix = inputMatrix.map((row) => row.map(Number));
  const demand = demandVector.map(Number);
  if (matrix.flat().some((value) => !Number.isFinite(value)) || demand.some((value) => !Number.isFinite(value))) {
    throw new ModelInputError('Matrix and demand values must be finite numbers.');
  }
  if (matrix.some((row) => row.some((value) => value < 0)) || demand.some((value) => value < 0)) {
    throw new ModelInputError('Dependency coefficients and demand cannot be negative.');
  }
  return { n, matrix, demand };
}

export function identityMatrix(size) {
  if (!Number.isInteger(size) || size < 0) throw new ModelInputError('Identity matrix size must be a non-negative integer.');
  return Array.from({ length: size }, (_, i) => Array.from({ length: size }, (_, j) => i === j ? 1 : 0));
}

export function subtractMatrices(left, right) {
  if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length
    || left.some((row, i) => !Array.isArray(row) || !Array.isArray(right[i]) || row.length !== right[i].length)) {
    throw new ModelInputError('Matrices must have matching dimensions for subtraction.');
  }
  return left.map((row, i) => row.map((value, j) => Number(value) - Number(right[i][j])));
}

export function multiplyMatrixVector(matrix, vector) {
  if (!Array.isArray(matrix) || !Array.isArray(vector) || matrix.some((row) => !Array.isArray(row) || row.length !== vector.length)) {
    throw new ModelInputError('Matrix and vector dimensions do not match for multiplication.');
  }
  return matrix.map((row) => row.reduce((sum, value, i) => sum + value * vector[i], 0));
}

function solveLinearSystem(system, demand) {
  const n = demand.length;
  const augmented = system.map((row, i) => [...row, demand[i]]);
  let largestPivot = 0;
  let smallestPivot = Infinity;
  const pivotTolerance = Number.EPSILON * n * 8 * Math.max(...system.flat().map(Math.abs));
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < n; row += 1) {
      if (Math.abs(augmented[row][col]) > Math.abs(augmented[pivot][col])) pivot = row;
    }
    const magnitude = Math.abs(augmented[pivot][col]);
    if (magnitude <= pivotTolerance) {
      throw new ModelInputError('The system matrix (I - A) is singular; no unique solution exists.');
    }
    [augmented[col], augmented[pivot]] = [augmented[pivot], augmented[col]];
    largestPivot = Math.max(largestPivot, magnitude);
    smallestPivot = Math.min(smallestPivot, magnitude);
    for (let row = col + 1; row < n; row += 1) {
      const factor = augmented[row][col] / augmented[col][col];
      augmented[row][col] = 0;
      for (let j = col + 1; j <= n; j += 1) augmented[row][j] -= factor * augmented[col][j];
    }
  }
  const result = Array(n).fill(0);
  for (let row = n - 1; row >= 0; row -= 1) {
    let value = augmented[row][n];
    for (let j = row + 1; j < n; j += 1) value -= augmented[row][j] * result[j];
    result[row] = value / augmented[row][row];
  }
  return { result, pivotRatio: largestPivot / smallestPivot };
}

function estimateConditionNumber(system) {
  const size = system.length;
  const inverseColumns = Array.from({ length: size }, (_, column) => {
    const unit = Array.from({ length: size }, (_, row) => row === column ? 1 : 0);
    return solveLinearSystem(system, unit).result;
  });
  const inverse = Array.from({ length: size }, (_, row) => inverseColumns.map((column) => column[row]));
  return infinityNorm(system) * infinityNorm(inverse);
}

function spectralRadius(matrix) {
  const n = matrix.length;
  if (!matrix.flat().some((value) => value !== 0)) return 0;
  let nilpotentCheck = Array(n).fill(1);
  for (let power = 0; power < n; power += 1) {
    nilpotentCheck = multiplyMatrixVector(matrix, nilpotentCheck);
    if (nilpotentCheck.every((value) => value === 0)) return 0;
  }
  const shift = 1;
  const shifted = matrix.map((row, i) => row.map((value, j) => value + (i === j ? shift : 0)));
  let vector = Array(n).fill(1);
  for (let iteration = 0; iteration < 2000; iteration += 1) {
    const product = multiplyMatrixVector(shifted, vector);
    const norm = Math.max(...product);
    if (norm === 0) return 0;
    const next = product.map((value) => value / norm);
    const ratios = product.map((value, i) => value / vector[i]);
    const lower = Math.min(...ratios);
    const upper = Math.max(...ratios);
    vector = next;
    if (upper - lower <= 1e-13 * Math.max(1, upper)) return Math.max(0, (lower + upper) / 2 - shift);
  }
  const product = multiplyMatrixVector(shifted, vector);
  const estimate = vector.reduce((sum, value, i) => sum + value * product[i], 0)
    / vector.reduce((sum, value) => sum + value * value, 0);
  return Math.max(0, estimate - shift);
}

function infinityNorm(matrix) {
  return Math.max(...matrix.map((row) => row.reduce((sum, value) => sum + Math.abs(value), 0)));
}

export function solveProductionModel(departmentOrder, inputMatrix, demandVector) {
  const { n, matrix, demand } = validateModel(departmentOrder, inputMatrix, demandVector);
  const identity = identityMatrix(n);
  const system = subtractMatrices(identity, matrix);
  const { result: production } = solveLinearSystem(system, demand);
  const conditionNumber = estimateConditionNumber(system);
  if (!Number.isFinite(conditionNumber)) {
    throw new ModelInputError('The system matrix is numerically too ill-conditioned to solve reliably.');
  }
  if (production.some((value) => !Number.isFinite(value))) {
    throw new ModelInputError('The solution contains non-finite production values.');
  }
  const solutionScale = Math.max(
    1,
    ...demand.map(Math.abs),
    infinityNorm(system) * Math.max(...production.map(Math.abs)),
  );
  const tolerance = Number.EPSILON * solutionScale * 10 * n;
  if (production.some((value) => value < -tolerance)) {
    throw new ModelInputError('The model produces a negative production requirement; review its coefficients.');
  }
  const cleanProduction = production.map((value) => value < 0 ? 0 : value);
  const residual = multiplyMatrixVector(system, cleanProduction).map((value, i) => value - demand[i]);
  const intermediateProduction = multiplyMatrixVector(matrix, cleanProduction);
  const radius = spectralRadius(matrix);
  return {
    success: true,
    departmentOrder,
    inputMatrix: matrix,
    identityMatrix: identity,
    systemMatrix: system,
    demandVector: demand,
    productionVector: cleanProduction,
    intermediateProduction,
    diagnostics: {
      spectralRadius: radius,
      conditionNumber,
      conditionNumberEstimate: conditionNumber,
      isProductive: radius < 1,
      isValid: true,
      isIllConditioned: conditionNumber >= 1e12,
      residualNorm: Math.max(...residual.map(Math.abs)),
    },
  };
}

export function analyseCapacity(productionVector, capacities, inventory, threshold = 80) {
  const n = productionVector?.length;
  if (!Number.isInteger(n) || !n || !Array.isArray(capacities) || capacities.length !== n
    || !Array.isArray(inventory) || inventory.length !== n) {
    throw new ModelInputError('Production, capacity, and inventory vectors must have matching dimensions.');
  }
  if (!Number.isFinite(threshold) || threshold < 0 || threshold >= 100
    || [...productionVector, ...capacities, ...inventory].some((value) => !Number.isFinite(value) || value < 0)) {
    throw new ModelInputError('Capacity analysis values must be finite and non-negative; threshold must be from 0 to below 100.');
  }
  return productionVector.map((grossRequirement, i) => {
    const usableInventory = inventory[i];
    const netProduction = Math.max(0, grossRequirement - usableInventory);
    const utilisation = capacities[i] > 0 ? netProduction / capacities[i] * 100 : (netProduction > 0 ? null : 0);
    const status = utilisation === null || utilisation > 100 ? 'exceeding' : utilisation >= threshold ? 'near' : 'within';
    return {
      grossRequirement,
      usableInventory,
      netProduction,
      capacity: capacities[i],
      utilisation,
      shortage: Math.max(0, netProduction - capacities[i]),
      status,
      severity: status === 'exceeding' ? 'critical' : status === 'near' ? 'warning' : 'normal',
    };
  });
}

export function optimiseProductionModel({
  departmentOrder, inputMatrix, demandVector, capacities, inventory,
  productionCosts, shortagePenalty = 1000,
}) {
  const { n, matrix, demand } = validateModel(departmentOrder, inputMatrix, demandVector);
  const vectors = { capacities, inventory, productionCosts: productionCosts || Array(n).fill(1) };
  for (const [label, values] of Object.entries(vectors)) {
    if (!Array.isArray(values) || values.length !== n || values.some((value) => typeof value !== 'number' || !Number.isFinite(value) || value < 0)) {
      throw new ModelInputError(`${label} must contain ${n} finite non-negative values.`);
    }
  }
  if (!Number.isFinite(shortagePenalty) || shortagePenalty <= 0) {
    throw new ModelInputError('Shortage penalty must be a finite positive number.');
  }

  // Two-phase simplex solves the bounded LP in standard form: max cᵀx subject to Bx ≤ b, x ≥ 0.
  const materialBalance = subtractMatrices(identityMatrix(n), matrix);
  const constraints = [];
  const rhs = [];
  for (let i = 0; i < n; i += 1) {
    constraints.push([
      ...materialBalance[i].map((value) => -value),
      ...Array.from({ length: n }, (_, j) => i === j ? -1 : 0),
    ]);
    rhs.push(vectors.inventory[i] - demand[i]);
    constraints.push([...Array.from({ length: n }, (_, j) => i === j ? 1 : 0), ...Array(n).fill(0)]);
    rhs.push(capacities[i]);
    constraints.push([...Array(n).fill(0), ...Array.from({ length: n }, (_, j) => i === j ? 1 : 0)]);
    rhs.push(demand[i]);
  }
  const costs = vectors.productionCosts;
  const objective = [...costs.map((value) => -value), ...Array(n).fill(-shortagePenalty)];
  const solved = simplexMaximize(constraints, rhs, objective);
  const productionVector = solved.slice(0, n);
  const unmetDemandVector = solved.slice(n);
  return {
    success: true,
    departmentOrder,
    status: 'optimal',
    objectiveValue: productionVector.reduce((sum, value, i) => sum + value * costs[i], 0)
      + unmetDemandVector.reduce((sum, value) => sum + value * shortagePenalty, 0),
    productionVector,
    unmetDemandVector,
    inventoryVector: vectors.inventory,
    capacityVector: capacities,
    resourceUtilisation: productionVector.map((value, i) => capacities[i] > 0 ? value / capacities[i] * 100 : (value === 0 ? 0 : null)),
    objectiveFunction: { expression: 'min Σ cᵢqᵢ + λΣuᵢ', productionCosts: costs, shortagePenalty },
    constraints: ['(I - A)q + u ≥ d - s', '0 ≤ qᵢ ≤ capacityᵢ', '0 ≤ uᵢ ≤ dᵢ'],
    objective: 'Minimise production cost plus shortage penalty, subject to material balance and production capacity.',
  };
}

function simplexMaximize(a, b, c) {
  const rows = a.length;
  const columns = c.length;
  const tableau = Array.from({ length: rows + 2 }, () => Array(columns + 2).fill(0));
  const basis = Array(rows);
  const nonBasis = Array(columns + 1);
  for (let i = 0; i < rows; i += 1) {
    for (let j = 0; j < columns; j += 1) tableau[i][j] = a[i][j];
    basis[i] = columns + i;
    tableau[i][columns] = -1;
    tableau[i][columns + 1] = b[i];
  }
  for (let j = 0; j < columns; j += 1) {
    nonBasis[j] = j;
    tableau[rows][j] = -c[j];
  }
  nonBasis[columns] = -1;
  tableau[rows + 1][columns] = 1;

  const pivot = (leaving, entering) => {
    const value = tableau[leaving][entering];
    for (let i = 0; i < rows + 2; i += 1) {
      if (i === leaving) continue;
      for (let j = 0; j < columns + 2; j += 1) {
        if (j !== entering) tableau[i][j] -= tableau[leaving][j] * tableau[i][entering] / value;
      }
    }
    for (let j = 0; j < columns + 2; j += 1) {
      if (j !== entering) tableau[leaving][j] /= value;
    }
    for (let i = 0; i < rows + 2; i += 1) {
      if (i !== leaving) tableau[i][entering] /= -value;
    }
    tableau[leaving][entering] = 1 / value;
    [basis[leaving], nonBasis[entering]] = [nonBasis[entering], basis[leaving]];
  };

  const runSimplex = (phase) => {
    const objectiveRow = phase === 1 ? rows + 1 : rows;
    const iterationLimit = Math.max(10000, rows * columns * 20);
    for (let iteration = 0; iteration < iterationLimit; iteration += 1) {
      let entering = -1;
      for (let j = 0; j <= columns; j += 1) {
        if (phase === 2 && nonBasis[j] === -1) continue;
        if (entering === -1 || tableau[objectiveRow][j] < tableau[objectiveRow][entering] - 1e-10
          || (Math.abs(tableau[objectiveRow][j] - tableau[objectiveRow][entering]) <= 1e-10
            && nonBasis[j] < nonBasis[entering])) entering = j;
      }
      if (entering === -1 || tableau[objectiveRow][entering] >= -1e-10) return true;
      let leaving = -1;
      for (let i = 0; i < rows; i += 1) {
        if (tableau[i][entering] <= 1e-10) continue;
        const ratio = tableau[i][columns + 1] / tableau[i][entering];
        const best = leaving < 0 ? Infinity : tableau[leaving][columns + 1] / tableau[leaving][entering];
        if (ratio < best - 1e-10 || (Math.abs(ratio - best) <= 1e-10 && basis[i] < basis[leaving])) leaving = i;
      }
      if (leaving < 0) throw new ModelInputError('Optimisation is unbounded for the supplied constraints.');
      pivot(leaving, entering);
    }
    throw new ModelInputError('Optimisation exceeded its numerical iteration limit.');
  };

  let mostNegative = 0;
  for (let i = 1; i < rows; i += 1) {
    if (tableau[i][columns + 1] < tableau[mostNegative][columns + 1]) mostNegative = i;
  }
  if (tableau[mostNegative][columns + 1] < -1e-10) {
    pivot(mostNegative, columns);
    if (!runSimplex(1) || tableau[rows + 1][columns + 1] < -1e-8) {
      throw new ModelInputError('Optimisation problem is infeasible for the supplied capacity and demand.');
    }
    if (Math.abs(tableau[rows + 1][columns + 1]) > 1e-8) {
      throw new ModelInputError('Optimisation problem is infeasible for the supplied capacity and demand.');
    }
    const artificialRow = basis.indexOf(-1);
    if (artificialRow >= 0) {
      let entering = 0;
      for (let j = 1; j <= columns; j += 1) {
        if (Math.abs(tableau[artificialRow][j]) > Math.abs(tableau[artificialRow][entering])) entering = j;
      }
      if (Math.abs(tableau[artificialRow][entering]) > 1e-10) pivot(artificialRow, entering);
    }
  }
  if (!runSimplex(2)) throw new ModelInputError('Optimisation did not converge.');
  const solution = Array(columns).fill(0);
  for (let i = 0; i < rows; i += 1) {
    if (basis[i] < columns) solution[basis[i]] = Math.max(0, tableau[i][columns + 1]);
  }
  return solution;
}
