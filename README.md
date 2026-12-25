# Aurelia Motor Works

A self-contained production-planning demonstration for a small fictional motor manufacturer. The React/Vite app, compact browser-persisted sample, and JavaScript mathematics deploy together through Vercel.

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
  src/App.jsx                Landing page, overview and planning screens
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

## Small sample dataset

The app starts at a welcome page. Open **Production overview** to see the **Aurelia Motor Works** example:

- 6 production departments and 3 motor products.
- 6 named input relationships in one readable 6 × 6 matrix.
- 9 customer orders across 3 months, with 6 inventory and 6 capacity records.
- 3 reproducible calculation-history entries, 3 what-if scenarios, and 3 optimisation examples.

All departments use the clearly labelled **motor-equivalent unit (MEU)** for this educational example. Matrix rows are the supplying department; columns are the department that consumes that input. Each non-zero coefficient has a plain-language explanation. Customer demand is assigned to Shipping.

The app labels the company, customers, orders, products, dependency coefficients, stock, capacities, costs, scenarios, and preloaded calculation history as **fictional illustrative data**. It does not claim these values came from company records. Values entered by a user are identified as user-entered records and explicitly described as unverified until compared with their source document. Solver outputs are marked as calculated results and identify the data they depend on.

The educational three-department worked example is labelled illustrative and kept separate from the motor plan. Its numbers never enter Aurelia's six-department dataset.

## Student guide: from recipe to production vector

Open **Production recipe** before the matrix. Each production step lists its upstream inputs and explains the assumption behind each non-zero coefficient. The recipe is pedagogical, not an engineering bill of materials (BOM): no verified engineering specifications were provided. In the matrix and recipe, **rows are supplying departments** and **columns are receiving departments**. Thus `A[i][j] = 0.42` means supplier department `i` contributes 0.42 supplier-activity MEU for each one MEU of receiver department `j` output.

The app normalises all department activity into MEU so its teaching model can add the activities consistently. Finished-motor orders are mapped to one MEU at Shipping per motor. This one-to-one conversion is an explicit educational assumption; MEU is not a physical component count or accounting unit.

The **Guided math walkthrough** presents the calculation in this order:

1. **Demand vector `d`:** group the selected month's order quantities by receiving department, using exactly the matrix's department order. The sample orders are fictional and their product units are motors. Mapping Shipping demand into MEU uses the stated one-motor-to-one-MEU assumption.
2. **Dependency matrix `A`:** read each coefficient at supplier row `i`, receiver column `j`. Zero means the teaching model defines no direct input relationship. Coefficients are illustrative assumptions, not sourced engineering data.
3. **Identity matrix `I`:** build a square matrix with ones on its diagonal and zeros elsewhere, with the same dimensions and ordering as `A`.
4. **System matrix `I − A`:** subtract corresponding cells in `A` from `I`.
5. **Solve `(I − A)x = d`:** use partial-pivot Gaussian elimination to solve the linear system directly. The engine does not form an inverse to obtain `x`. A residual measures equation error; the spectral-radius check reports whether `ρ(A) < 1`, a sufficient productivity condition rather than a test of solvability.
6. **Production vector `x`:** interpret each entry as gross department output required to meet external demand and all represented intermediate inputs. `Ax` is the intermediate-input requirement; `x = Ax + d`.

The separate worked example uses three illustrative activities:

```text
A = [[0, 2, 0.1], [0, 0, 1], [0, 0, 0]]
d = [0, 0, 100]
I − A = [[1, -2, -0.1], [0, 1, -1], [0, 0, 1]]
Ax = [210, 100, 0]
x  = [210, 100, 100]
```

With these assumptions, 100 packaging units need 100 assembly units. Those assembly units need 200 raw-material units, and packaging itself adds 10; total raw-material output is 210. The walkthrough obtains these results from the active calculation endpoint and displays `A`, `I`, `I − A`, `d`, `Ax`, and `x` separately.

The stock/capacity screen is an operational comparison after the unconstrained solution: usable stock is `max(0, on-hand − reserved)`, and net production is `max(0, gross requirement − usable stock)`. Capacity compares against that net estimate; it does not alter the original `x`. Expand **Where did this value come from?** beside sourceable values for their classification, origin, units, and applicable product/department. Presentation mode hides the main navigation while retaining a clear exit control.

## Mathematical model

For this motor-production plan, `A[i][j]` is the motor-equivalent input activity from supplying department `i` needed for one unit of output activity `j`.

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

The shortage variable is bounded by external demand, preventing internal-input deficits from being misreported as customer shortfall. The seeded objective uses the motor plan's configured unit cost and a 1000-per-unit unmet-demand penalty. It is returned separately from the unconstrained matrix solution.

## Browser data and reset

All edits, calculation history, and scenarios are stored together under the versioned `aurelia-industrial-demo` key. The compact seed uses schema version 4. Version 2 and 3 browser datasets are migrated in place: existing numeric values are preserved and missing provenance is marked as assumption/unverified metadata rather than silently replaced. Older unsupported datasets are rebuilt from the current seed. Use **Reset sample data** to restore it. There is no account sync or shared server database; browser data is local to that browser profile.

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

Tests cover matrix construction and orientation, the independently checked `[210, 100, 100]` example, zero demand, cycles, singular and invalid models, numerical conditioning, capacity/inventory severity, LP trade-offs and shortage semantics, the compact seed dimensions and reproducibility, serverless functions, matrix editing, and localStorage migration/reset.

The Mathematical Explorer also sends seeded invalid-model examples to the active solver, so singularity, dimension, and coefficient validation can be observed in the running app. Resource labels are descriptive metadata; the optimiser currently constrains department capacity and external unmet demand, not shared cross-department labour or equipment pools.

## Deploy to Vercel

1. Import this repository into Vercel with the project root set to the repository root.
2. Use the checked-in Vercel settings: install command `npm --prefix frontend install --no-audit --no-fund`, build command `npm run build`, output directory `frontend/dist`, Node.js 22 functions.
3. Deploy. No environment variables or external services are required.

The SPA fallback supports directly refreshed React routes; `/api/*` resolves to the serverless functions. Browser data remains in each user's localStorage and is not backed up or shared between users. Clearing browser data resets it to the checked-in seed dataset on next launch.
