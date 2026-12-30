import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import {
  Activity, AlertTriangle, ArrowRight, Boxes, ChartNoAxesCombined, Check, Copy, Database,
  ChevronRight, ClipboardList, Download, Factory, GitBranch, Layers3, Pencil,
  LayoutDashboard, LoaderCircle, Menu, Plus, RefreshCw, Save, Sigma, Trash2,
} from 'lucide-react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from 'recharts';
import { Background, Controls, ReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import api from './api';
import { getActiveModelId } from './services/dataService';
import MathInsight from './MathInsight';

const navGroups = [
  { title: 'START', links: [
    { to: '/', label: 'Home', icon: LayoutDashboard },
    { to: '/overview', label: 'Overview', icon: ChartNoAxesCombined },
  ] },
  { title: 'PLAN & REVIEW', links: [
    { to: '/demand', label: 'Customer orders', icon: ClipboardList },
    { to: '/recipe', label: 'Production recipe', icon: Layers3 },
    { to: '/analysis', label: 'Production plan', icon: ChartNoAxesCombined },
    { to: '/inventory', label: 'Inventory & capacity', icon: Boxes },
    { to: '/scenarios', label: 'Scenarios', icon: Activity },
  ] },
];

const modelLinks = [
  { to: '/departments', label: 'Departments', icon: Factory },
  { to: '/matrix', label: 'Dependency matrix', icon: Layers3 },
];
const advancedLinks = [
  { to: '/network', label: 'Dependency network', icon: GitBranch },
  { to: '/explorer', label: 'Guided math walkthrough', icon: Sigma },
];

function useRemote(path, initial = []) {
  const [data, setData] = useState(initial);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.get(path);
      setData(response.data);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [path]);
  useEffect(() => { refresh(); }, [refresh]);
  return { data, setData, loading, error, refresh };
}

const WorkspaceContext = createContext(null);

function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error('Workspace context is unavailable.');
  return context;
}

function Shell({ children, title, subtitle, action }) {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const apiHealth = useRemote('/health', null);
  const models = useRemote('/models');
  const { modelId, switchModel, resetDemo, presentationMode, setPresentationMode } = useWorkspace();
  const [workspaceError, setWorkspaceError] = useState('');
  const allNavLinks = [...navGroups.flatMap((group) => group.links), ...modelLinks, ...advancedLinks];
  const active = allNavLinks.find((link) => link.to === location.pathname);
  const onWorkflowChange = async (event) => {
    setWorkspaceError('');
    try { await switchModel(event.target.value); }
    catch (error) { setWorkspaceError(error.message); }
  };
  const onReset = async () => {
    if (!window.confirm('Reset all Aurelia demo data, including your edits, calculation history and scenarios? This cannot be undone.')) return;
    setWorkspaceError('');
    try { await resetDemo(); }
    catch (error) { setWorkspaceError(error.message); }
  };
  return <div className={`app-shell ${presentationMode ? 'presentation-mode' : ''}`}>
    <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
      <div className="brand"><div className="brand-symbol"><Activity size={19} /></div><span>factor<small>PRODUCTION INTELLIGENCE</small></span></div>
      <div className="workspace-switch"><div className="workspace-icon">A</div><span>Aurelia Motor Works<small>Sample production plan</small></span><ChevronRight size={15} /></div>
      <nav>{navGroups.map((group) => <div className="nav-group" key={group.title}><span className="nav-caption">{group.title}</span>
        {group.links.map(({ to, label, icon: Icon }) => <NavLink onClick={() => setMobileOpen(false)} to={to} end={to === '/'} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} key={to}><Icon size={17} /><span>{label}</span>{to === '/analysis' && <span className="nav-live" />}</NavLink>)}
      </div>)}
      <details className="nav-disclosure" open={location.pathname === '/departments' || location.pathname === '/matrix'}>
        <summary>Set up production model</summary>
        {modelLinks.map(({ to, label, icon: Icon }) => <NavLink onClick={() => setMobileOpen(false)} to={to} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} key={to}><Icon size={17} /><span>{label}</span></NavLink>)}
      </details>
      <details className="nav-disclosure advanced-disclosure" open={location.pathname === '/network' || location.pathname === '/explorer'}>
        <summary>Advanced tools</summary>
        {advancedLinks.map(({ to, label, icon: Icon }) => <NavLink onClick={() => setMobileOpen(false)} to={to} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} key={to}><Icon size={17} /><span>{label}</span></NavLink>)}
      </details>
      </nav>
      <div className="sidebar-footer"><div className={`status-led ${apiHealth.error ? 'status-down' : ''}`} /><span>{apiHealth.error ? 'Calculation service unavailable' : apiHealth.loading ? 'Connecting to calculator' : 'Calculation service ready'}</span></div>
    </aside>
    {mobileOpen && <button aria-label="Close navigation" className="mobile-scrim" onClick={() => setMobileOpen(false)} />}
    <main className="main-shell">
      <header className="topbar"><button className="mobile-menu" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><Menu size={19} /></button><div className="breadcrumb"><span>Workspace</span><ChevronRight size={14} /><b>{active?.label || 'Overview'}</b></div><div className="topbar-right">
        {models.data.length > 1 && <label className="workflow-switch"><span>WORKFLOW</span><select aria-label="Production workflow" value={modelId} onChange={onWorkflowChange}>{models.data.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
        <button className="presentation-toggle" type="button" aria-pressed={presentationMode} onClick={() => setPresentationMode(!presentationMode)}>{presentationMode ? 'Exit presentation' : 'Presentation mode'}</button>
        <button className="reset-demo" type="button" onClick={onReset}><RefreshCw size={13} />Reset sample data</button>
      </div></header>
      {workspaceError && <div className="workspace-error"><Database size={13} />{workspaceError}</div>}
      <div className="page-container">
        <div className="page-heading"><div><span className="eyebrow">PRODUCTION PLANNING / {active?.label?.toUpperCase() || 'OVERVIEW'}</span><h1>{title}</h1><p>{subtitle}</p></div>{action && <div className="heading-action">{action}</div>}</div>
        {children}
      </div>
    </main>
  </div>;
}

function Notice({ error, onRetry }) {
  return error ? <div className="notice error-notice"><AlertTriangle size={16} /><span>{error}</span>{onRetry && <button className="text-action" onClick={onRetry}>Retry</button>}</div> : null;
}

const sourceTypeLabels = {
  customer_record: 'User-entered customer record',
  inventory_record: 'Inventory record',
  capacity_record: 'Capacity record',
  bill_of_materials: 'Bill of materials',
  historical_record: 'Historical record',
  illustrative_assumption: 'Illustrative assumption',
  calculated_result: 'Calculated result',
};

function SourceDetails({ sourceType, sourceDescription, unit, derivedFrom, applicableProduct, applicableDepartment }) {
  return <details className="source-details">
    <summary>Where did this value come from?</summary>
    <dl>
      {sourceType && <><dt>Source type</dt><dd>{sourceTypeLabels[sourceType] || sourceType}</dd></>}
      {sourceDescription && <><dt>Origin</dt><dd>{sourceDescription}</dd></>}
      {unit && <><dt>Unit</dt><dd>{unit}</dd></>}
      {applicableProduct && <><dt>Product</dt><dd>{applicableProduct}</dd></>}
      {applicableDepartment && <><dt>Department</dt><dd>{applicableDepartment}</dd></>}
      {derivedFrom?.length > 0 && <><dt>Calculated from</dt><dd>{derivedFrom.join(', ')}</dd></>}
    </dl>
  </details>;
}

function EmptyState({ title, body, to, label }) {
  return <div className="empty-state"><div className="empty-icon"><Factory size={21} /></div><h3>{title}</h3><p>{body}</p>{to && <NavLink className="button button-primary" to={to}>{label}<ArrowRight size={15} /></NavLink>}</div>;
}

function Insight(props) { return <MathInsight {...props} />; }

function LandingPage() {
  return <Shell title="Welcome to Aurelia Motor Works" subtitle="Production planning, made clear.">
    <section className="landing-hero">
      <div className="landing-copy">
        <span className="landing-kicker">AURELIA MOTOR WORKS · PLANNING WORKSPACE</span>
        <h2>Know what to make, what you need, and where capacity is tight.</h2>
        <p>Start with a small motor-production example. Follow customer demand through six departments, then review the production and stock impact.</p>
        <div className="landing-actions">
          <NavLink className="button button-primary" to="/overview">Open production overview <ArrowRight size={16} /></NavLink>
          <NavLink className="button button-secondary" to="/analysis">Build a production plan</NavLink>
        </div>
        <div className="landing-summary"><span>6 departments</span><i /><span>3 products</span><i /><span>9 sample orders</span></div>
      </div>
      <div className="landing-illustration" aria-label="Production flow: customer order to motor assembly to delivery">
        <span className="illustration-label">ONE PLAN FROM ORDER TO DELIVERY</span>
        <div className="illustration-node"><span className="illustration-number">01</span><div><b>Customer orders</b><small>What customers need</small></div><ClipboardList size={20} /></div>
        <div className="illustration-connector" />
        <div className="illustration-node"><span className="illustration-number">02</span><div><b>Production plan</b><small>Inputs and output by department</small></div><Layers3 size={20} /></div>
        <div className="illustration-connector" />
        <div className="illustration-node"><span className="illustration-number">03</span><div><b>Capacity check</b><small>Stock, workload and constraints</small></div><ChartNoAxesCombined size={20} /></div>
      </div>
    </section>
    <div className="educational-notice"><b>Fictional teaching dataset.</b><span>Company, customer, order, inventory, capacity, recipe, cost, and scenario values are illustrative assumptions, not measured company data.</span></div>
    <div className="landing-features">
      <article><span className="feature-icon blue-feature"><Layers3 size={18} /></span><h3>Start with the recipe</h3><p>See the assumed inputs at each production step before opening the matrix.</p><NavLink className="subtle-link" to="/recipe">View production recipe <ArrowRight size={14} /></NavLink></article>
      <article><span className="feature-icon amber-feature"><Sigma size={18} /></span><h3>Learn the calculation</h3><p>Follow customer demand through all six calculation steps in plain language.</p><NavLink className="subtle-link" to="/explorer">Start the walkthrough <ArrowRight size={14} /></NavLink></article>
      <article><span className="feature-icon green-feature"><Boxes size={18} /></span><h3>Check the plan</h3><p>Compare calculated production with stock and capacity; see how each value is sourced.</p><NavLink className="subtle-link" to="/analysis">View production plan <ArrowRight size={14} /></NavLink></article>
    </div>
  </Shell>;
}

function Dashboard() {
  const overview = useRemote('/overview', null);
  const history = useRemote('/calculations');
  const modelConfig = useRemote('/dependencies', null);
  const capacity = useRemote('/capacity', null);
  const demand = useRemote('/demand');
  const scenarios = useRemote('/scenarios');
  const data = overview.data;
  const analysis = capacity.data?.items || [];
  const grossTotal = data?.latestCalculation?.productionVector?.reduce((sum, value) => sum + value, 0) || 0;
  const capacityData = analysis.map((row) => ({ name: row.name, Required: row.netProduction, Capacity: row.capacity }));
  const bottlenecks = bottleneckCount(analysis);
  const demandTrend = Object.values(demand.data.reduce((acc, item) => {
    acc[item.period] = acc[item.period] || { period: item.period, Demand: 0 };
    acc[item.period].Demand += item.quantity;
    return acc;
  }, {})).sort((a, b) => a.period.localeCompare(b.period));
  const currentDemand = data?.demandTotal || 0;
  const currentMonthDemand = demand.data.filter((item) => item.period === new Date().toISOString().slice(0, 7))
    .reduce((sum, item) => sum + item.quantity, 0);
  return <Shell title="Production overview" subtitle="A concise view of this month’s orders, production needs, and available capacity." action={<NavLink className="button button-primary" to="/analysis"><Sigma size={16} />Build production plan</NavLink>}>
    <Notice error={overview.error || history.error || capacity.error || demand.error || scenarios.error} onRetry={() => { overview.refresh(); history.refresh(); capacity.refresh(); demand.refresh(); scenarios.refresh(); }} />
    <div className="overview-banner"><div><span>ACTIVE PRODUCTION PLAN</span><strong>{data?.departmentCount ?? '—'} departments · {data?.selectedProductCount ?? '—'} motor products</strong></div><NavLink to="/network">View production flow <ArrowRight size={15} /></NavLink></div>
    <div className="stat-grid overview-stats">
      <StatCard label="Sample customer orders" value={number(currentDemand)} note={`${demand.data.length} fictional demo orders`} icon={ClipboardList} />
      <StatCard label="This month’s demand" value={number(currentMonthDemand)} note="Finished motors requested" icon={Boxes} />
      <StatCard label="Capacity bottlenecks" value={capacity.data ? bottlenecks : '—'} note="Based on the latest calculation" icon={AlertTriangle} alert={bottlenecks > 0} />
    </div>
    <div className="dashboard-grid overview-grid">
      <Panel title="Production needed vs capacity" detail="Blue = production needed · amber = available capacity">
        {capacityData.length ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={capacityData} layout="vertical" margin={{ top: 4, right: 12, left: 0, bottom: 0 }}><CartesianGrid stroke="#e2e8f0" horizontal={false} /><XAxis type="number" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis type="category" dataKey="name" width={112} interval={0} tick={{ fill: '#475569', fontSize: 9 }} axisLine={false} tickLine={false} /><Tooltip contentStyle={tooltipStyle} /><Bar dataKey="Required" name="Production needed" fill="#2563eb" radius={[0, 4, 4, 0]} /><Bar dataKey="Capacity" name="Available capacity" fill="#e39a32" radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></div> : <ChartEmpty message="Run a calculation to compare production needs with capacity." />}
        <div className="chart-legend"><span><i className="legend-blue" />Production needed</span><span><i className="legend-amber" />Available capacity</span></div>
      </Panel>
      <Panel title="Recent calculations" detail="Your latest saved production runs">
        {history.data.length ? <div className="history-list">{history.data.slice(0, 3).map((item, index) => <div className="history-row" key={item._id}><div className="history-index">{String(index + 1).padStart(2, '0')}</div><div><strong>{item.period} production plan</strong><small>{new Date(item.createdAt).toLocaleDateString()}</small></div><div className="history-total">{number(item.productionVector.reduce((sum, value) => sum + value, 0))}<small>department MEU total</small></div></div>)}</div> : <ChartEmpty message="Saved calculations will appear here." />}
        <NavLink className="subtle-link" to="/analysis">View production analysis <ArrowRight size={14} /></NavLink>
      </Panel>
      <Panel title="Customer demand by month" detail="Order quantities for the selected planning period">
        {demandTrend.length ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={demandTrend} margin={{ top: 9, right: 12, left: -12, bottom: 0 }}><defs><linearGradient id="demandFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2563eb" stopOpacity={0.22} /><stop offset="95%" stopColor="#2563eb" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="#e2e8f0" vertical={false} /><XAxis dataKey="period" tick={{ fill: '#475569', fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} /><Tooltip contentStyle={tooltipStyle} /><Area type="monotone" dataKey="Demand" name="Customer demand" stroke="#2563eb" fill="url(#demandFill)" strokeWidth={2} /></AreaChart></ResponsiveContainer></div> : <ChartEmpty message="Customer demand will appear here." />}
      </Panel>
      <Panel title="Explore the plan" detail="Go directly to the task you want to work on">
        <div className="quick-links">
          <NavLink to="/demand"><span><b>Manage customer demand</b><small>Add or update motor orders</small></span><ArrowRight size={15} /></NavLink>
          <NavLink to="/matrix"><span><b>Review production inputs</b><small>See what each department needs</small></span><ArrowRight size={15} /></NavLink>
          <NavLink to="/inventory"><span><b>Check stock and capacity</b><small>Find shortages and bottlenecks</small></span><ArrowRight size={15} /></NavLink>
          <NavLink to="/scenarios"><span><b>Compare a scenario</b><small>Test a change without altering the plan</small></span><ArrowRight size={15} /></NavLink>
        </div>
        {data?.latestCalculation && <div className="overview-total"><span>Latest gross production requirement</span><b>{number(grossTotal)}</b></div>}
      </Panel>
    </div>
  </Shell>;
}

function StatCard({ label, value, note, icon: Icon, alert }) {
  return <div className={`stat-card ${alert ? 'stat-alert' : ''}`}><div className="stat-top"><span>{label}</span><Icon size={16} /></div><strong>{value}</strong><small>{note}</small></div>;
}
function Panel({ title, detail, children, className = '' }) { return <section className={`panel ${className}`}><div className="panel-heading"><div><h2>{title}</h2><p>{detail}</p></div><span className="panel-dot" /></div>{children}</section>; }
function HealthRow({ label, value, ok }) { return <div className="health-row"><i className={ok ? 'health-ok' : ''} /><span>{label}</span><small>{value}</small></div>; }
function ChartEmpty({ message }) { return <div className="chart-empty"><ChartNoAxesCombined size={23} /><span>{message}</span></div>; }
function bottleneckCount(rows) { return rows.filter((row) => row.status === 'exceeding').length; }
const tooltipStyle = { background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: 8, color: '#0f172a', fontSize: 12 };
function number(value) { return Number.isFinite(value) ? new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value) : '0'; }

function DepartmentPage() {
  const remote = useRemote('/departments');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyDepartment);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  function emptyDepartment() { return { name: '', code: '', description: '', unit: 'units', capacity: '', inventory: 0, reserved: 0, resources: '', active: true }; }
  function edit(department) {
    setEditing(department?._id || null);
    setForm(department ? { ...department, resources: department.resources.join(', ') } : emptyDepartment());
    setMessage('');
  }
  async function submit(event) {
    event.preventDefault(); setSaving(true); setMessage('');
    const payload = { ...form, capacity: Number(form.capacity), inventory: Number(form.inventory), reserved: Number(form.reserved), resources: form.resources.split(',').map((item) => item.trim()).filter(Boolean) };
    try {
      if (editing) await api.put(`/departments/${editing}`, payload); else await api.post('/departments', payload);
      await remote.refresh(); setForm(emptyDepartment()); setEditing(null); setMessage('Department saved.');
    } catch (error) { setMessage(error.message); }
    finally { setSaving(false); }
  }
  async function remove(department) {
    if (!window.confirm(`Delete ${department.name}? Historical or model-referenced departments cannot be deleted.`)) return;
    try { await api.delete(`/departments/${department._id}`); await remote.refresh(); setMessage('Department deleted.'); }
    catch (error) { setMessage(error.message); }
  }
  const put = (key) => (event) => setForm((value) => ({ ...value, [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value }));
  return <Shell title="Production departments" subtitle="Set up the work areas that make and ship your products. Add each department’s capacity and available stock." action={<button className="button button-primary" onClick={() => edit(null)}><Plus size={16} />Add department</button>}>
    <Notice error={remote.error} onRetry={remote.refresh} />
    <Insight title="Variables and production activities" equation="x = [x₁, x₂, …, xₙ]ᵀ" explanation="Each department is one production activity in the model. The order you configure here becomes the consistent index order for matrix rows, demand values, and calculated production." variables={[[`xᵢ`, 'gross output of department i'], ['n', 'number of active departments']]} />
    <div className="two-column-layout">
      <Panel title="Production departments" detail={`${remote.data.filter((item) => item.inWorkflow).length} of ${remote.data.length} activities in this plan`}>
        {remote.data.length ? <div className="department-list">{remote.data.map((department) => <div className={`department-row ${!department.active ? 'inactive-row' : ''}`} key={department._id}>
          <div className="dept-monogram">{department.code.slice(0, 2)}</div>
          <div className="dept-details">
            <strong>{department.name}</strong><small>{department.code} · {department.unit} · {department.inWorkflow ? 'In this plan' : 'Available to add'}</small>
            <SourceDetails sourceType={department.capacitySourceType} sourceDescription={department.capacitySourceDescription} unit={department.capacityUnit} applicableDepartment={department.name} />
            <SourceDetails sourceType={department.inventorySourceType} sourceDescription={department.inventorySourceDescription} unit={department.inventoryUnit} applicableDepartment={department.name} />
          </div>
          <div className="dept-cap"><b>{number(department.capacity)}</b><small>capacity ({department.capacityUnit})</small></div>
          <button className="icon-button" title="Edit department" onClick={() => edit(department)}><Pencil size={15} /></button>
          <button className="icon-button danger-icon" title="Delete department" onClick={() => remove(department)}><Trash2 size={15} /></button>
        </div>)}</div> : <ChartEmpty message="No departments yet. Add the activities in your production network." />}
      </Panel>
      <Panel title={editing ? 'Edit department' : 'New department'} detail="Production activity details">
        <form className="form-stack" onSubmit={submit}>
          <div className="form-two"><Field label="Department name"><input required value={form.name} onChange={put('name')} placeholder="e.g. Assembly" /></Field><Field label="Department code"><input required value={form.code} onChange={put('code')} placeholder="e.g. ASM" /></Field></div>
          <Field label="Description"><input value={form.description} onChange={put('description')} placeholder="Primary production activity" /></Field>
          <div className="form-two"><Field label="Production unit"><input value={form.unit} onChange={put('unit')} required /></Field><Field label={`Maximum capacity (${form.unit || 'unit'})`}><input value={form.capacity} onChange={put('capacity')} type="number" min="0" step="any" required /></Field></div>
          <div className="form-two"><Field label={`On-hand inventory (${form.unit || 'unit'})`}><input value={form.inventory} onChange={put('inventory')} type="number" min="0" step="any" /></Field><Field label={`Reserved inventory (${form.unit || 'unit'})`}><input value={form.reserved} onChange={put('reserved')} type="number" min="0" step="any" /></Field></div>
          <Field label="Resources"><input value={form.resources} onChange={put('resources')} placeholder="e.g. Line A, Skilled labour" /><small>Separate resources with commas.</small></Field>
          <label className="toggle-row"><input type="checkbox" checked={form.active} onChange={put('active')} /><span>Include in active production model</span></label>
          {message && <div className={`inline-message ${message.endsWith('.') ? 'success-text' : ''}`}>{message}</div>}
          <div className="form-actions"><button className="button button-quiet" type="button" onClick={() => { setForm(emptyDepartment()); setEditing(null); }}>Reset</button><button className="button button-primary" disabled={saving}>{saving ? <LoaderCircle className="spin" size={15} /> : <Save size={15} />}{editing ? 'Save changes' : 'Create department'}</button></div>
        </form>
      </Panel>
    </div>
  </Shell>;
}
function Field({ label, children }) { return <label className="field"><span>{label}</span>{children}</label>; }

function RecipePage() {
  const departments = useRemote('/departments');
  const config = useRemote('/dependencies', { departmentOrder: [], values: [], edges: [] });
  const products = useRemote('/products');
  const byId = new Map(departments.data.map((item) => [item._id, item]));
  const order = config.data.departmentOrder || [];
  const edges = config.data.edges || [];
  const activityUnit = config.data.activityUnit?.match(/\(([^)]+)\)$/)?.[1] || config.data.activityUnit || 'activity units';
  return <Shell title="Production recipe" subtitle="Start with the production steps and their assumed inputs. This teaching recipe explains how the dependency matrix is formed.">
    <Notice error={departments.error || config.error || products.error} onRetry={() => { departments.refresh(); config.refresh(); products.refresh(); }} />
    <div className="educational-notice"><b>Educational model, not an engineering BOM.</b><span>Aurelia is fictional. These coefficients are teaching assumptions, not measured specifications. Every product currently shares this one illustrative recipe; product-specific engineering BOMs were not supplied.</span></div>
    <Insight title="Production flow through the departments" equation="Procurement → material preparation → components → motor assembly → quality & testing → Shipping" explanation="This is the forward manufacturing sequence. Each step card shows which earlier activities it consumes. The coefficient is a normalised motor-equivalent activity ratio, not a physical parts list; in the matrix it is stored at row = supplier and column = receiver." variables={[[`MEU`, 'normalised motor-equivalent activity unit'], ['Coefficient', 'supplier MEU needed per receiver MEU']]} substitution={`${products.data.length} illustrative products share ${edges.length} assumed input relationships.`} />
    <div className="recipe-steps">
      {order.map((id, index) => {
        const department = byId.get(id);
        const inputs = edges.filter((edge) => edge.to === id);
        return <section className="recipe-step" key={id}>
          <span className="recipe-step-number">{String(index + 1).padStart(2, '0')}</span>
          <div className="recipe-step-main">
            <div className="recipe-step-heading"><h2>{department?.name || id}</h2><span>{activityUnit}</span></div>
            <p>{department?.description || 'Production activity in the illustrative workflow.'}</p>
            {inputs.length ? <div className="recipe-inputs">{inputs.map((edge) => {
              const supplier = byId.get(edge.from);
              return <article className="recipe-input" key={`${edge.from}-${edge.to}`}>
                <p><b>{supplier?.name || edge.from}</b> supplies <strong>{number(edge.coefficient)} {activityUnit}</strong> for every 1 {activityUnit} of <b>{department?.name || edge.to}</b> output.</p>
                <small>{edge.reason}</small>
                <SourceDetails sourceType={edge.sourceType} sourceDescription={edge.sourceDescription} unit={edge.unit} applicableProduct={edge.applicableProduct} applicableDepartment={department?.name || edge.to} />
              </article>;
            })}</div> : <p className="recipe-no-input">Starting activity; no upstream dependency is defined in this model.</p>}
          </div>
        </section>;
      })}
    </div>
    <Panel title="How this becomes the matrix" detail="Use the same supplier row and receiving-department column for each relationship">
      <p className="recipe-matrix-explanation">For example, the <b>Component production → Motor assembly</b> relationship is <b>0.42 MEU per MEU</b>. It appears in the matrix row “Component production” and column “Motor assembly”. All six non-zero entries are labelled illustrative assumptions.</p>
      <div className="recipe-actions"><NavLink className="button button-primary" to="/matrix">Open production inputs <ArrowRight size={15} /></NavLink><NavLink className="button button-quiet" to="/explorer">Continue to math walkthrough <ArrowRight size={15} /></NavLink></div>
    </Panel>
  </Shell>;
}

export function MatrixPage() {
  const departments = useRemote('/departments');
  const config = useRemote('/dependencies', { departmentOrder: [], values: [] });
  const [order, setOrder] = useState([]);
  const [values, setValues] = useState([]);
  const [saved, setSaved] = useState(true);
  const [message, setMessage] = useState('');
  const active = useMemo(() => departments.data.filter((item) => item.active), [departments.data]);
  useEffect(() => {
    if (departments.loading || config.loading) return;
    const target = config.data.departmentOrder || [];
    const previousOrder = config.data.departmentOrder || [];
    const previousValues = config.data.values || [];
    setOrder(target);
    setValues(target.map((id) => target.map((columnId) => {
      const i = previousOrder.indexOf(id); const j = previousOrder.indexOf(columnId);
      return i >= 0 && j >= 0 ? previousValues[i]?.[j] ?? 0 : 0;
    })));
    setSaved(true);
  }, [active, config.data, config.loading, departments.loading]);
  function update(i, j, value) {
    const parsed = value === '' ? '' : Number(value);
    setValues((current) => current.map((row, ri) => row.map((entry, ci) => ri === i && ci === j ? parsed : entry)));
    setSaved(false);
  }
  async function save() {
    try {
      if (values.some((row) => row.some((value) => value === '' || !Number.isFinite(value) || value < 0))) throw new Error('Coefficients must be finite non-negative numbers.');
      await api.put('/dependencies', { departmentOrder: order, values });
      await config.refresh(); setSaved(true); setMessage('Matrix saved successfully.');
    } catch (error) { setMessage(error.message); }
  }
  function reset() { setOrder(active.map((item) => item._id)); config.refresh(); setSaved(true); setMessage('Unsaved changes discarded.'); }
  const byId = new Map(active.map((department) => [department._id, department]));
  return <Shell title="Production inputs" subtitle="Enter how many units each department needs from another department to make one unit of its own output." action={<><button className="button button-quiet" onClick={reset}><RefreshCw size={15} />Discard changes</button><button className="button button-primary" disabled={saved || !order.length} onClick={save}><Save size={15} />Save inputs</button></>}>
    <Notice error={departments.error || config.error} onRetry={() => { departments.refresh(); config.refresh(); }} />
    <Insight title="How to read production inputs" equation="Each cell = units needed from the row department for one unit made by the column department" explanation="For example, enter 0.3 where a department needs 0.3 units of material preparation for each unit it produces. Rows are suppliers; columns are the department doing the work." variables={[[`Rows`, 'departments supplying an input'], ['Columns', 'departments using that input']]} substitution={order.length ? `${order.length} departments · edit the matching cell, then save inputs.` : undefined} />
    <Panel title="Department input requirements" detail={saved ? 'All changes saved' : 'You have unsaved changes'} >
      {message && <div className="inline-message success-text">{message}</div>}
      {order.length ? <div className="matrix-scroll"><table className="matrix-table"><thead><tr><th className="matrix-corner">INPUT ↓ / OUTPUT →</th>{order.map((id) => <th key={id}>{byId.get(id)?.name || 'Unknown'}<small>{byId.get(id)?.code}</small></th>)}</tr></thead><tbody>{order.map((rowId, i) => <tr key={rowId}><th>{byId.get(rowId)?.name || 'Unknown'}<small>{byId.get(rowId)?.code}</small></th>{order.map((columnId, j) => <td className={i === j ? 'diagonal-cell' : ''} key={columnId}><input aria-label={`${byId.get(rowId)?.name} input per ${byId.get(columnId)?.name} output`} type="number" min="0" step="any" value={values[i]?.[j] ?? 0} onChange={(event) => update(i, j, event.target.value)} /></td>)}</tr>)}</tbody></table></div> : <EmptyState title="Add departments to build a matrix" body="The matrix dimensions are generated from your active department list." to="/departments" label="Add departments" />}
      <div className="matrix-foot"><span>Convention: <b>A[i][j]</b> = units of row department required per unit of column department.</span><span>{order.length} × {order.length} matrix</span></div>
    </Panel>
    {config.data.edges?.length > 0 && <Panel title="Relationship notes and sources" detail="Each non-zero cell has its own explanation and source classification">
      <div className="matrix-source-list">{config.data.edges.map((edge) => <article key={`${edge.from}-${edge.to}`}>
        <h3>{byId.get(edge.from)?.name || edge.from} supplies {byId.get(edge.to)?.name || edge.to}</h3>
        <p>{number(edge.coefficient)} {edge.unit || `${config.data.activityUnit} supplier activity / ${config.data.activityUnit} receiving output`} per receiving output unit. {edge.reason}</p>
        <SourceDetails sourceType={edge.sourceType} sourceDescription={edge.sourceDescription} unit={edge.unit} applicableProduct={edge.applicableProduct} applicableDepartment={byId.get(edge.to)?.name || edge.to} />
      </article>)}</div>
    </Panel>}
  </Shell>;
}

function DemandPage() {
  const departments = useRemote('/departments');
  const demands = useRemote('/demand');
  const [form, setForm] = useState({ product: '', customer: '', department: '', quantity: '', unit: 'motors', period: new Date().toISOString().slice(0, 7), description: '' });
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState(null);
  const active = departments.data.filter((department) => department.active);
  const activePeriod = form.period;
  const periodDemands = demands.data.filter((item) => item.period === activePeriod);
  const total = periodDemands.reduce((sum, item) => sum + item.quantity, 0);
  const vector = active.map((department) => ({ ...department, quantity: periodDemands.filter((item) => (item.department?._id || item.department) === department._id).reduce((sum, item) => sum + item.quantity, 0) }));
  async function submit(event) {
    event.preventDefault(); setMessage('');
    try {
      const payload = { ...form, quantity: Number(form.quantity) };
      if (editing) await api.put(`/demand/${editing}`, payload); else await api.post('/demand', payload);
      await demands.refresh(); setForm((value) => ({ ...value, product: '', customer: '', quantity: '', description: '' })); setEditing(null); setMessage('Demand saved.');
    } catch (error) { setMessage(error.message); }
  }
  function loadEdit(item) {
    setEditing(item._id);
    setForm({ product: item.product, customer: item.customer || '', department: item.department?._id || item.department, quantity: item.quantity, unit: item.unit, period: item.period, description: item.description || '' });
  }
  async function remove(item) {
    if (!window.confirm(`Remove demand for ${item.product}?`)) return;
    try { await api.delete(`/demand/${item._id}`); await demands.refresh(); setMessage('Demand removed.'); }
    catch (error) { setMessage(error.message); }
  }
  const put = (key) => (event) => setForm((value) => ({ ...value, [key]: event.target.value }));
  return <Shell title="Customer orders" subtitle="Add customer orders for a month. Select the department that ships each product; orders for that month are included when you calculate a production plan.">
    <Notice error={departments.error || demands.error} onRetry={() => { departments.refresh(); demands.refresh(); }} />
    <Insight title="How orders are used" equation="Production plan = customer orders + inputs needed to make them" explanation="Only orders for the selected month appear here. When you calculate, the app also works out the materials and department output needed to fulfil those orders." variables={[[`Orders`, 'customer demand for this month'], ['Extra production', 'inputs needed by other departments']]} substitution={vector.length ? `Selected month: ${activePeriod} · ${periodDemands.length} orders` : undefined} />
    <div className="two-column-layout">
      <Panel title="Demand register" detail={`${number(total)} ${form.unit} external demand · ${activePeriod}`}>
        <div className="period-control"><label>Planning period<input type="month" value={form.period} onChange={put('period')} /></label><span>{demands.data.filter((item) => item.period === activePeriod).length} line items</span></div>
        {periodDemands.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Product / output</th><th>Customer</th><th>Department</th><th>Quantity</th><th>Period</th><th /></tr></thead><tbody>{periodDemands.map((item) => <tr key={item._id}><td><b>{item.product}</b><small>{item.description}</small><SourceDetails sourceType={item.sourceType} sourceDescription={item.sourceDescription} unit={item.unit} applicableProduct={item.product} applicableDepartment={item.department?.name || item.department} /></td><td>{item.customer}</td><td>{item.department?.name || 'Unavailable'}</td><td>{number(item.quantity)} {item.unit}</td><td>{item.period}</td><td><div className="row-actions"><button className="icon-button" onClick={() => loadEdit(item)} title="Edit demand"><Pencil size={14} /></button><button className="icon-button danger-icon" onClick={() => remove(item)} title="Remove demand"><Trash2 size={14} /></button></div></td></tr>)}</tbody></table></div> : <ChartEmpty message={`No orders for ${activePeriod}. Change the month or add a new order.`} />}
      </Panel>
      <div className="stacked-panels">
        <Panel title="Demand vector" detail={`Department order · ${activePeriod}`}>
          {vector.length ? <div className="vector-list">{vector.map((item, i) => <div key={item._id}><span className="vector-index">d{i + 1}</span><span>{item.name}</span><b>{number(item.quantity)}<small> {item.unit}</small></b></div>)}</div> : <ChartEmpty message="Configure departments to construct the vector." />}
        </Panel>
        <Panel title={editing ? 'Edit demand line' : 'Add demand line'} detail="External customer requirements">
          <form className="form-stack compact-form" onSubmit={submit}>
            <Field label="Product or output identifier"><input required value={form.product} onChange={put('product')} placeholder="e.g. Finished assembly" /></Field>
            <Field label="Customer"><input required value={form.customer} onChange={put('customer')} placeholder="Customer or planning account" /></Field>
            <div className="form-two"><Field label="Department"><select required value={form.department} onChange={put('department')}><option value="">Choose department</option>{active.map((department) => <option key={department._id} value={department._id}>{department.name}</option>)}</select></Field><Field label="Quantity"><input type="number" min="0" step="any" required value={form.quantity} onChange={put('quantity')} /></Field></div>
            <div className="form-two"><Field label="Unit"><input value={form.unit} onChange={put('unit')} /></Field><Field label="Period"><input required type="month" value={form.period} onChange={put('period')} /></Field></div>
            <Field label="Order notes"><input value={form.description} onChange={put('description')} placeholder="Optional demand context" /></Field>
            {message && <div className="inline-message">{message}</div>}<button className="button button-primary full-width"><Plus size={15} />{editing ? 'Save demand' : 'Add to demand plan'}</button>
          </form>
        </Panel>
      </div>
    </div>
  </Shell>;
}

function AnalysisPage() {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const history = useRemote('/calculations');
  const modelConfig = useRemote('/dependencies', null);
  const [period, setPeriod] = useState(new Date().toISOString().slice(0, 7));
  async function calculate() {
    setLoading(true); setError('');
    try { const response = await api.post('/calculations', { period }); setResult(response.data); history.refresh(); }
    catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }
  async function optimise() {
    setLoading(true); setError('');
    try { const response = await api.post('/optimisation', { period }); setResult((current) => ({ ...(current || {}), optimisation: response.data })); }
    catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }
  const rows = result?.capacityAnalysis || [];
  const historyItems = history.data || [];
  const exportReport = async () => {
    try {
      const response = await api.get('/report.csv', { responseType: 'blob' });
      const url = URL.createObjectURL(response.data); const link = document.createElement('a');
      link.href = url; link.download = 'production-report.csv'; link.click(); URL.revokeObjectURL(url);
    } catch (err) { setError(err.message); }
  };
  return <Shell title="Production plan" subtitle="Choose a month and calculate how many units each department needs to produce, after accounting for orders, inputs, stock and capacity.">
    <Notice error={error || history.error || modelConfig.error} onRetry={() => { history.refresh(); modelConfig.refresh(); }} />
    <Insight title="How the production plan is calculated" equation="Total production = customer orders + inputs needed to make them" explanation="The calculation follows your saved production inputs to add up the work required in every department. Stock and capacity are shown separately so you can see what is available and where the plan may need attention." variables={[[`Orders`, 'what customers need'], ['Department inputs', 'materials and work needed to fulfil those orders']]} substitution={result ? `Calculated for ${result.period} · ${result.departmentOrder.length} departments` : undefined} />
    <div className="analysis-toolbar"><div><span className="status-pill model-status"><span />SAVED PLAN</span><small>Calculate using customer orders for</small><input className="period-inline" type="month" aria-label="Calculation period" value={period} onChange={(event) => setPeriod(event.target.value)} /></div><div className="toolbar-actions"><button className="button button-quiet" onClick={exportReport}><Download size={15} />Export report</button><button className="button button-primary" onClick={calculate} disabled={loading}>{loading ? <LoaderCircle className="spin" size={15} /> : <Sigma size={16} />}Calculate production plan</button></div></div>
    {result ? <>
      <div className="result-summary"><div><span>MODEL STATUS</span><strong><Check size={15} />Solved successfully</strong></div><div><span>SPECTRAL RADIUS</span><strong>{number(result.diagnostics.spectralRadius)}</strong><small>{result.diagnostics.isProductive ? 'Below 1 · productive' : 'At or above 1 · review model'}</small></div><div><span>CONDITION NUMBER</span><strong>{number(result.diagnostics.conditionNumber)}</strong><small>Numerical sensitivity indicator</small></div><div><span>RESIDUAL</span><strong>{result.diagnostics.residualNorm.toExponential(2)}</strong><small>Linear-system accuracy</small></div></div>
      {!result.diagnostics.isProductive && <div className="notice warning-notice"><AlertTriangle size={16} /><span>ρ(A) is not below 1. This is a useful sufficient productivity test, not a test of invertibility. Interpret the solution with care.</span></div>}
      {result.diagnostics.isIllConditioned && <div className="notice warning-notice"><AlertTriangle size={16} /><span>The system is ill-conditioned; small input changes may materially affect the numerical solution. Review the coefficients before using this result.</span></div>}
      <div className="dashboard-grid result-grid">
        <Panel title="Department production requirements" detail="Gross requirements from solve(I − A, d); quantities are MEU" className="span-two">
          <div className="table-wrap"><table className="data-table"><thead><tr><th>Department</th><th>External demand (MEU)</th><th>Gross requirement (MEU)</th><th>Usable stock (MEU)</th><th>Net production (MEU)</th><th>Capacity (MEU)</th><th>Utilisation</th><th>Severity</th></tr></thead><tbody>{rows.map((row, i) => <tr key={row.departmentId}><td><b>{row.name}</b></td><td>{number(result.demandVector[i])}</td><td className="emphasis-value">{number(row.grossRequirement)}</td><td>{number(row.usableInventory)}</td><td>{number(row.netProduction)}</td><td>{number(row.capacity)}</td><td><span className={`utilization ${row.status}`}>{row.utilisation === null ? '∞' : `${number(row.utilisation)}%`}</span></td><td><span className={`risk-label ${row.severity}`}>{row.severity}</span></td></tr>)}</tbody></table></div>
        </Panel>
        <Panel title="System matrix · I − A" detail="Solve this linear system for gross output">
          <MatrixRead matrix={result.systemMatrix} order={result.departmentOrder} />
        </Panel>
        <Panel title="Demand vector · d" detail="External demand in department order">
          <div className="vector-list">{result.departmentOrder.map((department, i) => <div key={department}><span className="vector-index">d{i + 1}</span><span>{rows[i]?.name || department}</span><b>{number(result.demandVector[i])}</b></div>)}</div>
        </Panel>
      </div>
      <div className="analysis-toolbar optimization-bar"><div><strong>Constrained production optimisation</strong><small>Separate LP recommendation; does not replace the unconstrained matrix solution.</small></div><button className="button button-outline" onClick={optimise} disabled={loading}>{loading ? <LoaderCircle className="spin" size={15} /> : <ChartNoAxesCombined size={15} />}Optimise allocation</button></div>
      {result.optimisation && <Panel title="Optimised allocation" detail={result.optimisation.objective}><div className="table-wrap"><table className="data-table"><thead><tr><th>Department</th><th>Production plan (MEU)</th><th>Capacity (MEU)</th><th>Unmet demand (MEU)</th><th>Utilisation</th></tr></thead><tbody>{result.optimisation.departmentOrder.map((id, i) => <tr key={id}><td>{rows[i]?.name || id}</td><td>{number(result.optimisation.productionVector[i])}</td><td>{number(result.optimisation.capacityVector[i])}</td><td>{number(result.optimisation.unmetDemandVector[i])}</td><td>{result.optimisation.resourceUtilisation[i] == null ? '—' : `${number(result.optimisation.resourceUtilisation[i])}%`}</td></tr>)}</tbody></table></div><div className="objective-note">Minimum objective value: <b>{number(result.optimisation.objectiveValue)} illustrative USD</b>. Inventory offsets material balance; shortages are explicitly penalised.</div></Panel>}
      {result.optimisation && <OptimizationInsight result={result.optimisation} demand={result.demandVector} inventory={rows.map((row) => row.usableInventory)} modelConfig={modelConfig.data} />}
    </> : <div className="analysis-empty"><div className="empty-icon"><Sigma size={24} /></div><h3>Your production plan is ready to calculate</h3><p>Choose a month and calculate how many units each department needs to make. The plan uses your saved customer orders, production inputs, stock, and capacity.</p><button className="button button-primary" onClick={calculate} disabled={loading}>{loading ? <LoaderCircle className="spin" size={15} /> : <ArrowRight size={15} />}Calculate production plan</button><div className="prereq-links"><NavLink to="/departments">Production departments</NavLink><NavLink to="/matrix">Production inputs</NavLink><NavLink to="/demand">Customer orders</NavLink></div></div>}
    {historyItems.length > 0 && <Panel title="Calculation history" detail="Stored input snapshots allow runs to be reproduced"><div className="history-list">{historyItems.slice(0, 6).map((item) => <div className="history-row" key={item._id}><div className="history-index"><Activity size={15} /></div><div><strong>{item.departmentOrder.length} departments · saved model snapshot</strong><small>{new Date(item.createdAt).toLocaleString()}</small></div><div className="history-total">{number(item.productionVector.reduce((s, x) => s + x, 0))}<small>gross output</small></div><span className="status-pill status-complete"><Check size={12} />Saved</span></div>)}</div></Panel>}
  </Shell>;
}

function OptimizationInsight({ result, demand, inventory, modelConfig }) {
  const costs = result.objectiveFunction.productionCosts;
  return <div>
    <Insight
      title="Linear programming allocation"
      equation={`min Σcᵢqᵢ + ${number(result.objectiveFunction.shortagePenalty)}Σuᵢ; (I−A)q+u≥d−s; 0≤q≤capacity; 0≤u≤d`}
      explanation="The optimiser minimises production cost plus a stated penalty for unmet external demand. It must satisfy the input-output material balance, respect each department's capacity, and cannot report more unmet demand than the external demand vector."
      variables={[[`qᵢ`, 'recommended production'], [`uᵢ`, 'unmet external demand'], [`cᵢ`, 'configured unit production cost'], ['λ', 'shortage penalty per unit']]}
      substitution={`c = [${costs.map(number).join(', ')}] illustrative USD/MEU, d = [${demand.map(number).join(', ')}] MEU, capacity = [${result.capacityVector.map(number).join(', ')}] MEU, usable stock = [${inventory.map(number).join(', ')}] MEU`}
    />
    <SourceDetails
      sourceType={modelConfig?.costSourceType || 'illustrative_assumption'}
      sourceDescription={`${modelConfig?.costSourceDescription || 'Synthetic production-cost weights; no measured cost records were supplied.'} ${modelConfig?.shortagePenaltySourceDescription || 'The shortage penalty is also an illustrative assumption.'}`}
      unit={`${modelConfig?.costUnit || 'Illustrative USD per MEU'}; ${modelConfig?.shortagePenaltyUnit || 'illustrative USD per unmet MEU'}`}
    />
  </div>;
}

function MathematicalExplorer() {
  const history = useRemote('/calculations');
  const config = useRemote('/dependencies', { departmentOrder: [], values: [], edges: [] });
  const departments = useRemote('/departments');
  const demandRecords = useRemote('/demand');
  const validationExamples = useRemote('/validation-examples');
  const [result, setResult] = useState(null);
  const [example, setExample] = useState(null);
  const [validationResults, setValidationResults] = useState({});
  const [period, setPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);
  useEffect(() => { if (history.data[0]) setResult(history.data[0]); }, [history.data]);
  const runCurrent = async () => {
    setRunning(true); setError('');
    try {
      const response = await api.post('/calculations', { period });
      setResult(response.data);
      await history.refresh();
    } catch (err) { setError(err.message); }
    finally { setRunning(false); }
  };
  const runExample = async () => {
    setError('');
    try {
      const response = await api.post('/solve', {
        departmentOrder: ['Raw material', 'Assembly', 'Packaging'],
        inputMatrix: [[0, 2, 0.1], [0, 0, 1], [0, 0, 0]],
        demandVector: [0, 0, 100],
      });
      setExample(response.data);
    } catch (err) { setError(err.message); }
  };
  const runValidationExample = async (item) => {
    setValidationResults((current) => ({ ...current, [item.id]: { pending: true } }));
    try {
      await api.post('/solve', item.request);
      setValidationResults((current) => ({ ...current, [item.id]: { error: 'This invalid model was unexpectedly accepted.' } }));
    } catch (err) {
      setValidationResults((current) => ({ ...current, [item.id]: { error: err.message } }));
    }
  };
  const departmentById = new Map(departments.data.map((item) => [item._id, item]));
  const departmentNames = result?.departmentOrder.map((id) => departmentById.get(id)?.name || id) || [];
  const monthOrders = demandRecords.data.filter((item) => item.period === result?.period);
  const orderSourceTypes = new Set(monthOrders.map((item) => item.sourceType));
  const demandSourceType = orderSourceTypes.size === 1 ? monthOrders[0]?.sourceType || 'calculated_result' : 'calculated_result';
  const demandSource = monthOrders.length
    ? `Grouped from ${monthOrders.length} order record(s) for ${result?.period || period}. Expand the order rows below to see each record's own source and units.`
    : `No order records exist for ${result?.period || period}; the solver received a zero demand vector.`;
  const finalDemandIndex = result?.departmentOrder.indexOf(config.data.finalDepartmentId) ?? -1;
  const finalDemand = finalDemandIndex >= 0 ? result.demandVector[finalDemandIndex] : result?.demandVector.reduce((sum, value) => sum + value, 0);
  return <Shell title="Guided math walkthrough" subtitle="Follow one month’s customer orders through the model, one calculation step at a time.">
    <Notice error={error || history.error || config.error || departments.error || demandRecords.error || validationExamples.error} onRetry={() => { history.refresh(); config.refresh(); departments.refresh(); demandRecords.refresh(); validationExamples.refresh(); }} />
    <div className="educational-notice"><b>Use this as a teaching model.</b><span>The company and all preloaded values are fictional. Department activities use normalised MEU; this example assumes one finished motor equals one MEU at Shipping. The coefficients are not engineering specifications.</span></div>
    <Insight title="Terms used in the walkthrough" equation="x = Ax + d   →   (I − A)x = d" explanation="d is customer demand, A describes inputs between departments, I is the identity matrix, and x is the gross output required. The app solves the linear system directly; it does not calculate a matrix inverse to find x." variables={[[`d`, 'external customer demand by department'], [`Aᵢⱼ`, 'supplier i input per receiving department j output'], [`x`, 'gross required output before stock/capacity adjustments']]} substitution={result ? `Fictional ${result.period} teaching dataset · ${result.departmentOrder.length} departments` : undefined} />
    <div className="analysis-toolbar"><div><span className="status-pill model-status"><span />TEACHING DATA</span><small>Orders and saved model inputs for</small><input className="period-inline" type="month" aria-label="Explorer calculation period" value={period} onChange={(event) => setPeriod(event.target.value)} /></div><div className="toolbar-actions"><button className="button button-primary" onClick={runCurrent} disabled={running}>{running ? <LoaderCircle className="spin" size={15} /> : <Sigma size={15} />}Calculate this month</button></div></div>
    {!result && <div className="analysis-empty"><div className="empty-icon"><Sigma size={24} /></div><h3>Ready to walk through the calculation</h3><p>Choose a month above. The solver will use that month’s orders and the current saved production inputs.</p><button className="button button-primary" onClick={runCurrent} disabled={running}>{running ? 'Calculating…' : 'Start walkthrough'}</button></div>}
    {result && <>
      <LearningStep number="1" title="Start with customer demand, d" question="What finished output have customers requested?" explanation="Order quantities are grouped by their receiving department. The vector keeps exactly the same department order as the dependency matrix. In this example, motor orders are assigned to Shipping." sourceType={demandSourceType} source={demandSource}>
        <LearningVector values={result.demandVector} names={departmentNames} prefix="d" unit="MEU at model departments" />
        <details className="source-details"><summary>Show sample order origins</summary>{monthOrders.length ? monthOrders.map((item) => <div className="source-order" key={item._id}><b>{item.product}: {number(item.quantity)} {item.unit}</b> · {item.customer}<SourceDetails sourceType={item.sourceType} sourceDescription={item.sourceDescription} unit={item.unit} applicableProduct={item.product} applicableDepartment={item.department?.name || item.applicableDepartment} /></div>) : <p>No order rows exist for this month; the demand vector is zero.</p>}</details>
      </LearningStep>
      <LearningStep number="2" title="Read the dependency matrix, A" question="What upstream work is needed to make each department’s output?" explanation="Each non-zero cell at row i, column j means supplier i provides that many MEU for each MEU of receiving department j output. Zero means no direct input is represented. These entries are illustrative assumptions, not an engineering BOM." sourceType="illustrative_assumption" source="The saved dependency model and its per-relationship source notes.">
        <ReadableMatrix matrix={result.inputMatrix} names={departmentNames} ariaLabel="Input coefficient matrix A" unit="MEU supplier activity per MEU receiving output" />
        <div className="matrix-source-list">{(config.data.edges || []).filter((edge) => edge.coefficient > 0).map((edge) => <article key={`${edge.from}-${edge.to}`}>
          <h3>{departmentById.get(edge.from)?.name || edge.from} → {departmentById.get(edge.to)?.name || edge.to}: {number(edge.coefficient)} {edge.unit}</h3>
          <p>{edge.reason}</p><SourceDetails sourceType={edge.sourceType} sourceDescription={edge.sourceDescription} unit={edge.unit} applicableProduct={edge.applicableProduct} applicableDepartment={departmentById.get(edge.to)?.name || edge.to} />
        </article>)}</div>
      </LearningStep>
      <LearningStep number="3" title="Build the identity matrix, I" question="How do we represent each department’s own output on the left side?" explanation="I has the same dimensions as A. It contains 1 on the diagonal and 0 elsewhere, so each department’s own activity is represented once.">
        <ReadableMatrix matrix={result.identityMatrix} names={departmentNames} ariaLabel="Identity matrix I" cornerLabel="Department row ↓ / department column →" />
      </LearningStep>
      <LearningStep number="4" title="Subtract inputs: I − A" question="What remains after we move intermediate inputs to the left side?" explanation="Subtract each A cell from the matching identity-matrix cell. This forms the system matrix that balances each department’s own production against its suppliers’ requirements.">
        <ReadableMatrix matrix={result.systemMatrix} names={departmentNames} ariaLabel="System matrix I minus A" cornerLabel="Department balance equation ↓ / output variable →" />
      </LearningStep>
      <LearningStep number="5" title="Solve (I − A)x = d" question="How much gross output satisfies all customer and intermediate demand?" explanation="A partial-pivot Gaussian-elimination solver solves this linear system directly. It does not form (I − A)⁻¹. The residual checks how closely the calculated vector satisfies the original equation." source={`Residual infinity norm: ${result.diagnostics.residualNorm.toExponential(2)}. A near-zero value indicates the equation is numerically satisfied.`}>
        <div className="equation-worked"><code>(I − A)x = d</code><span>The solver finds x from the saved system matrix and demand vector using partial-pivot Gaussian elimination.</span></div>
        <div className="health-list"><HealthRow label="Residual (equation error)" value={result.diagnostics.residualNorm.toExponential(2)} ok={result.diagnostics.residualNorm < 1e-8} /><HealthRow label="Productivity check ρ(A) < 1" value={result.diagnostics.isProductive ? `Yes · ρ(A) = ${number(result.diagnostics.spectralRadius)}` : `No · ρ(A) = ${number(result.diagnostics.spectralRadius)}`} ok={result.diagnostics.isProductive} /></div>
        <p className="student-definition"><b>Productivity check:</b> ρ(A) below 1 is a sufficient condition that repeated intermediate requirements converge. The solver separately checks whether the system is solvable.</p>
      </LearningStep>
      <LearningStep number="6" title="Interpret the production vector, x" question="What does each department need to produce before considering available stock?" explanation="x is the unconstrained gross production requirement. The intermediate vector Ax shows how much of that output is needed by other departments. Stock and capacity are compared afterwards; they do not change the original mathematical solution." source="Calculated result from the solver; stock offsets and capacity comparisons are separate operational estimates.">
        <LearningVector values={result.productionVector} names={departmentNames} prefix="x" unit="MEU gross output" />
        <div className="student-interpretations">
          {Number.isFinite(finalDemand) && <p>Orders assigned to Shipping request <b>{number(finalDemand)} finished motors</b> in {result.period}. Under the model’s one-motor-to-one-MEU Shipping assumption, that is {number(finalDemand)} MEU of Shipping demand.</p>}
          {result.departmentOrder.map((id, index) => result.intermediateProduction[index] > 0 && <p key={id}>Other departments’ outputs require <b>{number(result.intermediateProduction[index])} additional MEU</b> from {departmentNames[index]} as an intermediate input.</p>)}
          {result.capacityAnalysis?.filter((row) => row.netProduction > row.capacity).map((row) => <p className="interpretation-alert" key={row.departmentId}>Capacity is insufficient for the calculated net production in <b>{row.name}</b>: {number(row.netProduction)} {row.unit} required versus {number(row.capacity)} {row.unit} capacity.</p>)}
          {result.capacityAnalysis?.every((row) => row.netProduction <= row.capacity) && <p>Configured capacity covers the net production estimate for every department in this run. This compares against illustrative/user-entered capacities; it is not an operational guarantee.</p>}
        </div>
        {result.capacityAnalysis?.length > 0 && <div className="table-wrap"><table className="data-table"><thead><tr><th>Department</th><th>Gross need (MEU)</th><th>Usable stock (MEU)</th><th>Net to produce (MEU)</th><th>Capacity (MEU)</th></tr></thead><tbody>{result.capacityAnalysis.map((row) => {
          const source = departmentById.get(row.departmentId);
          return <tr key={row.departmentId}><td>{row.name}</td><td>{number(row.grossRequirement)}</td><td>{number(row.usableInventory)}<SourceDetails sourceType={source?.inventorySourceType} sourceDescription={source?.inventorySourceDescription} unit={source?.inventoryUnit} applicableDepartment={row.name} /></td><td><b>{number(row.netProduction)}</b></td><td>{number(row.capacity)}<SourceDetails sourceType={source?.capacitySourceType} sourceDescription={source?.capacitySourceDescription} unit={source?.capacityUnit} applicableDepartment={row.name} /></td></tr>;
        })}</tbody></table></div>}
      </LearningStep>
    </>}
    <Panel title="Separate worked example" detail="A three-department classroom calculation; it is not part of Aurelia’s six-department dataset">
      <div className="educational-notice"><b>Illustrative numbers only.</b><span>Raw material, Assembly, and Packaging are a separate mathematical example. They are never mixed into the motor workflow above.</span></div>
      <SourceDetails sourceType="illustrative_assumption" sourceDescription="The three-department matrix and 100-unit packaging demand are fixed classroom example inputs; they are not company specifications or records." unit="Illustrative activity units; coefficients are supplier activity per receiving output." />
      <div className="educational-example"><div><code>A = [[0, 2, 0.1], [0, 0, 1], [0, 0, 0]]</code><code>d = [0, 0, 100]</code></div><button className="button button-quiet" onClick={runExample}><Sigma size={15} />Calculate example</button></div>
      {example && <div className="worked-result">
        <h3>Work through the equation</h3>
        <p><b>Departments:</b> Raw material, Assembly, Packaging. <b>Demand:</b> 100 packaging units.</p>
        <p>The assumed recipe says each packaging unit needs 1 assembly unit, while each assembly unit needs 2 raw-material units and each packaging unit also needs 0.1 raw-material units.</p>
        <ReadableMatrix matrix={example.inputMatrix} names={['Raw material', 'Assembly', 'Packaging']} ariaLabel="Worked example input matrix A" unit="Input coefficient matrix A" />
        <ReadableMatrix matrix={example.identityMatrix} names={['Raw material', 'Assembly', 'Packaging']} ariaLabel="Worked example identity matrix I" unit="Identity matrix I" cornerLabel="Department row ↓ / department column →" />
        <ReadableMatrix matrix={example.systemMatrix} names={['Raw material', 'Assembly', 'Packaging']} ariaLabel="Worked example system matrix I minus A" unit="System matrix I − A" cornerLabel="Department balance equation ↓ / output variable →" />
        <p><b>Intermediate inputs Ax:</b> [{example.intermediateProduction.map(number).join(', ')}]</p>
        <p><b>Customer demand d:</b> [{example.demandVector.map(number).join(', ')}]</p>
        <p><b>Gross production x = Ax + d:</b> [{example.productionVector.map(number).join(', ')}]</p>
        <p>So 100 packaging units require {number(example.productionVector[1])} assembly units and {number(example.productionVector[0])} raw-material units in total, under the displayed assumptions.</p>
        <p className="student-definition">The solver obtained x by solving (I − A)x = d; it did not calculate a matrix inverse.</p>
      </div>}
    </Panel>
    <details className="validation-disclosure"><summary>Advanced: test model validation</summary>
      <Panel title="Validation examples" detail="Deliberately invalid models sent to the live solver">
        <div className="validation-examples">{validationExamples.data.map((item) => <div className="validation-example" key={item.id}><div><b>{item.name}</b><small>{item.description}</small><SourceDetails sourceType={item.inputSourceType} sourceDescription={item.inputSourceDescription} unit={`${item.coefficientUnit}; demand: ${item.demandUnit}`} />{validationResults[item.id]?.error && <span className="inline-message">{validationResults[item.id].error}</span>}</div><button className="button button-quiet" disabled={validationResults[item.id]?.pending} onClick={() => runValidationExample(item)}>{validationResults[item.id]?.pending ? 'Checking…' : 'Test validation'}</button></div>)}</div>
      </Panel>
    </details>
  </Shell>;
}

function LearningStep({ number: stepNumber, title, question, explanation, source, sourceType = 'calculated_result', children }) {
  return <section className="learning-step">
    <div className="learning-step-heading"><span>{stepNumber}</span><div><h2>Step {stepNumber}: {title}</h2><b>{question}</b><p>{explanation}</p></div></div>
    {source && <SourceDetails sourceType={sourceType} sourceDescription={source} />}
    <div className="learning-step-content">{children}</div>
  </section>;
}

function LearningVector({ values, names, prefix, unit }) {
  return <div className="learning-vector" aria-label={`${prefix} vector`}>
    {values.map((value, index) => <div key={names[index]}><span>{prefix}<sub>{index + 1}</sub></span><b>{names[index]}</b><strong>{number(value)} <small>{unit}</small></strong></div>)}
  </div>;
}

function ReadableMatrix({ matrix, names, ariaLabel, unit, cornerLabel = 'Supplying department ↓ / Receiving department →' }) {
  return <div className="table-wrap learning-matrix-wrap"><table className="data-table learning-matrix" aria-label={ariaLabel}>
    {unit && <caption>{unit}</caption>}
    <thead><tr><th>{cornerLabel}</th>{names.map((name) => <th key={name}>{name}</th>)}</tr></thead>
    <tbody>{matrix.map((row, index) => <tr key={names[index]}><th scope="row">{names[index]}</th>{row.map((value, column) => <td key={names[column]}>{number(value)}</td>)}</tr>)}</tbody>
  </table></div>;
}

function MatrixRead({ matrix, order }) {
  return <div className="matrix-scroll"><table className="matrix-table read-matrix"><thead><tr><th />{order.map((id, i) => <th key={id}>x{i + 1}</th>)}</tr></thead><tbody>{matrix.map((row, i) => <tr key={order[i]}><th>x{i + 1}</th>{row.map((value, j) => <td key={j}>{number(value)}</td>)}</tr>)}</tbody></table></div>;
}

function InventoryPage() {
  const departments = useRemote('/inventory');
  const capacity = useRemote('/capacity', null);
  const history = useRemote('/calculations');
  const latest = history.data[0];
  const [message, setMessage] = useState('');
  async function updateStock(department, key, value) {
    try {
      await api.put(`/inventory/${department._id}`, { [key]: Number(value) });
      await departments.refresh(); setMessage(`${department.name} inventory updated.`);
    } catch (error) { setMessage(error.message); }
  }
  const analysis = new Map((capacity.data?.items || []).map((item) => [item.departmentId, item]));
  const bottlenecks = [...analysis.values()].filter((item) => item.status === 'exceeding');
  const chartData = departments.data.filter((item) => item.active).map((department) => {
    const row = analysis.get(department._id);
    return { name: department.name, Capacity: department.capacity, Required: row?.netProduction || 0, Utilisation: row?.utilisation || 0 };
  });
  return <Shell title="Inventory & capacity" subtitle="See usable stock, modelled production requirements, and capacity constraints together.">
    <Notice error={departments.error || capacity.error || history.error} onRetry={() => { departments.refresh(); capacity.refresh(); history.refresh(); }} />
    <Insight title="Capacity utilisation" equation="Utilisation = net production required ÷ available production capacity × 100%" explanation="Usable inventory is on-hand stock minus reserved quantities. It offsets the department's gross requirement to estimate additional production; capacity alerts compare that net requirement with configured production capacity." variables={[[`Uᵢ`, 'utilisation for department i'], ['Usable stock', 'on-hand inventory less reserved stock'], ['Capacity', 'maximum production over the planning period']]} substitution={latest ? 'Values below are calculated from the most recent saved production run; production, stock, and capacity are in MEU.' : undefined} />
    <div className="stat-grid inventory-stats"><StatCard label="Departments tracked" value={departments.data.filter((item) => item.active).length} note="Active production activities" icon={Factory} /><StatCard label="Exceeding capacity" value={bottlenecks.length} note="From latest calculation" icon={AlertTriangle} alert={bottlenecks.length > 0} /><StatCard label="Inventory gaps" value={capacity.data?.items?.filter((row) => row.usableInventory < row.grossRequirement).length ?? '—'} note="Gross need exceeds usable stock" icon={Boxes} /><StatCard label="Latest model run" value={latest ? new Date(latest.createdAt).toLocaleDateString() : '—'} note={capacity.data?.period ? `Period ${capacity.data.period}` : 'No saved run'} icon={Activity} /></div>
    {bottlenecks.length > 0 && <div className="notice warning-notice"><AlertTriangle size={16} /><span><b>{bottlenecks.length} capacity bottleneck{bottlenecks.length > 1 ? 's' : ''} detected:</b> {bottlenecks.map((row) => `${row.name} (${number(row.utilisation)}% utilised)`).join(', ')}.</span></div>}
    {message && <div className="notice success-notice"><Check size={15} />{message}</div>}
    <div className="dashboard-grid">
      <Panel title="Capacity load by department" detail="Net production requirement versus configured capacity (MEU)" className="span-two">
        {capacity.data ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}><CartesianGrid stroke="#e2e8f0" vertical={false} /><XAxis dataKey="name" tick={{ fill: '#475569', fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} /><Tooltip contentStyle={tooltipStyle} /><Bar dataKey="Required" name="Production needed" fill="#2563eb" radius={[4, 4, 0, 0]} /><Bar dataKey="Capacity" name="Available capacity" fill="#e39a32" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div> : <ChartEmpty message="Run a production calculation to compare actual requirements with capacity." />}
      </Panel>
      <Panel title="Operational interpretation" detail="Gross model requirement and inventory are distinct">
        <div className="interpretation"><div><span className="interpretation-dot amber" /><span><b>Gross requirement</b><small>Full output needed by the input-output model.</small></span></div><div><span className="interpretation-dot teal" /><span><b>Usable inventory</b><small>Stock available after reserved quantities.</small></span></div><div><span className="interpretation-dot blue" /><span><b>Net production</b><small>Gross need less usable inventory, floored at zero.</small></span></div><p>Inventory adjustments are an operational estimate; the unconstrained input-output solution is retained unchanged for mathematical transparency.</p></div>
      </Panel>
      <Panel title="Stock and capacity register" detail="Adjust stock values; update department capacity in the department model" className="span-two">
        {departments.data.filter((item) => item.active).length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Department</th><th>On-hand</th><th>Reserved</th><th>Usable</th><th>Gross need</th><th>Net production</th><th>Capacity</th><th>Utilisation</th><th>Severity</th></tr></thead><tbody>{departments.data.filter((item) => item.active).map((department) => { const row = analysis.get(department._id); return <tr key={department._id}>
          <td><b>{department.name}</b></td>
          <td><input aria-label={`${department.name} on-hand inventory`} key={`${department._id}-${department.inventory}`} className="inline-number" type="number" min="0" step="any" defaultValue={department.inventory} onBlur={(e) => Number(e.target.value) !== department.inventory && updateStock(department, 'inventory', e.target.value)} /><small>MEU</small><SourceDetails sourceType={department.inventorySourceType} sourceDescription={department.inventorySourceDescription} unit={department.inventoryUnit} applicableDepartment={department.name} /></td>
          <td><input aria-label={`${department.name} reserved inventory`} key={`${department._id}-${department.reserved}`} className="inline-number" type="number" min="0" max={department.inventory} step="any" defaultValue={department.reserved} onBlur={(e) => Number(e.target.value) !== department.reserved && updateStock(department, 'reserved', e.target.value)} /><small>MEU</small></td>
          <td>{number(Math.max(0, department.inventory - department.reserved))} MEU</td>
          <td>{row ? `${number(row.grossRequirement)} MEU` : '—'}</td>
          <td>{row ? `${number(row.netProduction)} MEU` : '—'}</td>
          <td>{number(department.capacity)} MEU<SourceDetails sourceType={department.capacitySourceType} sourceDescription={department.capacitySourceDescription} unit={department.capacityUnit} applicableDepartment={department.name} /></td>
          <td>{row ? <span className={`utilization ${row.status}`}>{row.utilisation === null ? '∞' : `${number(row.utilisation)}%`}</span> : '—'}</td>
          <td>{row ? <span className={`risk-label ${row.severity}`}>{row.severity}</span> : '—'}</td>
        </tr>; })}</tbody></table></div> : <ChartEmpty message="Add departments to manage their stock and production capacity." />}
      </Panel>
    </div>
  </Shell>;
}

function NetworkPage() {
  const departments = useRemote('/departments');
  const config = useRemote('/dependencies', { departmentOrder: [], values: [] });
  const nodes = useMemo(() => {
    const active = departments.data.filter((item) => item.active);
    return active.map((item, index) => ({ id: item._id, position: { x: (index % 3) * 240, y: Math.floor(index / 3) * 150 }, data: { label: <div className="flow-node"><span>{item.code}</span><b>{item.name}</b><small>Capacity {number(item.capacity)} {item.unit}</small></div> }, style: { background: 'transparent', border: 0, width: 200, padding: 0 } }));
  }, [departments.data]);
  const edges = useMemo(() => {
    const { departmentOrder = [], values = [] } = config.data || {};
    const output = [];
    departmentOrder.forEach((supplier, i) => departmentOrder.forEach((consumer, j) => {
      const coefficient = values[i]?.[j] || 0;
      if (coefficient > 0) output.push({ id: `${supplier}-${consumer}`, source: supplier, target: consumer, label: number(coefficient), animated: false, style: { stroke: '#2563eb', strokeWidth: Math.min(4, 1 + coefficient) }, labelStyle: { fill: '#334155', fontSize: 11 }, labelBgStyle: { fill: '#ffffff' }, markerEnd: { type: 'arrowclosed', color: '#2563eb' } });
    }));
    return output;
  }, [config.data]);
  return <Shell title="Dependency network" subtitle="Explore the directional input relationships represented by the saved coefficient matrix.">
    <Notice error={departments.error || config.error} onRetry={() => { departments.refresh(); config.refresh(); }} />
    <Insight title="Material flow direction" equation="Aᵢⱼ > 0  ⇒  department i → department j" explanation="An arrow points from the supplying department in a matrix row to the consuming department in a matrix column. The edge label is the coefficient: input units per output unit." variables={[[`Aᵢⱼ`, 'edge coefficient from supplier i to consumer j'], ['Arrow', 'input supplier → dependent output']]} />
    <Panel title="Interdepartmental flow map" detail={`${nodes.length} active departments · ${edges.length} non-zero dependencies`}>
      {nodes.length ? <div className="flow-container"><ReactFlow nodes={nodes} edges={edges} fitView fitViewOptions={{ padding: 0.2 }} nodesDraggable={false} nodesConnectable={false} elementsSelectable={false}><Background color="#cbd5e1" gap={24} /><Controls /></ReactFlow>{!edges.length && <div className="flow-empty">No non-zero dependencies yet. Add coefficients in the <NavLink to="/matrix">dependency matrix</NavLink>.</div>}</div> : <EmptyState title="No departments to map" body="Add active departments and define a dependency matrix to visualise the production network." to="/departments" label="Add departments" />}
    </Panel>
  </Shell>;
}

function ScenariosPage() {
  const departments = useRemote('/departments');
  const config = useRemote('/dependencies', { departmentOrder: [], values: [] });
  const demands = useRemote('/demand');
  const savedScenarios = useRemote('/scenarios');
  const [scenario, setScenario] = useState(null);
  const [name, setName] = useState('');
  const [demand, setDemand] = useState([]);
  const [matrix, setMatrix] = useState([]);
  const [caps, setCaps] = useState([]);
  const [stock, setStock] = useState([]);
  const [period, setPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const order = config.data.departmentOrder || [];
  const byId = new Map(departments.data.map((item) => [item._id, item]));
  useEffect(() => {
    if (!order.length || !config.data.values?.length) return;
    setDemand(order.map((id) => demands.data.filter((item) => item.period === period && (item.department?._id || item.department) === id).reduce((sum, item) => sum + item.quantity, 0)));
    setMatrix(config.data.values.map((row) => row.map(Number)));
    setCaps(order.map((id) => byId.get(id)?.capacity || 0));
    setStock(order.map((id) => Math.max(0, (byId.get(id)?.inventory || 0) - (byId.get(id)?.reserved || 0))));
  }, [config.data, departments.data, demands.data, period]);
  const totalDemand = demand.reduce((s, value) => s + (Number(value) || 0), 0);
  function setVector(setter, i, value) { setter((current) => current.map((v, index) => index === i ? (value === '' ? '' : Number(value)) : v)); }
  function setCoefficient(i, j, value) { setMatrix((current) => current.map((row, ri) => row.map((v, ci) => ri === i && ci === j ? (value === '' ? '' : Number(value)) : v))); }
  async function saveScenario(event) {
    event.preventDefault(); setSaving(true); setError('');
    try {
      if ([...demand, ...caps, ...stock, ...matrix.flat()].some((value) => !Number.isFinite(value) || value < 0)) throw new Error('Scenario values must be finite non-negative numbers.');
      await api.post('/scenarios', { name, period, departmentOrder: order, inputMatrix: matrix, demandVector: demand, capacities: caps, inventory: stock });
      await savedScenarios.refresh(); setName('');
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  }
  async function remove(id) {
    if (!window.confirm('Delete this saved scenario?')) return;
    try { await api.delete(`/scenarios/${id}`); await savedScenarios.refresh(); if (scenario?._id === id) setScenario(null); }
    catch (err) { setError(err.message); }
  }
  async function rename(item) {
    const nextName = window.prompt('Rename scenario', item.name);
    if (nextName === null || !nextName.trim()) return;
    try { await api.put(`/scenarios/${item._id}`, { name: nextName }); await savedScenarios.refresh(); }
    catch (err) { setError(err.message); }
  }
  async function duplicate(item) {
    setError('');
    try {
      await api.post(`/scenarios/${item._id}/duplicate`);
      await savedScenarios.refresh();
    } catch (err) { setError(err.message); }
  }
  function restoreBaseline() {
    setDemand(order.map((id) => demands.data.filter((item) => item.period === period && (item.department?._id || item.department) === id).reduce((sum, item) => sum + item.quantity, 0)));
    setMatrix(config.data.values.map((row) => row.map(Number)));
    setCaps(order.map((id) => byId.get(id)?.capacity || 0));
    setStock(order.map((id) => Math.max(0, (byId.get(id)?.inventory || 0) - (byId.get(id)?.reserved || 0))));
    setError('');
  }
  const baseline = scenario && config.data.values && order.length === scenario.departmentOrder.length && JSON.stringify(order) === JSON.stringify(scenario.departmentOrder);
  const baselineVector = baseline ? scenario.baselineCalculation?.productionVector : [];
  const compareData = scenario ? scenario.departmentOrder.map((id, i) => ({ name: byId.get(id)?.name || `Department ${i + 1}`, Baseline: baselineVector?.[i] ?? 0, Scenario: scenario.calculation.productionVector[i] ?? 0 })) : [];
  const scenarioRows = scenario ? scenario.departmentOrder.map((id, i) => ({
    id,
    name: byId.get(id)?.name || `Department ${i + 1}`,
    baseline: scenario.baselineCapacityAnalysis?.[i],
    modified: scenario.capacityAnalysis?.[i],
    baselineProduction: scenario.baselineOptimisation?.productionVector?.[i],
    scenarioProduction: scenario.optimisation?.productionVector?.[i],
    baselineUnmet: scenario.baselineOptimisation?.unmetDemandVector?.[i],
    scenarioUnmet: scenario.optimisation?.unmetDemandVector?.[i],
  })) : [];
  const exportComparison = () => {
    if (!scenario) return;
    const rows = [[
      'Department', 'Baseline gross production', 'Scenario gross production',
      'Baseline utilisation %', 'Scenario utilisation %', 'Baseline severity', 'Scenario severity',
      'Baseline LP production', 'Scenario LP production', 'Baseline unmet demand', 'Scenario unmet demand',
    ], ...scenarioRows.map((row) => [
      row.name,
      row.baseline?.grossRequirement ?? '',
      row.modified?.grossRequirement ?? '',
      row.baseline?.utilisation ?? '',
      row.modified?.utilisation ?? '',
      row.baseline?.severity ?? '',
      row.modified?.severity ?? '',
      row.baselineProduction ?? '',
      row.scenarioProduction ?? '',
      row.baselineUnmet ?? '',
      row.scenarioUnmet ?? '',
    ])];
    const blob = new Blob([rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\r\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'scenario-comparison.csv'; anchor.click(); URL.revokeObjectURL(url);
  };
  return <Shell title="What-if scenarios" subtitle="Try a change to demand, stock, or capacity. Your saved production plan stays untouched.">
    <Notice error={error || departments.error || config.error || demands.error || savedScenarios.error} onRetry={() => { departments.refresh(); config.refresh(); demands.refresh(); savedScenarios.refresh(); }} />
    <Insight title="Sensitivity analysis" equation="x₀ = solve(I − A₀, d₀)   ·   x₁ = solve(I − A₁, d₁)" explanation="Each scenario stores its own matrix, demand and operational snapshots. Compare the resulting requirements to understand how changed assumptions affect the production plan." variables={[[`d₀, d₁`, 'baseline and scenario demand vectors'], ['A₀, A₁', 'baseline and scenario dependency matrices'], ['x₀, x₁', 'corresponding gross production requirements']]} substitution={scenario ? `${scenario.name}: ${JSON.stringify(scenario.calculation.productionVector)}` : undefined} />
    <div className="scenario-layout">
        <Panel title="Saved scenarios" detail="Choose a saved comparison or create a new what-if plan">
          {savedScenarios.data.length ? <div className="scenario-list">{savedScenarios.data.map((item) => <div className={`scenario-item ${scenario?._id === item._id ? 'selected' : ''}`} key={item._id}><button className="scenario-select" onClick={() => setScenario(item)}><span className="scenario-badge"><Activity size={15} /></span><span><b>{item.name}</b><small>{new Date(item.createdAt).toLocaleString()}</small></span><ChevronRight size={15} /></button><button className="icon-button" title="Duplicate scenario" onClick={() => duplicate(item)}><Copy size={14} /></button><button className="icon-button" title="Rename scenario" onClick={() => rename(item)}><Pencil size={14} /></button><button className="icon-button danger-icon" title="Delete scenario" onClick={() => remove(item._id)}><Trash2 size={14} /></button></div>)}</div> : <ChartEmpty message="Your saved scenarios will be listed here." />}
        </Panel>
      <Panel title="Create a what-if scenario" detail="Editable scenario assumptions; no changes are applied to the baseline">
        {order.length ? <form className="scenario-form" onSubmit={saveScenario}>
          <Field label="Scenario name"><input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Demand surge — Q4" /></Field>
          <Field label="Planning period"><input required type="month" value={period} onChange={(e) => setPeriod(e.target.value)} /></Field>
          <div className="scenario-table-wrap"><table className="data-table scenario-table"><thead><tr><th>Department</th><th>Demand (MEU)</th><th>Capacity (MEU)</th><th>Usable stock (MEU)</th></tr></thead><tbody>{order.map((id, i) => <tr key={id}><td>{byId.get(id)?.name || id}</td><td><input aria-label={`${byId.get(id)?.name} scenario demand`} type="number" min="0" step="any" value={demand[i] ?? 0} onChange={(e) => setVector(setDemand, i, e.target.value)} /></td><td><input aria-label={`${byId.get(id)?.name} scenario capacity`} type="number" min="0" step="any" value={caps[i] ?? 0} onChange={(e) => setVector(setCaps, i, e.target.value)} /></td><td><input aria-label={`${byId.get(id)?.name} scenario stock`} type="number" min="0" step="any" value={stock[i] ?? 0} onChange={(e) => setVector(setStock, i, e.target.value)} /></td></tr>)}</tbody></table></div>
          <details className="advanced-settings"><summary>Advanced: change production dependencies</summary><p>By default, the scenario uses the saved dependency matrix. Change coefficients only if you want to test a different production process.</p>
            <h3 className="subsection-title">Dependency coefficients <small>Rows are inputs · columns are outputs</small></h3>
            <div className="matrix-scroll"><table className="matrix-table scenario-matrix"><thead><tr><th />{order.map((id) => <th key={id}>{byId.get(id)?.code}</th>)}</tr></thead><tbody>{order.map((id, i) => <tr key={id}><th>{byId.get(id)?.code}</th>{order.map((columnId, j) => <td key={columnId}><input aria-label={`${byId.get(id)?.name} scenario input for ${byId.get(columnId)?.name}`} type="number" min="0" step="any" value={matrix[i]?.[j] ?? 0} onChange={(e) => setCoefficient(i, j, e.target.value)} /></td>)}</tr>)}</tbody></table></div>
          </details>
          <div className="scenario-form-footer"><span>Demand vector total <b>{number(totalDemand)}</b></span><div><button className="button button-quiet" type="button" onClick={restoreBaseline}>Restore baseline</button><button className="button button-primary" disabled={saving}>{saving ? <LoaderCircle className="spin" size={15} /> : <Plus size={15} />}Simulate & save</button></div></div>
        </form> : <EmptyState title="Configure a baseline model first" body="A scenario needs an existing department order and saved dependency matrix." to="/matrix" label="Open dependency matrix" />}
      </Panel>
    </div>
    {scenario && <Panel title="Scenario summary" detail={scenario.name}>
      <SourceDetails sourceType={scenario.sourceType} sourceDescription={scenario.sourceDescription} unit={scenario.unit} derivedFrom={scenario.calculation?.derivedFrom} />
      <SourceDetails sourceType={scenario.calculation?.sourceType} sourceDescription={scenario.calculation?.sourceDescription} unit={scenario.unit} derivedFrom={scenario.calculation?.derivedFrom} />
      <SourceDetails sourceType={scenario.optimisation?.sourceType} sourceDescription={scenario.optimisation?.sourceDescription} unit={scenario.unit} derivedFrom={scenario.optimisation?.derivedFrom} />
      <div className="scenario-metrics"><div><small>BASELINE SHORTAGE (MEU)</small><b>{number(scenario.baselineOptimisation.unmetDemandVector.reduce((sum, value) => sum + value, 0))}</b></div><div><small>SCENARIO SHORTAGE (MEU)</small><b>{number(scenario.optimisation.unmetDemandVector.reduce((sum, value) => sum + value, 0))}</b></div><div><small>BASELINE OBJECTIVE (ILLUSTRATIVE USD)</small><b>{number(scenario.baselineOptimisation.objectiveValue)}</b></div><div><small>SCENARIO OBJECTIVE (ILLUSTRATIVE USD)</small><b>{number(scenario.optimisation.objectiveValue)}</b></div></div>
      <div className="student-interpretations">{scenarioRows.filter((row) => Math.abs((row.modified?.grossRequirement || 0) - (row.baseline?.grossRequirement || 0)) > 1e-9).map((row) => {
        const delta = row.modified.grossRequirement - row.baseline.grossRequirement;
        return <p key={row.id}>{row.name} gross requirement {delta > 0 ? 'increases' : 'decreases'} by <b>{number(Math.abs(delta))} {scenario.unit}</b> compared with the stored baseline.</p>;
      })}{scenarioRows.every((row) => Math.abs((row.modified?.grossRequirement || 0) - (row.baseline?.grossRequirement || 0)) <= 1e-9) && <p>Gross production requirements are unchanged from the stored baseline for every department.</p>}</div>
      <button className="button button-quiet" onClick={exportComparison}><Download size={15} />Export comparison CSV</button>
    </Panel>}
    {scenario && <Panel title="Baseline versus scenario" detail="Gross department production requirement comparison">
      {!baseline && <div className="notice warning-notice"><AlertTriangle size={15} /><span>The active department set has changed since this scenario was created. Historical scenario results remain available, but the current baseline is not directly comparable.</span></div>}
      {compareData.length ? <div className="chart-wrap scenario-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={compareData} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}><CartesianGrid stroke="#e2e8f0" vertical={false} /><XAxis dataKey="name" tick={{ fill: '#475569', fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} /><Tooltip contentStyle={tooltipStyle} /><Bar dataKey="Baseline" fill="#94a3b8" radius={[4, 4, 0, 0]} /><Bar dataKey="Scenario" fill="#2563eb" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div> : <ChartEmpty message="No comparable departments in this scenario." />}
      {scenarioRows.length > 0 && <div className="table-wrap"><table className="data-table"><thead><tr><th>Department</th><th>Baseline utilisation</th><th>Scenario utilisation</th><th>Baseline bottleneck</th><th>Scenario bottleneck</th><th>Baseline LP plan (MEU)</th><th>Scenario LP plan (MEU)</th><th>Baseline unmet (MEU)</th><th>Scenario unmet (MEU)</th></tr></thead><tbody>{scenarioRows.map((row) => <tr key={row.id}><td><b>{row.name}</b></td><td>{row.baseline?.utilisation == null ? '∞' : `${number(row.baseline.utilisation)}%`}</td><td>{row.modified?.utilisation == null ? '∞' : `${number(row.modified.utilisation)}%`}</td><td><span className={`risk-label ${row.baseline?.severity || 'normal'}`}>{row.baseline?.severity || '—'}</span></td><td><span className={`risk-label ${row.modified?.severity || 'normal'}`}>{row.modified?.severity || '—'}</span></td><td>{number(row.baselineProduction)}</td><td>{number(row.scenarioProduction)}</td><td>{number(row.baselineUnmet)}</td><td>{number(row.scenarioUnmet)}</td></tr>)}</tbody></table></div>}
      {scenario.optimisation && <div className="objective-note">Stored baseline and scenario LPs use their independent capacity and inventory inputs; their outputs do not alter the gross matrix solutions above.</div>}
    </Panel>}
    {scenario?.optimisation && <OptimizationInsight result={scenario.optimisation} demand={scenario.demandVector} inventory={scenario.inventory} modelConfig={config.data} />}
  </Shell>;
}

export function WorkspaceProvider({ children }) {
  const [modelId, setModelId] = useState(getActiveModelId);
  const [presentationMode, setPresentationMode] = useState(false);
  const switchModel = async (activeModelId) => {
    await api.post('/workspace', { activeModelId });
    setModelId(activeModelId);
  };
  const resetDemo = async () => {
    await api.post('/dataset/reset');
    setModelId(getActiveModelId());
  };
  return <WorkspaceContext.Provider value={{ modelId, switchModel, resetDemo, presentationMode, setPresentationMode }}>{children}</WorkspaceContext.Provider>;
}

function ApplicationRoutes() {
  const { modelId } = useWorkspace();
  return <Routes key={modelId}>
    <Route path="/" element={<LandingPage />} />
    <Route path="/overview" element={<Dashboard />} />
    <Route path="/departments" element={<DepartmentPage />} />
    <Route path="/matrix" element={<MatrixPage />} />
    <Route path="/demand" element={<DemandPage />} />
    <Route path="/recipe" element={<RecipePage />} />
    <Route path="/analysis" element={<AnalysisPage />} />
    <Route path="/explorer" element={<MathematicalExplorer />} />
    <Route path="/inventory" element={<InventoryPage />} />
    <Route path="/network" element={<NetworkPage />} />
    <Route path="/scenarios" element={<ScenariosPage />} />
    <Route path="*" element={<LandingPage />} />
  </Routes>;
}

export default function App() {
  return <WorkspaceProvider><ApplicationRoutes /></WorkspaceProvider>;
}
