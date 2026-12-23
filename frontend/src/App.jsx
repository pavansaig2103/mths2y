import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import {
  Activity, AlertTriangle, ArrowRight, Boxes, ChartNoAxesCombined, Check, Copy, Database,
  ChevronRight, CircleHelp, ClipboardList, Download, Factory, GitBranch, Layers3, Pencil,
  LayoutDashboard, LoaderCircle, Menu, Plus, RefreshCw, Save, Sigma, Trash2, TrendingUp,
} from 'lucide-react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from 'recharts';
import { Background, Controls, ReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import api from './api';
import { getActiveModelId } from './services/dataService';
import MathInsight from './MathInsight';

const navGroups = [
  { title: 'WORKSPACE', links: [
    { to: '/', label: 'Overview', icon: LayoutDashboard },
    { to: '/departments', label: 'Departments', icon: Factory },
    { to: '/matrix', label: 'Dependency matrix', icon: Layers3 },
    { to: '/demand', label: 'Demand planning', icon: ClipboardList },
  ] },
  { title: 'DECISION SUPPORT', links: [
    { to: '/analysis', label: 'Production analysis', icon: ChartNoAxesCombined },
    { to: '/explorer', label: 'Mathematical explorer', icon: Sigma },
    { to: '/inventory', label: 'Inventory & capacity', icon: Boxes },
    { to: '/network', label: 'Dependency network', icon: GitBranch },
    { to: '/scenarios', label: 'Scenarios', icon: Activity },
  ] },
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
  const { modelId, switchModel, resetDemo } = useWorkspace();
  const [workspaceError, setWorkspaceError] = useState('');
  const connectionLabel = apiHealth.error
    ? 'API UNAVAILABLE'
    : apiHealth.loading
      ? 'CONNECTING'
      : apiHealth.data?.storage ? 'LOCAL DATA + SERVERLESS API' : 'API ONLINE';
  const active = navGroups.flatMap((g) => g.links).find((link) => link.to === location.pathname);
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
  return <div className="app-shell">
    <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
      <div className="brand"><div className="brand-symbol"><Activity size={19} /></div><span>factor<small>PRODUCTION INTELLIGENCE</small></span></div>
      <div className="workspace-switch"><div className="workspace-icon">A</div><span>Aurelia Industrial<small>Company simulation</small></span><ChevronRight size={15} /></div>
      <nav>{navGroups.map((group) => <div className="nav-group" key={group.title}><span className="nav-caption">{group.title}</span>
        {group.links.map(({ to, label, icon: Icon }) => <NavLink onClick={() => setMobileOpen(false)} to={to} end={to === '/'} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} key={to}><Icon size={17} /><span>{label}</span>{to === '/analysis' && <span className="nav-live" />}</NavLink>)}
      </div>)}</nav>
      <div className="sidebar-footer"><div className={`status-led ${apiHealth.error ? 'status-down' : ''}`} /><span>{apiHealth.error ? 'Math API unavailable' : apiHealth.loading ? 'Connecting to API' : 'Local dataset · serverless math'}</span><CircleHelp size={15} /></div>
    </aside>
    {mobileOpen && <button aria-label="Close navigation" className="mobile-scrim" onClick={() => setMobileOpen(false)} />}
    <main className="main-shell">
      <header className="topbar"><button className="mobile-menu" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><Menu size={19} /></button><div className="breadcrumb"><span>Workspace</span><ChevronRight size={14} /><b>{active?.label || 'Overview'}</b></div><div className="topbar-right">
        <label className="workflow-switch"><span>WORKFLOW</span><select aria-label="Production workflow" value={modelId} onChange={onWorkflowChange}>{models.data.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <span className={`connection ${apiHealth.error ? 'connection-down' : ''}`}><span />{connectionLabel}</span>
        <button className="reset-demo" type="button" onClick={onReset}><RefreshCw size={13} />Reset demo</button>
        <div className="avatar">AI</div>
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

function EmptyState({ title, body, to, label }) {
  return <div className="empty-state"><div className="empty-icon"><Factory size={21} /></div><h3>{title}</h3><p>{body}</p>{to && <NavLink className="button button-primary" to={to}>{label}<ArrowRight size={15} /></NavLink>}</div>;
}

function Insight(props) { return <MathInsight {...props} />; }

function Dashboard() {
  const overview = useRemote('/overview', null);
  const history = useRemote('/calculations');
  const capacity = useRemote('/capacity', null);
  const model = useRemote('/dependencies', { departmentOrder: [], values: [] });
  const departments = useRemote('/departments');
  const demand = useRemote('/demand');
  const inventory = useRemote('/inventory');
  const scenarios = useRemote('/scenarios');
  const company = useRemote('/company', null);
  const data = overview.data;
  const analysis = capacity.data?.items || [];
  const totalGross = data?.latestCalculation?.productionVector?.reduce((s, value) => s + value, 0) || 0;
  const capacityData = analysis.map((row) => ({ name: row.name, Required: row.netProduction, Capacity: row.capacity, Utilisation: row.utilisation || 0 }));
  const mixData = analysis.map((row, index) => ({ name: row.name, value: row.grossRequirement, color: ['#83c5be', '#5b9da9', '#aac9c8', '#7aafbb', '#d4b680'][index % 5] })).filter((row) => row.value > 0);
  const recent = history.data.slice(0, 4);
  const nameById = new Map(departments.data.map((item) => [item._id, item.name]));
  const dependencies = (model.data.values || []).flatMap((row, i) => row.map((coefficient, j) => coefficient > 0 ? {
    supplier: model.data.departmentOrder[i],
    consumer: model.data.departmentOrder[j],
    coefficient,
  } : null).filter(Boolean));
  const bottleneckCount = analysis.filter((row) => row.status === 'exceeding').length;
  const inventoryShortages = analysis.filter((row) => row.usableInventory < row.grossRequirement).length;
  const demandTrend = Object.values(demand.data.reduce((acc, item) => {
    acc[item.period] = acc[item.period] || { period: item.period, Demand: 0 };
    acc[item.period].Demand += item.quantity;
    return acc;
  }, {})).sort((a, b) => a.period.localeCompare(b.period));
  const inventoryData = inventory.data.slice(0, 8).map((item) => ({
    name: item.code, Available: Math.max(0, item.inventory - item.reserved), Reserved: item.reserved,
  }));
  return <Shell title="Production overview" subtitle="A live view of demand, production requirements and operational constraints." action={<NavLink className="button button-primary" to="/analysis"><Sigma size={16} />Run calculation</NavLink>}>
    <Notice error={overview.error || history.error || capacity.error || model.error || departments.error || demand.error || inventory.error || scenarios.error || company.error} onRetry={() => { overview.refresh(); history.refresh(); capacity.refresh(); model.refresh(); departments.refresh(); demand.refresh(); inventory.refresh(); scenarios.refresh(); company.refresh(); }} />
    {!overview.loading && data?.departmentCount === 0 ? <EmptyState title="Start with your production model" body="Add departments, define their input relationships, and enter external demand to see real planning insights here." to="/departments" label="Configure departments" /> :
    <><div className="company-banner"><div><span>OPERATING COMPANY</span><strong>{company.data?.name || 'Aurelia Industrial Manufacturing Group'}</strong><small>{company.data?.description || 'Integrated industrial systems and equipment manufacturing'}</small></div><div><span>ACTIVE WORKFLOW</span><strong>{company.data?.modelName || 'Loading production workflow'}</strong><small>{company.data?.activityUnit || 'Workflow activity units'}</small></div></div>
    <div className="stat-grid">
      <StatCard label="Departments in workflow" value={data?.departmentCount ?? '—'} note={`${number(data?.activeModelCount)} active workflows · ${number(data?.productLineCount)} product lines`} icon={Factory} />
      <StatCard label="External customer demand" value={number(data?.demandTotal)} note={`Across ${demand.data.length} customer orders`} icon={ClipboardList} />
      <StatCard label="Gross production" value={data?.latestCalculation ? number(totalGross) : '—'} note={data?.latestCalculation ? `${data.latestCalculation.period} · calculated model run` : 'Run a calculation'} icon={Layers3} />
      <StatCard label="Capacity alerts" value={capacity.data ? bottleneckCount : '—'} note={capacity.data ? `${inventoryShortages} inventory gaps` : 'Run a calculation'} icon={AlertTriangle} alert={bottleneckCount > 0} />
    </div>
    <div className="dashboard-grid">
      <Panel title="Required production vs capacity" detail="Department-level units" className="span-two">
        {capacityData.length ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={capacityData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}><CartesianGrid stroke="#ffffff12" vertical={false} /><XAxis dataKey="name" tick={{ fill: '#9eb2b9', fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: '#738c95', fontSize: 10 }} axisLine={false} tickLine={false} /><Tooltip contentStyle={tooltipStyle} /><Bar dataKey="Required" fill="#83c5be" radius={[4, 4, 0, 0]} /><Bar dataKey="Capacity" fill="#365965" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div> : <ChartEmpty message="Run a calculation to see actual requirements against available capacity." />}
        <div className="chart-legend"><span><i className="legend-teal" />Required production</span><span><i className="legend-muted" />Available capacity</span></div>
      </Panel>
      <Panel title="Production mix" detail="Gross requirement by department">
        {mixData.length ? <div className="donut-wrap"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={mixData} innerRadius={61} outerRadius={86} paddingAngle={3} dataKey="value" stroke="none">{mixData.map((entry) => <Cell key={entry.name} fill={entry.color} />)}</Pie><Tooltip contentStyle={tooltipStyle} /></PieChart></ResponsiveContainer><div className="donut-label"><strong>{number(totalGross)}</strong><small>TOTAL UNITS</small></div></div> : <ChartEmpty message="Production distribution appears after your first calculation." />}
        <div className="mix-legend">{mixData.slice(0, 4).map((row) => <div key={row.name}><i style={{ background: row.color }} /><span>{row.name}</span><b>{number(row.value)}</b></div>)}</div>
      </Panel>
      <Panel title="Recent calculations" detail="Reproducible model runs" className="span-two">
        {recent.length ? <div className="history-list">{recent.map((item, index) => <div className="history-row" key={item._id}><div className="history-index">{String(index + 1).padStart(2, '0')}</div><div><strong>Production requirements</strong><small>{new Date(item.createdAt).toLocaleString()}</small></div><div className="history-total">{number(item.productionVector.reduce((s, value) => s + value, 0))}<small>gross units</small></div><span className="status-pill status-complete"><Check size={12} />Complete</span></div>)}</div> : <ChartEmpty message="Saved calculation runs will appear here." />}
      </Panel>
      <Panel title="Planning health" detail="Model readiness">
        <div className="health-list"><HealthRow label="Department model" value={data?.departmentCount ? 'Configured' : 'Not configured'} ok={data?.departmentCount > 0} /><HealthRow label="Calculation history" value={data?.latestCalculation ? 'Available' : 'Awaiting first run'} ok={!!data?.latestCalculation} /><HealthRow label="Saved scenarios" value={data?.scenarioCount ? `${data.scenarioCount} saved` : 'None yet'} ok={data?.scenarioCount > 0} /></div>
        <NavLink className="subtle-link" to="/scenarios">Compare scenarios <ArrowRight size={14} /></NavLink>
      </Panel>
      <Panel title="Dependency network" detail={`${model.data.departmentOrder?.length || 0} model activities · ${dependencies.length} active links`}>
        {dependencies.length ? <><div className="dependency-preview">{dependencies.slice(0, 3).map((edge) => <div key={`${edge.supplier}-${edge.consumer}`}><span>{nameById.get(edge.supplier) || 'Supplier'}</span><ArrowRight size={12} /><span>{nameById.get(edge.consumer) || 'Output'}</span><b>{number(edge.coefficient)}</b></div>)}</div><NavLink className="subtle-link" to="/network">Explore production flows <ArrowRight size={14} /></NavLink></> : <><ChartEmpty message="No non-zero input links in the saved coefficient matrix." /><NavLink className="subtle-link" to="/matrix">Configure dependencies <ArrowRight size={14} /></NavLink></>}
      </Panel>
      <Panel title="Customer demand trend" detail="Scheduled external orders by planning period">
        {demandTrend.length ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={demandTrend} margin={{ top: 9, right: 12, left: -18, bottom: 0 }}><defs><linearGradient id="demandFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#83c5be" stopOpacity={0.3} /><stop offset="95%" stopColor="#83c5be" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="#ffffff12" vertical={false} /><XAxis dataKey="period" tick={{ fill: '#9eb2b9', fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: '#738c95', fontSize: 10 }} axisLine={false} tickLine={false} /><Tooltip contentStyle={tooltipStyle} /><Area type="monotone" dataKey="Demand" stroke="#83c5be" fill="url(#demandFill)" strokeWidth={2} /></AreaChart></ResponsiveContainer></div> : <ChartEmpty message="Customer order lines will appear by planning period." />}
      </Panel>
      <Panel title="Inventory availability" detail="Usable stock versus reserved units">
        {inventoryData.length ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={inventoryData} margin={{ top: 8, right: 5, left: -18, bottom: 0 }}><CartesianGrid stroke="#ffffff12" vertical={false} /><XAxis dataKey="name" tick={{ fill: '#9eb2b9', fontSize: 9 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: '#738c95', fontSize: 10 }} axisLine={false} tickLine={false} /><Tooltip contentStyle={tooltipStyle} /><Bar dataKey="Available" stackId="stock" fill="#83c5be" /><Bar dataKey="Reserved" stackId="stock" fill="#d4b680" /></BarChart></ResponsiveContainer></div> : <ChartEmpty message="Inventory distribution is unavailable for this workflow." />}
      </Panel>
      <Panel title="Saved scenario comparisons" detail={`${scenarios.data.length} independent what-if cases`}>
        {scenarios.data.length ? <div className="scenario-list dashboard-scenario-list">{scenarios.data.slice(0, 4).map((item) => <div className="scenario-item" key={item._id}><span className="scenario-badge"><TrendingUp size={14} /></span><span className="dashboard-scenario-name"><b>{item.name}</b><small>{number(item.calculation.productionVector.reduce((sum, value) => sum + value, 0))} gross activity · {item.period}</small></span><span className={`risk-label ${item.optimisation.unmetDemandVector.some((value) => value > 0) ? 'critical' : 'normal'}`}>{item.optimisation.unmetDemandVector.some((value) => value > 0) ? 'shortfall' : 'feasible'}</span></div>)}</div> : <ChartEmpty message="Save a what-if case to compare planning outcomes." />}
        <NavLink className="subtle-link" to="/scenarios">Open scenario planner <ArrowRight size={14} /></NavLink>
      </Panel>
      <Panel title="Workflow comparison" detail="Serverless calculations across all production models">
        <WorkflowComparison />
      </Panel>
    </div></>}
  </Shell>;
}

function StatCard({ label, value, note, icon: Icon, alert }) {
  return <div className={`stat-card ${alert ? 'stat-alert' : ''}`}><div className="stat-top"><span>{label}</span><Icon size={16} /></div><strong>{value}</strong><small>{note}</small></div>;
}
function Panel({ title, detail, children, className = '' }) { return <section className={`panel ${className}`}><div className="panel-heading"><div><h2>{title}</h2><p>{detail}</p></div><span className="panel-dot" /></div>{children}</section>; }
function HealthRow({ label, value, ok }) { return <div className="health-row"><i className={ok ? 'health-ok' : ''} /><span>{label}</span><small>{value}</small></div>; }
function ChartEmpty({ message }) { return <div className="chart-empty"><ChartNoAxesCombined size={23} /><span>{message}</span></div>; }
function WorkflowComparison() {
  const comparison = useRemote('/workflow-comparison');
  return comparison.data.length ? <div className="workflow-comparison">{comparison.data.map((item) => <div key={item.id}>
    <span><b>{item.code}</b><small>{item.name}</small></span>
    <span><b>{number(item.demandTotal)}</b><small>external demand</small></span>
    <span><b>{item.bottleneckCount}</b><small>bottlenecks</small></span>
    <NavLink to="/explorer" title={`Inspect ${item.name}`}><ArrowRight size={14} /></NavLink>
  </div>)}</div> : <ChartEmpty message={comparison.error || 'Calculating the saved model for each production workflow.'} />;
}
const tooltipStyle = { background: '#132b33', border: '1px solid #ffffff1c', borderRadius: 8, color: '#e6f0f0', fontSize: 12 };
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
  return <Shell title="Department model" subtitle="Define the production activities, available capacity and stock position in your network." action={<button className="button button-primary" onClick={() => edit(null)}><Plus size={16} />Add department</button>}>
    <Notice error={remote.error} onRetry={remote.refresh} />
    <Insight title="Variables and production activities" equation="x = [x₁, x₂, …, xₙ]ᵀ" explanation="Each department is one production activity in the model. The order you configure here becomes the consistent index order for matrix rows, demand values, and calculated production." variables={[[`xᵢ`, 'gross output of department i'], ['n', 'number of active departments']]} />
    <div className="two-column-layout">
      <Panel title="Company department directory" detail={`${remote.data.filter((item) => item.inWorkflow).length} of ${remote.data.length} activities in this workflow`}>
        {remote.data.length ? <div className="department-list">{remote.data.map((department) => <div className={`department-row ${!department.active ? 'inactive-row' : ''}`} key={department._id}><div className="dept-monogram">{department.code.slice(0, 2)}</div><div className="dept-details"><strong>{department.name}</strong><small>{department.code} · {department.unit} · {department.inWorkflow ? 'In current workflow' : 'Available to add'}</small></div><div className="dept-cap"><b>{number(department.capacity)}</b><small>capacity</small></div><button className="icon-button" title="Edit department" onClick={() => edit(department)}><RefreshCw size={15} /></button><button className="icon-button danger-icon" title="Delete department" onClick={() => remove(department)}><Trash2 size={15} /></button></div>)}</div> : <ChartEmpty message="No departments yet. Add the activities in your production network." />}
      </Panel>
      <Panel title={editing ? 'Edit department' : 'New department'} detail="Production activity details">
        <form className="form-stack" onSubmit={submit}>
          <div className="form-two"><Field label="Department name"><input required value={form.name} onChange={put('name')} placeholder="e.g. Assembly" /></Field><Field label="Department code"><input required value={form.code} onChange={put('code')} placeholder="e.g. ASM" /></Field></div>
          <Field label="Description"><input value={form.description} onChange={put('description')} placeholder="Primary production activity" /></Field>
          <div className="form-two"><Field label="Production unit"><input value={form.unit} onChange={put('unit')} required /></Field><Field label="Maximum capacity"><input value={form.capacity} onChange={put('capacity')} type="number" min="0" step="any" required /></Field></div>
          <div className="form-two"><Field label="On-hand inventory"><input value={form.inventory} onChange={put('inventory')} type="number" min="0" step="any" /></Field><Field label="Reserved inventory"><input value={form.reserved} onChange={put('reserved')} type="number" min="0" step="any" /></Field></div>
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
  return <Shell title="Dependency matrix" subtitle="Define how much output from each supplying department is needed per unit of another department's output." action={<><button className="button button-quiet" onClick={reset}><RefreshCw size={15} />Reset</button><button className="button button-primary" disabled={saved || !order.length} onClick={save}><Save size={15} />Save matrix</button></>}>
    <Notice error={departments.error || config.error} onRetry={() => { departments.refresh(); config.refresh(); }} />
    <Insight title="Input coefficient matrix" equation="Aᵢⱼ = units of output i required for one unit of output j" explanation="Rows represent supplying departments; columns represent the department whose output consumes those inputs. A dependency arrow therefore points from the row department to the column department." variables={[[`Aᵢⱼ`, 'input coefficient from i to j'], ['A', 'n × n dependency matrix']]} substitution={order.length ? `A is ${order.length} × ${order.length}; row/column order follows the table labels.` : undefined} />
    <Panel title="Interdepartmental requirements" detail={saved ? 'All changes saved' : 'Unsaved matrix changes'} >
      {message && <div className="inline-message success-text">{message}</div>}
      {order.length ? <div className="matrix-scroll"><table className="matrix-table"><thead><tr><th className="matrix-corner">INPUT ↓ / OUTPUT →</th>{order.map((id) => <th key={id}>{byId.get(id)?.name || 'Unknown'}<small>{byId.get(id)?.code}</small></th>)}</tr></thead><tbody>{order.map((rowId, i) => <tr key={rowId}><th>{byId.get(rowId)?.name || 'Unknown'}<small>{byId.get(rowId)?.code}</small></th>{order.map((columnId, j) => <td className={i === j ? 'diagonal-cell' : ''} key={columnId}><input aria-label={`${byId.get(rowId)?.name} input per ${byId.get(columnId)?.name} output`} type="number" min="0" step="any" value={values[i]?.[j] ?? 0} onChange={(event) => update(i, j, event.target.value)} /></td>)}</tr>)}</tbody></table></div> : <EmptyState title="Add departments to build a matrix" body="The matrix dimensions are generated from your active department list." to="/departments" label="Add departments" />}
      <div className="matrix-foot"><span>Convention: <b>A[i][j]</b> = units of row department required per unit of column department.</span><span>{order.length} × {order.length} matrix</span></div>
    </Panel>
  </Shell>;
}

function DemandPage() {
  const departments = useRemote('/departments');
  const demands = useRemote('/demand');
  const [form, setForm] = useState({ product: '', customer: '', department: '', quantity: '', unit: 'units', period: new Date().toISOString().slice(0, 7), description: '' });
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState(null);
  const active = departments.data.filter((department) => department.active);
  const activePeriod = form.period;
  const total = demands.data.filter((item) => item.period === activePeriod).reduce((sum, item) => sum + item.quantity, 0);
  const vector = active.map((department) => ({ ...department, quantity: demands.data.filter((item) => item.period === activePeriod && (item.department?._id || item.department) === department._id).reduce((sum, item) => sum + item.quantity, 0) }));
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
  return <Shell title="Demand planning" subtitle="Capture external customer demand. The demand vector is aggregated in the exact department order used by the model.">
    <Notice error={departments.error || demands.error} onRetry={() => { departments.refresh(); demands.refresh(); }} />
    <Insight title="External demand vector" equation="d = [d₁, d₂, …, dₙ]ᵀ" explanation="Each entry represents final demand for one department's output in the selected planning period. Multiple customer demand lines for the same department are summed into that department's vector entry." variables={[[`dᵢ`, 'external demand assigned to department i'], ['Order', 'matches the saved matrix ordering']]} substitution={vector.length ? `d = [${vector.map((item) => number(item.quantity)).join(', ')}]ᵀ for ${activePeriod}` : undefined} />
    <div className="two-column-layout">
      <Panel title="Demand register" detail={`${number(total)} ${form.unit} external demand · ${activePeriod}`}>
        <div className="period-control"><label>Planning period<input type="month" value={form.period} onChange={put('period')} /></label><span>{demands.data.filter((item) => item.period === activePeriod).length} line items</span></div>
        {demands.data.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Product / output</th><th>Customer</th><th>Department</th><th>Quantity</th><th>Period</th><th /></tr></thead><tbody>{demands.data.map((item) => <tr key={item._id}><td><b>{item.product}</b><small>{item.description}</small></td><td>{item.customer}</td><td>{item.department?.name || 'Unavailable'}</td><td>{number(item.quantity)} {item.unit}</td><td>{item.period}</td><td><div className="row-actions"><button className="icon-button" onClick={() => loadEdit(item)} title="Edit demand"><RefreshCw size={14} /></button><button className="icon-button danger-icon" onClick={() => remove(item)} title="Remove demand"><Trash2 size={14} /></button></div></td></tr>)}</tbody></table></div> : <ChartEmpty message="Add external demand lines; they will be grouped by department for calculations." />}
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
      const url = URL.createObjectURL(response); const link = document.createElement('a');
      link.href = url; link.download = 'production-report.csv'; link.click(); URL.revokeObjectURL(url);
    } catch (err) { setError(err.message); }
  };
  return <Shell title="Production analysis" subtitle="Solve the input-output model, interpret its numerical diagnostics, and evaluate the result against current capacity.">
    <Notice error={error || history.error} onRetry={history.refresh} />
    <Insight title="Leontief input-output model" equation="x = Ax + d  →  (I − A)x = d" explanation="Gross production must cover both external demand and the intermediate inputs consumed by other departments. Rearranging gives a linear system, solved numerically without computing a matrix inverse." variables={[[`x`, 'gross production requirements'], ['A', 'interdepartmental input coefficients'], ['d', 'external final demand'], ['I', 'identity matrix']]} substitution={result ? `x = solve(${JSON.stringify(result.systemMatrix)}, ${JSON.stringify(result.demandVector)})` : undefined} />
    <div className="analysis-toolbar"><div><span className="status-pill model-status"><span />MODEL INPUTS</span><small>Current saved matrix, department configuration and demand for</small><input className="period-inline" type="month" aria-label="Calculation period" value={period} onChange={(event) => setPeriod(event.target.value)} /></div><div className="toolbar-actions"><button className="button button-quiet" onClick={exportReport}><Download size={15} />Export CSV</button><button className="button button-primary" onClick={calculate} disabled={loading}>{loading ? <LoaderCircle className="spin" size={15} /> : <Sigma size={16} />}Calculate requirements</button></div></div>
    {result ? <>
      <div className="result-summary"><div><span>MODEL STATUS</span><strong><Check size={15} />Solved successfully</strong></div><div><span>SPECTRAL RADIUS</span><strong>{number(result.diagnostics.spectralRadius)}</strong><small>{result.diagnostics.isProductive ? 'Below 1 · productive' : 'At or above 1 · review model'}</small></div><div><span>CONDITION NUMBER</span><strong>{number(result.diagnostics.conditionNumber)}</strong><small>Numerical sensitivity indicator</small></div><div><span>RESIDUAL</span><strong>{result.diagnostics.residualNorm.toExponential(2)}</strong><small>Linear-system accuracy</small></div></div>
      {!result.diagnostics.isProductive && <div className="notice warning-notice"><AlertTriangle size={16} /><span>ρ(A) is not below 1. This is a useful sufficient productivity test, not a test of invertibility. Interpret the solution with care.</span></div>}
      {result.diagnostics.isIllConditioned && <div className="notice warning-notice"><AlertTriangle size={16} /><span>The system is ill-conditioned; small input changes may materially affect the numerical solution. Review the coefficients before using this result.</span></div>}
      <div className="dashboard-grid result-grid">
        <Panel title="Department production requirements" detail="Gross requirements from solve(I − A, d)" className="span-two">
          <div className="table-wrap"><table className="data-table"><thead><tr><th>Department</th><th>External demand</th><th>Gross requirement</th><th>Usable stock</th><th>Net production</th><th>Capacity</th><th>Utilisation</th><th>Severity</th></tr></thead><tbody>{rows.map((row, i) => <tr key={row.departmentId}><td><b>{row.name}</b></td><td>{number(result.demandVector[i])}</td><td className="emphasis-value">{number(row.grossRequirement)}</td><td>{number(row.usableInventory)}</td><td>{number(row.netProduction)}</td><td>{number(row.capacity)}</td><td><span className={`utilization ${row.status}`}>{row.utilisation === null ? '∞' : `${number(row.utilisation)}%`}</span></td><td><span className={`risk-label ${row.severity}`}>{row.severity}</span></td></tr>)}</tbody></table></div>
        </Panel>
        <Panel title="System matrix · I − A" detail="Solve this linear system for gross output">
          <MatrixRead matrix={result.systemMatrix} order={result.departmentOrder} />
        </Panel>
        <Panel title="Demand vector · d" detail="External demand in department order">
          <div className="vector-list">{result.departmentOrder.map((department, i) => <div key={department}><span className="vector-index">d{i + 1}</span><span>{rows[i]?.name || department}</span><b>{number(result.demandVector[i])}</b></div>)}</div>
        </Panel>
      </div>
      <div className="analysis-toolbar optimization-bar"><div><strong>Constrained production optimisation</strong><small>Separate LP recommendation; does not replace the unconstrained matrix solution.</small></div><button className="button button-outline" onClick={optimise} disabled={loading}>{loading ? <LoaderCircle className="spin" size={15} /> : <ChartNoAxesCombined size={15} />}Optimise allocation</button></div>
      {result.optimisation && <Panel title="Optimised allocation" detail={result.optimisation.objective}><div className="table-wrap"><table className="data-table"><thead><tr><th>Department</th><th>Production plan</th><th>Capacity</th><th>Unmet demand</th><th>Utilisation</th></tr></thead><tbody>{result.optimisation.departmentOrder.map((id, i) => <tr key={id}><td>{rows[i]?.name || id}</td><td>{number(result.optimisation.productionVector[i])}</td><td>{number(result.optimisation.capacityVector[i])}</td><td>{number(result.optimisation.unmetDemandVector[i])}</td><td>{result.optimisation.resourceUtilisation[i] == null ? '—' : `${number(result.optimisation.resourceUtilisation[i])}%`}</td></tr>)}</tbody></table></div><div className="objective-note">Minimum objective value: <b>{number(result.optimisation.objectiveValue)}</b>. Inventory offsets material balance; shortages are explicitly penalised.</div></Panel>}
      {result.optimisation && <OptimizationInsight result={result.optimisation} demand={result.demandVector} inventory={rows.map((row) => row.usableInventory)} />}
    </> : <div className="analysis-empty"><div className="empty-icon"><Sigma size={24} /></div><h3>Ready to solve your production model</h3><p>The engine will use your saved dependency coefficients and period demand, and preserve a snapshot of every successful calculation.</p><button className="button button-primary" onClick={calculate} disabled={loading}>{loading ? <LoaderCircle className="spin" size={15} /> : <ArrowRight size={15} />}Run first calculation</button><div className="prereq-links"><NavLink to="/departments">Departments</NavLink><NavLink to="/matrix">Dependency matrix</NavLink><NavLink to="/demand">Demand planning</NavLink></div></div>}
    {historyItems.length > 0 && <Panel title="Calculation history" detail="Stored input snapshots allow runs to be reproduced"><div className="history-list">{historyItems.slice(0, 6).map((item) => <div className="history-row" key={item._id}><div className="history-index"><Activity size={15} /></div><div><strong>{item.departmentOrder.length} departments · saved model snapshot</strong><small>{new Date(item.createdAt).toLocaleString()}</small></div><div className="history-total">{number(item.productionVector.reduce((s, x) => s + x, 0))}<small>gross output</small></div><span className="status-pill status-complete"><Check size={12} />Saved</span></div>)}</div></Panel>}
  </Shell>;
}

function OptimizationInsight({ result, demand, inventory }) {
  const costs = result.objectiveFunction.productionCosts;
  return <Insight
    title="Linear programming allocation"
    equation={`min Σcᵢqᵢ + ${number(result.objectiveFunction.shortagePenalty)}Σuᵢ; (I−A)q+u≥d−s; 0≤q≤capacity; 0≤u≤d`}
    explanation="The optimiser minimises production cost plus a stated penalty for unmet external demand. It must satisfy the input-output material balance, respect each department's capacity, and cannot report more unmet demand than the external demand vector."
    variables={[[`qᵢ`, 'recommended production'], [`uᵢ`, 'unmet external demand'], [`cᵢ`, 'configured unit production cost'], ['λ', 'shortage penalty per unit']]}
    substitution={`c = [${costs.map(number).join(', ')}], d = [${demand.map(number).join(', ')}], capacity = [${result.capacityVector.map(number).join(', ')}], usable stock = [${inventory.map(number).join(', ')}]`}
  />;
}

function MathematicalExplorer() {
  const history = useRemote('/calculations');
  const config = useRemote('/dependencies', { departmentOrder: [], values: [] });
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
  return <Shell title="Mathematical model explorer" subtitle="Inspect the current workflow's actual model matrices, solution, and diagnostics step by step.">
    <Notice error={error || history.error || config.error || validationExamples.error} onRetry={() => { history.refresh(); config.refresh(); validationExamples.refresh(); }} />
    <Insight title="Model construction and solution" equation="A → I → (I − A) → d → x, where x = solve(I − A, d)" explanation="The matrix convention is fixed: row i supplies a coefficient consumed by column j. The active workflow's input matrix and external demand are sent to the JavaScript serverless solver; the saved calculation snapshot can be reproduced from the displayed inputs." variables={[[`A`, 'input coefficient matrix'], [`I`, 'identity matrix, same dimension as A'], [`I − A`, 'system matrix'], [`d`, 'final external demand vector'], [`x`, 'gross production activity vector']]} substitution={result ? `${result.modelName || 'Selected workflow'} · ${result.period}` : undefined} />
    <div className="analysis-toolbar"><div><span className="status-pill model-status"><span />LIVE WORKFLOW</span><small>{config.data.departmentOrder?.length || 0} departments · selected workflow order</small></div><div className="toolbar-actions"><input className="period-inline" type="month" aria-label="Explorer calculation period" value={period} onChange={(event) => setPeriod(event.target.value)} /><button className="button button-primary" onClick={runCurrent} disabled={running}>{running ? <LoaderCircle className="spin" size={15} /> : <Sigma size={15} />}Calculate live model</button></div></div>
    {result ? <>
      <div className="dashboard-grid explorer-matrices">
        <Panel title="A · Input coefficients" detail="A[i][j] = input from i per output unit j"><MatrixRead matrix={result.inputMatrix} order={result.departmentOrder} /></Panel>
        <Panel title="I · Identity matrix" detail="One on the diagonal; zero elsewhere"><MatrixRead matrix={result.identityMatrix || result.systemMatrix.map((row, i) => row.map((_, j) => i === j ? 1 : 0))} order={result.departmentOrder} /></Panel>
        <Panel title="I − A · System matrix" detail="The matrix actually solved"><MatrixRead matrix={result.systemMatrix} order={result.departmentOrder} /></Panel>
        <Panel title="d · Final demand vector" detail={`External demand · ${result.period}`}><div className="vector-list">{result.departmentOrder.map((id, i) => <div key={id}><span className="vector-index">d{i + 1}</span><span>{id}</span><b>{number(result.demandVector[i])}</b></div>)}</div></Panel>
        <Panel title="x · Gross production solution" detail="Unconstrained Leontief activity requirements"><div className="vector-list">{result.departmentOrder.map((id, i) => <div key={id}><span className="vector-index">x{i + 1}</span><span>{id}</span><b>{number(result.productionVector[i])}</b></div>)}</div><div className="objective-note">Step: <code>{`x = Ax + d = [${(result.intermediateProduction || []).map(number).join(', ')}]ᵀ + [${result.demandVector.map(number).join(', ')}]ᵀ`}</code></div></Panel>
        <Panel title="Numerical diagnostics" detail="Solver validation and productivity diagnostic"><div className="health-list"><HealthRow label="Spectral radius ρ(A)" value={number(result.diagnostics.spectralRadius)} ok={result.diagnostics.isProductive} /><HealthRow label="Productivity sufficient test" value={result.diagnostics.isProductive ? 'ρ(A) < 1' : 'Review ρ(A)'} ok={result.diagnostics.isProductive} /><HealthRow label="Pivot-ratio conditioning estimate" value={number(result.diagnostics.conditionNumber)} ok={!result.diagnostics.isIllConditioned} /><HealthRow label="Residual infinity norm" value={result.diagnostics.residualNorm?.toExponential(2) || '—'} ok={result.diagnostics.residualNorm < 1e-8} /></div></Panel>
      </div>
    </> : <ChartEmpty message="Run the selected production model to inspect its actual matrices and vector solution." />}
    <Panel title="Worked educational example" detail="Illustrative three-department example · separate from the Aurelia company data">
      <div className="educational-example"><div><code>A = [[0, 2, 0.1], [0, 0, 1], [0, 0, 0]]</code><code>d = [0, 0, 100]</code></div><button className="button button-quiet" onClick={runExample}><Sigma size={15} />Solve worked example</button></div>
      {example && <div className="example-result"><span>Calculated x</span><b>[{example.productionVector.map(number).join(', ')}]</b><span>ρ(A) = {number(example.diagnostics.spectralRadius)} · numerical result returned by serverless solver</span></div>}
    </Panel>
    <Panel title="Model validation examples" detail="Send deliberately invalid models to the live solver and inspect its validation response">
      <div className="validation-examples">{validationExamples.data.map((item) => <div className="validation-example" key={item.id}><div><b>{item.name}</b><small>{item.description}</small>{validationResults[item.id]?.error && <span className="inline-message">{validationResults[item.id].error}</span>}</div><button className="button button-quiet" disabled={validationResults[item.id]?.pending} onClick={() => runValidationExample(item)}>{validationResults[item.id]?.pending ? 'Checking…' : 'Test validation'}</button></div>)}</div>
    </Panel>
  </Shell>;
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
    <Insight title="Capacity utilisation" equation="Utilisation = net production required ÷ available production capacity × 100%" explanation="Usable inventory is on-hand stock minus reserved quantities. It offsets the department's gross requirement to estimate additional production; capacity alerts compare that net requirement with configured production capacity." variables={[[`Uᵢ`, 'utilisation for department i'], ['Usable stock', 'on-hand inventory less reserved stock'], ['Capacity', 'maximum production over the planning period']]} substitution={latest ? 'Values below are calculated from the most recent saved production run.' : undefined} />
    <div className="stat-grid inventory-stats"><StatCard label="Departments tracked" value={departments.data.filter((item) => item.active).length} note="Active production activities" icon={Factory} /><StatCard label="Exceeding capacity" value={bottlenecks.length} note="From latest calculation" icon={AlertTriangle} alert={bottlenecks.length > 0} /><StatCard label="Inventory gaps" value={capacity.data?.items?.filter((row) => row.usableInventory < row.grossRequirement).length ?? '—'} note="Gross need exceeds usable stock" icon={Boxes} /><StatCard label="Latest model run" value={latest ? new Date(latest.createdAt).toLocaleDateString() : '—'} note={capacity.data?.period ? `Period ${capacity.data.period}` : 'No saved run'} icon={Activity} /></div>
    {bottlenecks.length > 0 && <div className="notice warning-notice"><AlertTriangle size={16} /><span><b>{bottlenecks.length} capacity bottleneck{bottlenecks.length > 1 ? 's' : ''} detected:</b> {bottlenecks.map((row) => `${row.name} (${number(row.utilisation)}% utilised)`).join(', ')}.</span></div>}
    {message && <div className="notice success-notice"><Check size={15} />{message}</div>}
    <div className="dashboard-grid">
      <Panel title="Capacity load by department" detail="Net production requirement versus configured capacity" className="span-two">
        {capacity.data ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}><CartesianGrid stroke="#ffffff12" vertical={false} /><XAxis dataKey="name" tick={{ fill: '#9eb2b9', fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: '#738c95', fontSize: 10 }} axisLine={false} tickLine={false} /><Tooltip contentStyle={tooltipStyle} /><Bar dataKey="Required" fill="#d4b680" radius={[4, 4, 0, 0]} /><Bar dataKey="Capacity" fill="#365965" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div> : <ChartEmpty message="Run a production calculation to compare actual requirements with capacity." />}
      </Panel>
      <Panel title="Operational interpretation" detail="Gross model requirement and inventory are distinct">
        <div className="interpretation"><div><span className="interpretation-dot amber" /><span><b>Gross requirement</b><small>Full output needed by the input-output model.</small></span></div><div><span className="interpretation-dot teal" /><span><b>Usable inventory</b><small>Stock available after reserved quantities.</small></span></div><div><span className="interpretation-dot blue" /><span><b>Net production</b><small>Gross need less usable inventory, floored at zero.</small></span></div><p>Inventory adjustments are an operational estimate; the unconstrained input-output solution is retained unchanged for mathematical transparency.</p></div>
      </Panel>
      <Panel title="Stock and capacity register" detail="Adjust stock values; update department capacity in the department model" className="span-two">
        {departments.data.filter((item) => item.active).length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Department</th><th>On-hand</th><th>Reserved</th><th>Usable</th><th>Gross need</th><th>Net production</th><th>Capacity</th><th>Utilisation</th><th>Severity</th></tr></thead><tbody>{departments.data.filter((item) => item.active).map((department) => { const row = analysis.get(department._id); return <tr key={department._id}><td><b>{department.name}</b></td><td><input key={`${department._id}-${department.inventory}`} className="inline-number" type="number" min="0" step="any" defaultValue={department.inventory} onBlur={(e) => Number(e.target.value) !== department.inventory && updateStock(department, 'inventory', e.target.value)} /></td><td><input key={`${department._id}-${department.reserved}`} className="inline-number" type="number" min="0" max={department.inventory} step="any" defaultValue={department.reserved} onBlur={(e) => Number(e.target.value) !== department.reserved && updateStock(department, 'reserved', e.target.value)} /></td><td>{number(Math.max(0, department.inventory - department.reserved))}</td><td>{row ? number(row.grossRequirement) : '—'}</td><td>{row ? number(row.netProduction) : '—'}</td><td>{number(department.capacity)}</td><td>{row ? <span className={`utilization ${row.status}`}>{row.utilisation === null ? '∞' : `${number(row.utilisation)}%`}</span> : '—'}</td><td>{row ? <span className={`risk-label ${row.severity}`}>{row.severity}</span> : '—'}</td></tr>; })}</tbody></table></div> : <ChartEmpty message="Add departments to manage their stock and production capacity." />}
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
      if (coefficient > 0) output.push({ id: `${supplier}-${consumer}`, source: supplier, target: consumer, label: number(coefficient), animated: false, style: { stroke: '#83c5be', strokeWidth: Math.min(4, 1 + coefficient) }, labelStyle: { fill: '#d9e7e7', fontSize: 11 }, labelBgStyle: { fill: '#16323a' }, markerEnd: { type: 'arrowclosed', color: '#83c5be' } });
    }));
    return output;
  }, [config.data]);
  return <Shell title="Dependency network" subtitle="Explore the directional input relationships represented by the saved coefficient matrix.">
    <Notice error={departments.error || config.error} onRetry={() => { departments.refresh(); config.refresh(); }} />
    <Insight title="Material flow direction" equation="Aᵢⱼ > 0  ⇒  department i → department j" explanation="An arrow points from the supplying department in a matrix row to the consuming department in a matrix column. The edge label is the coefficient: input units per output unit." variables={[[`Aᵢⱼ`, 'edge coefficient from supplier i to consumer j'], ['Arrow', 'input supplier → dependent output']]} />
    <Panel title="Interdepartmental flow map" detail={`${nodes.length} active departments · ${edges.length} non-zero dependencies`}>
      {nodes.length ? <div className="flow-container"><ReactFlow nodes={nodes} edges={edges} fitView fitViewOptions={{ padding: 0.2 }} nodesDraggable={false} nodesConnectable={false} elementsSelectable={false}><Background color="#ffffff10" gap={24} /><Controls /></ReactFlow>{!edges.length && <div className="flow-empty">No non-zero dependencies yet. Add coefficients in the <NavLink to="/matrix">dependency matrix</NavLink>.</div>}</div> : <EmptyState title="No departments to map" body="Add active departments and define a dependency matrix to visualise the production network." to="/departments" label="Add departments" />}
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
  return <Shell title="Scenario simulation" subtitle="Adjust an independent copy of demand, dependencies, capacity and inventory. Baseline inputs remain unchanged.">
    <Notice error={error || departments.error || config.error || demands.error || savedScenarios.error} onRetry={() => { departments.refresh(); config.refresh(); demands.refresh(); savedScenarios.refresh(); }} />
    <Insight title="Sensitivity analysis" equation="x₀ = solve(I − A₀, d₀)   ·   x₁ = solve(I − A₁, d₁)" explanation="Each scenario stores its own matrix, demand and operational snapshots. Compare the resulting requirements to understand how changed assumptions affect the production plan." variables={[[`d₀, d₁`, 'baseline and scenario demand vectors'], ['A₀, A₁', 'baseline and scenario dependency matrices'], ['x₀, x₁', 'corresponding gross production requirements']]} substitution={scenario ? `${scenario.name}: ${JSON.stringify(scenario.calculation.productionVector)}` : undefined} />
    <div className="scenario-layout">
      <div className="stacked-panels">
        <Panel title="Saved scenarios" detail={`${savedScenarios.data.length} independent snapshots`}>
          {savedScenarios.data.length ? <div className="scenario-list">{savedScenarios.data.map((item) => <div className={`scenario-item ${scenario?._id === item._id ? 'selected' : ''}`} key={item._id}><button className="scenario-select" onClick={() => setScenario(item)}><span className="scenario-badge"><Activity size={15} /></span><span><b>{item.name}</b><small>{new Date(item.createdAt).toLocaleString()}</small></span><ChevronRight size={15} /></button><button className="icon-button" title="Duplicate scenario" onClick={() => duplicate(item)}><Copy size={14} /></button><button className="icon-button" title="Rename scenario" onClick={() => rename(item)}><Pencil size={14} /></button><button className="icon-button danger-icon" title="Delete scenario" onClick={() => remove(item._id)}><Trash2 size={14} /></button></div>)}</div> : <ChartEmpty message="Your saved scenarios will be listed here." />}
        </Panel>
        {scenario && <Panel title="Scenario summary" detail={scenario.name}><div className="scenario-metrics"><div><small>BASELINE LP SHORTAGE</small><b>{number(scenario.baselineOptimisation.unmetDemandVector.reduce((sum, value) => sum + value, 0))}</b></div><div><small>SCENARIO LP SHORTAGE</small><b>{number(scenario.optimisation.unmetDemandVector.reduce((sum, value) => sum + value, 0))}</b></div><div><small>BASELINE OBJECTIVE</small><b>{number(scenario.baselineOptimisation.objectiveValue)}</b></div><div><small>SCENARIO OBJECTIVE</small><b>{number(scenario.optimisation.objectiveValue)}</b></div></div><button className="button button-quiet full-width" onClick={exportComparison}><Download size={15} />Export comparison CSV</button></Panel>}
      </div>
      <Panel title="Create a what-if scenario" detail="Editable scenario assumptions; no changes are applied to the baseline">
        {order.length ? <form className="scenario-form" onSubmit={saveScenario}>
          <Field label="Scenario name"><input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Demand surge — Q4" /></Field>
          <Field label="Planning period"><input required type="month" value={period} onChange={(e) => setPeriod(e.target.value)} /></Field>
          <div className="scenario-table-wrap"><table className="data-table scenario-table"><thead><tr><th>Department</th><th>Demand</th><th>Capacity</th><th>Usable stock</th></tr></thead><tbody>{order.map((id, i) => <tr key={id}><td>{byId.get(id)?.name || id}</td><td><input aria-label={`${byId.get(id)?.name} scenario demand`} type="number" min="0" step="any" value={demand[i] ?? 0} onChange={(e) => setVector(setDemand, i, e.target.value)} /></td><td><input aria-label={`${byId.get(id)?.name} scenario capacity`} type="number" min="0" step="any" value={caps[i] ?? 0} onChange={(e) => setVector(setCaps, i, e.target.value)} /></td><td><input aria-label={`${byId.get(id)?.name} scenario stock`} type="number" min="0" step="any" value={stock[i] ?? 0} onChange={(e) => setVector(setStock, i, e.target.value)} /></td></tr>)}</tbody></table></div>
          <h3 className="subsection-title">Scenario coefficient matrix <small>Rows = supplying input; columns = output</small></h3>
          <div className="matrix-scroll"><table className="matrix-table scenario-matrix"><thead><tr><th />{order.map((id) => <th key={id}>{byId.get(id)?.code}</th>)}</tr></thead><tbody>{order.map((id, i) => <tr key={id}><th>{byId.get(id)?.code}</th>{order.map((columnId, j) => <td key={columnId}><input aria-label={`${byId.get(id)?.name} scenario input for ${byId.get(columnId)?.name}`} type="number" min="0" step="any" value={matrix[i]?.[j] ?? 0} onChange={(e) => setCoefficient(i, j, e.target.value)} /></td>)}</tr>)}</tbody></table></div>
          <div className="scenario-form-footer"><span>Demand vector total <b>{number(totalDemand)}</b></span><div><button className="button button-quiet" type="button" onClick={restoreBaseline}>Restore baseline</button><button className="button button-primary" disabled={saving}>{saving ? <LoaderCircle className="spin" size={15} /> : <Plus size={15} />}Simulate & save</button></div></div>
        </form> : <EmptyState title="Configure a baseline model first" body="A scenario needs an existing department order and saved dependency matrix." to="/matrix" label="Open dependency matrix" />}
      </Panel>
    </div>
    {scenario && <Panel title="Baseline versus scenario" detail="Gross department production requirement comparison">
      {!baseline && <div className="notice warning-notice"><AlertTriangle size={15} /><span>The active department set has changed since this scenario was created. Historical scenario results remain available, but the current baseline is not directly comparable.</span></div>}
      {compareData.length ? <div className="chart-wrap scenario-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={compareData} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}><CartesianGrid stroke="#ffffff12" vertical={false} /><XAxis dataKey="name" tick={{ fill: '#9eb2b9', fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: '#738c95', fontSize: 10 }} axisLine={false} tickLine={false} /><Tooltip contentStyle={tooltipStyle} /><Bar dataKey="Baseline" fill="#436772" radius={[4, 4, 0, 0]} /><Bar dataKey="Scenario" fill="#83c5be" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div> : <ChartEmpty message="No comparable departments in this scenario." />}
      {scenarioRows.length > 0 && <div className="table-wrap"><table className="data-table"><thead><tr><th>Department</th><th>Baseline utilisation</th><th>Scenario utilisation</th><th>Baseline bottleneck</th><th>Scenario bottleneck</th><th>Baseline LP plan</th><th>Scenario LP plan</th><th>Baseline unmet</th><th>Scenario unmet</th></tr></thead><tbody>{scenarioRows.map((row) => <tr key={row.id}><td><b>{row.name}</b></td><td>{row.baseline?.utilisation == null ? '∞' : `${number(row.baseline.utilisation)}%`}</td><td>{row.modified?.utilisation == null ? '∞' : `${number(row.modified.utilisation)}%`}</td><td><span className={`risk-label ${row.baseline?.severity || 'normal'}`}>{row.baseline?.severity || '—'}</span></td><td><span className={`risk-label ${row.modified?.severity || 'normal'}`}>{row.modified?.severity || '—'}</span></td><td>{number(row.baselineProduction)}</td><td>{number(row.scenarioProduction)}</td><td>{number(row.baselineUnmet)}</td><td>{number(row.scenarioUnmet)}</td></tr>)}</tbody></table></div>}
      {scenario.optimisation && <div className="objective-note">Stored baseline and scenario LPs use their independent capacity and inventory inputs; their outputs do not alter the gross matrix solutions above.</div>}
    </Panel>}
    {scenario?.optimisation && <OptimizationInsight result={scenario.optimisation} demand={scenario.demandVector} inventory={scenario.inventory} />}
  </Shell>;
}

export function WorkspaceProvider({ children }) {
  const [modelId, setModelId] = useState(getActiveModelId);
  const switchModel = async (activeModelId) => {
    await api.post('/workspace', { activeModelId });
    setModelId(activeModelId);
  };
  const resetDemo = async () => {
    await api.post('/dataset/reset');
    setModelId(getActiveModelId());
  };
  return <WorkspaceContext.Provider value={{ modelId, switchModel, resetDemo }}>{children}</WorkspaceContext.Provider>;
}

function ApplicationRoutes() {
  const { modelId } = useWorkspace();
  return <Routes key={modelId}>
    <Route path="/" element={<Dashboard />} />
    <Route path="/departments" element={<DepartmentPage />} />
    <Route path="/matrix" element={<MatrixPage />} />
    <Route path="/demand" element={<DemandPage />} />
    <Route path="/analysis" element={<AnalysisPage />} />
    <Route path="/explorer" element={<MathematicalExplorer />} />
    <Route path="/inventory" element={<InventoryPage />} />
    <Route path="/network" element={<NetworkPage />} />
    <Route path="/scenarios" element={<ScenariosPage />} />
    <Route path="*" element={<Dashboard />} />
  </Routes>;
}

export default function App() {
  return <WorkspaceProvider><ApplicationRoutes /></WorkspaceProvider>;
}
