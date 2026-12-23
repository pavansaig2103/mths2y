# Aurelia Industrial Manufacturing Group

A self-contained mathematical production-planning demonstration for a fictional industrial manufacturer. The React/Vite application, browser-persisted demo dataset, and JavaScript mathematics are in one repository and deploy together through Vercel.

## Architecture

- **Frontend:** React, Vite, JavaScript, React Router, Tailwind CSS, Recharts, React Flow.
- **Mathematical API:** Node.js Vercel Functions at `/api/solve`, `/api/optimise`, and `/api/health`.
- **Shared engine:** [`shared/mathEngine.mjs`](./shared/mathEngine.mjs) is used by the browser application for seed verification and by the serverless calculation endpoints.
- **Persistence:** one versioned `localStorage` object per browser. Seed JSON files are read-only defaults; Vercel function filesystems are never used for persistence.
- **Development:** Vite includes middleware for the same Vercel function handlers, so `npm run dev` serves both the app and `/api/*`.
- **Deployment:** `vercel.json` configures the Vite build, Node.js 22 functions and SPA fallback.

```text
api/                         Vercel serverless health, solve and LP handlers
shared/mathEngine.mjs        Matrix, numerical and LP engine
frontend/
  src/App.jsx                Workflow UI, dashboard and mathematical explorer
  src/api.js                 Browser data-service interface
  src/services/
    dataService.js           CRUD, calculations, scenario and report operations
    storageService.js        Versioned browser persistence and reset
    seedBuilder.js           Deterministic seed preparation and computed examples
    calculationService.js    Requests to serverless mathematical endpoints
  src/data/seed/             Company, workflow and planning JSON defaults
  src/MathInsight.jsx         Contextual mathematical explanations
test/                         Solver, API and company seed regression tests
vercel.json                   Single-repository Vercel deployment configuration
```

## Demonstration dataset

On first launch the app prepares the **AURELIA INDUSTRIAL MANUFACTURING GROUP** dataset:

- 18 departments, 12 product lines, four distinct production workflows.
- 78 explained, non-zero dependency relationships across the workflow-specific models.
- 100 customer demand orders, 56 inventory records, and 56 capacity records.
- 30 historical runs computed from stored input snapshots and reproducible with the engine.
- 15 independently solved what-if scenarios and 10 constrained optimisation cases.
- A workflow selector switches the matrix, demand, inventory, capacity, history and scenarios in context. The dashboard also calculates cross-workflow comparisons.

Every workflow uses its own department order, dependency matrix, demand vector and activity-unit label. Since real industrial service activities do not share a natural physical unit, this academic simulation explicitly uses a separately normalised **workflow-equivalent activity unit** in each model. Coefficients have per-edge explanations; they are not randomly generated. Demand is assigned to the workflow's distribution output.

The educational three-department worked example is labelled illustrative and kept separate from the Aurelia company workflows. It is solved by the mathematical API when requested.

## Mathematical model

For the selected workflow, `A[i][j]` is the workflow-equivalent input activity from supplying department `i` needed for one unit of output activity `j`.

```text
x = Ax + d
(I - A)x = d
x = solve(I - A, d)
```

The shared JavaScript engine validates matrix/vector dimensions, numeric finite values, non-negative coefficients and demand, singular systems, residual error, condition estimates, negative solutions and the spectral radius. It constructs `I` and `I − A` dynamically and uses partial-pivot Gaussian elimination, never an explicit inverse. Spectral radius is estimated using a shifted Perron power iteration, with nilpotent input networks detected separately. `ρ(A) < 1` is shown as a sufficient productivity condition, not as a singularity test.

Inventory and capacity are a separate operational estimate: `usable stock = max(0, on-hand − reserved)` and `net production = max(0, gross requirement − usable stock)`. The original gross solution is retained. Capacity status is within, near (80% default threshold) or exceeding; a zero-capacity department with positive production is marked as an infinite-utilisation bottleneck.

The LP uses a two-phase simplex solver in JavaScript. For production `q`, external unmet demand `u`, usable stock `s`, production unit costs `c`, and penalty `λ`:

```text
minimise  Σ cᵢqᵢ + λΣuᵢ
subject to (I − A)q + u ≥ d − s
           0 ≤ qᵢ ≤ capacityᵢ
           0 ≤ uᵢ ≤ dᵢ
```

The shortage variable is bounded by external demand, preventing internal-input deficits from being misreported as customer shortfall. The seeded objective uses explicit workflow-specific unit costs and a 1000-per-unit unmet-demand penalty. It is returned separately from the unconstrained matrix solution.

## Browser data and reset

All user edits, calculation history, and saved scenarios are stored together under the versioned `aurelia-industrial-demo` key. Startup initialises from `frontend/src/data/seed/`; updates persist locally and survive reloads. Use **Reset demo** in the app header and confirm to restore the original dataset. There is no account sync or shared server database; browser data is local to that browser profile.

## Run locally

Requirements: Node.js 22.x and npm. No Python, MongoDB, Express server, Atlas account, paid service, Docker, or environment variables are required.

```powershell
npm --prefix frontend install
npm run dev
```

Open the local URL printed by Vite (normally `http://127.0.0.1:5173`). The development server routes `/api/*` to the same handlers used by Vercel Functions.

## API functions

Requests and responses use JSON and `{ "success": true, "data": ... }`; invalid inputs return 422, wrong methods 405, and unexpected server errors expose a safe message without a stack trace.

| Method | Endpoint | Request | Result |
| --- | --- | --- | --- |
| GET | `/api/health` | — | Function runtime health |
| POST | `/api/solve` | `{ "departmentOrder": [], "inputMatrix": [[]], "demandVector": [] }` | `A`, `I`, `I − A`, intermediate inputs, `d`, `x`, diagnostics |
| POST | `/api/optimise` | Solve inputs plus `capacities`, `inventory`, optional `productionCosts`, `shortagePenalty` | LP status, objective, production, unmet demand and constraints |

Department, matrix, demand, inventory, history, scenario, reset, and CSV operations are browser data-service operations, not server endpoints. Calculation and optimisation requests go to Vercel Functions.

## Tests and build

```powershell
npm run test:engine
npm run test:api
npm run test:ui
npm test
npm run build
```

Tests cover matrix construction and orientation, the independently checked `[210, 100, 100]` example, zero demand, cycles, singular and invalid models, numerical conditioning, capacity/inventory severity, LP trade-offs and shortage semantics, all seeded model dimensions and reproducibility, serverless functions, matrix editing and localStorage persistence/reset.

The Mathematical Explorer also sends seeded invalid-model examples to the active solver, so singularity, dimension, and coefficient validation can be observed in the running app. Resource labels are descriptive metadata; the optimiser currently constrains department capacity and external unmet demand, not shared cross-department labour or equipment pools.

## Deploy to Vercel

1. Import this repository into Vercel with the project root set to the repository root.
2. Use the checked-in Vercel settings: install command `npm --prefix frontend install --no-audit --no-fund`, build command `npm run build`, output directory `frontend/dist`, Node.js 22 functions.
3. Deploy. No environment variables or external services are required.

The SPA fallback supports directly refreshed React routes; `/api/*` resolves to the serverless functions. Browser data remains in each user's localStorage and is not backed up or shared between users. Clearing browser data resets it to the checked-in seed dataset on next launch.
