import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, NavLink, Route, Routes, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  CalendarDays,
  CircleEllipsis,
  Download,
  Eye,
  EyeOff,
  FlaskConical,
  Fuel,
  History as HistoryIcon,
  LayoutDashboard,
  Leaf,
  LogOut,
  ShoppingBasket,
  Sprout,
  Tractor,
  UserRound,
  Users,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import api from './api'
import vkAgriHero from './assets/vk-agri-hero.jpg'
import './App.css'

const KALAPAI_OPTIONS = ['Rotavator', '9 Kalapai', '5 Kalapai', 'Par Kalapai']
const OTHER_EXPENSE_CATEGORIES = ['Transportation', 'Food', 'Vehicle Maintenance', 'Other']
const PESTICIDE_SUGGESTIONS = [
  'Neem Oil',
  'Imidacloprid',
  'Chlorpyrifos',
  'Mancozeb',
  'Carbendazim',
  'Organic Bio-Spray',
]
const PIE_COLORS = ['#f59e0b', '#3b82f6', '#14b8a6', '#84cc16', '#d97706', '#a855f7']

const localIso = (d = new Date()) => {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
const today = () => localIso(new Date())
const rupees = (n) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(n || 0))

const formatExpenseDetail = (r) => {
  if (r.category === 'Worker' && r.worker_count) {
    return `${r.worker_count} worker${Number(r.worker_count) === 1 ? '' : 's'}`
  }
  if (r.category === 'Pesticide' && r.pesticide_type) {
    return r.pesticide_type
  }
  if (r.category === 'Tractor' && r.kalapai_type) {
    return r.kalapai_type
  }
  return r.description || '-'
}

const Protected = ({ children }) =>
  localStorage.getItem('agriledger_token') ? children : <Navigate to="/login" replace />

function AuthPage({ mode }) {
  const [form, setForm] = useState({
    full_name: '',
    mobile_number: '',
    username: '',
    password: '',
    confirm_password: '',
  })
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (mode === 'register') {
      if (form.full_name.trim().length < 2)
        return setError('Full name must contain at least 2 characters')
      if (!/^\d{10}$/.test(form.mobile_number.trim()))
        return setError('Mobile number must contain exactly 10 digits')
      if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(form.username.trim()))
        return setError(
          'Username must be 3-30 characters and use only letters, numbers, dots, hyphens or underscores'
        )
      if (form.password.length < 6)
        return setError('Password must contain at least 6 characters')
      if (form.password !== form.confirm_password) return setError('Passwords do not match')
    }
    try {
      if (mode === 'register') await api.post('/auth/register', form)
      const { data } = await api.post('/auth/login', {
        username: form.username,
        password: form.password,
      })
      localStorage.setItem('agriledger_token', data.token)
      localStorage.setItem('agriledger_user', JSON.stringify(data.user))
      navigate('/')
    } catch (x) {
      setError(x.response?.data?.message || 'Unable to continue')
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-brand" style={{ backgroundImage: `url(${vkAgriHero})` }}>
        <div className="auth-brand-inner">
          <div className="auth-pill">
            <Sprout size={16} />
            <span>Farmer&apos;s Daily Companion</span>
          </div>
          <h1>VK Agri Friend</h1>
          <p>
            Track daily vegetable sales, petrol, supermarket, worker wages, pesticide sprays, and
            tractor kalapai expenses with crystal-clear PDF &amp; Excel reports.
          </p>
          <div className="auth-highlights">
            <span>Vegetable Sales</span>
            <span>Workers &amp; Pesticides</span>
            <span>Tractor Kalapai Logs</span>
            <span>1-Click PDF &amp; Excel</span>
          </div>
        </div>
      </section>

      <div className="auth-panel-wrap">
        <form className="auth-card" onSubmit={submit}>
          <div className="auth-card-head">
            <div className="brand-mark small" style={{ background: '#e6f4eb', color: '#1b6b3e' }}>
              <Leaf />
            </div>
            <div>
              <span>VK Agri Friend</span>
              <h2>{mode === 'login' ? 'Welcome back, Farmer' : 'Create farmer account'}</h2>
            </div>
          </div>

          {error && <div className="alert">{error}</div>}

          {mode === 'register' && (
            <>
              <label>
                Full Name
                <input
                  required
                  placeholder="Enter your full name"
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                />
              </label>
              <label>
                Mobile Number
                <input
                  required
                  inputMode="tel"
                  placeholder="10-digit mobile number"
                  value={form.mobile_number}
                  onChange={(e) => setForm({ ...form, mobile_number: e.target.value })}
                />
              </label>
            </>
          )}

          <label>
            Username
            <input
              required
              placeholder="Enter username"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
            />
          </label>

          <label>
            Password
            <div className="password-field">
              <input
                required
                placeholder="Enter password"
                type={showPassword ? 'text' : 'password'}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
              >
                {showPassword ? <EyeOff /> : <Eye />}
              </button>
            </div>
          </label>

          {mode === 'register' && (
            <label>
              Confirm Password
              <div className="password-field">
                <input
                  required
                  placeholder="Re-enter password"
                  type={showConfirm ? 'text' : 'password'}
                  value={form.confirm_password}
                  onChange={(e) => setForm({ ...form, confirm_password: e.target.value })}
                />
                <button
                  type="button"
                  aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                  onClick={() => setShowConfirm((v) => !v)}
                >
                  {showConfirm ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </label>
          )}

          <button className="primary" type="submit">
            {mode === 'login' ? 'Login to VK Agri Friend' : 'Register'}
          </button>

          <button
            type="button"
            className="link-button"
            onClick={() => navigate(mode === 'login' ? '/register' : '/login')}
          >
            {mode === 'login' ? 'New farmer? Create account' : 'Already registered? Login'}
          </button>
        </form>
      </div>
    </main>
  )
}

function Layout() {
  const navigate = useNavigate()
  const user = JSON.parse(localStorage.getItem('agriledger_user') || '{}')
  const items = [
    ['/', 'Dashboard', LayoutDashboard],
    ['/sales', 'Add Vegetable Sales', Leaf],
    ['/petrol', 'Petrol Expenses', Fuel],
    ['/supermarket', 'Supermarket Expenses', ShoppingBasket],
    ['/workers', 'Worker Expenses', Users],
    ['/pesticides', 'Pesticide Expenses', FlaskConical],
    ['/tractor', 'Tractor Expenses', Tractor],
    ['/other', 'Other Expenses', CircleEllipsis],
    ['/daily', 'Daily Report', CalendarDays],
    ['/history', 'Transaction History', HistoryIcon],
    ['/analytics', 'Graph & Analytics', BarChart3],
    ['/downloads', 'Download Reports', Download],
    ['/profile', 'Profile', UserRound],
  ]

  const logout = () => {
    localStorage.clear()
    navigate('/login')
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="side-brand">
          <div className="brand-mark small">
            <Sprout />
          </div>
          <span>VK Agri Friend</span>
        </div>
        <nav>
          {items.map(([to, label, Icon]) => (
            <NavLink key={to} to={to} end={to === '/'}>
              <Icon />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <button className="logout" onClick={logout}>
          <LogOut />
          <span>Logout</span>
        </button>
      </aside>

      <div className="main-area">
        <header>
          <span className="header-brand-tag">
            <Sprout size={15} />
            VK Agri Friend
          </span>
          <div className="header-user">
            <div>
              <p>Namaste,</p>
              <strong>{user.full_name || 'Farmer'}</strong>
            </div>
            <button className="avatar" onClick={() => navigate('/profile')}>
              {(user.full_name || 'F')[0]}
            </button>
            <button className="mobile-logout" onClick={logout} title="Logout">
              <LogOut size={15} />
              <span>Logout</span>
            </button>
          </div>
        </header>
        <main className="content">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/sales" element={<Sales />} />
            <Route path="/petrol" element={<ExpensePage key="Petrol" category="Petrol" />} />
            <Route
              path="/supermarket"
              element={<ExpensePage key="Supermarket" category="Supermarket" />}
            />
            <Route path="/workers" element={<ExpensePage key="Worker" category="Worker" />} />
            <Route
              path="/pesticides"
              element={<ExpensePage key="Pesticide" category="Pesticide" />}
            />
            <Route path="/tractor" element={<ExpensePage key="Tractor" category="Tractor" />} />
            <Route path="/other" element={<ExpensePage key="Other" category="Other" />} />
            <Route path="/daily" element={<DailyReport />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/downloads" element={<Downloads />} />
            <Route path="/profile" element={<Profile />} />
          </Routes>
        </main>
      </div>
    </div>
  )
}

function PageTitle({ title, subtitle }) {
  return (
    <div className="page-heading">
      <div>
        <p>{subtitle}</p>
        <h1>{title}</h1>
      </div>
    </div>
  )
}

function Panel({ title, children, action }) {
  return (
    <section className="panel">
      <div className="panel-title">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

function Table({ headers, rows }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length ? (
            rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (
                  <td key={j}>{c}</td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={headers.length} className="empty">
                No records found
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

function Dashboard() {
  const [data, setData] = useState({
    sales: 0,
    petrol: 0,
    supermarket: 0,
    worker: 0,
    pesticide: 0,
    tractor: 0,
    other: 0,
    expenses: 0,
    remaining: 0,
  })
  const [sales, setSales] = useState([])
  const [expenses, setExpenses] = useState([])
  const [filter, setFilter] = useState('All Time')

  useEffect(() => {
    load()
  }, [filter])

  async function load() {
    let start, end
    const d = new Date()
    if (filter === 'Today') start = end = localIso(d)
    if (filter === 'Yesterday') {
      d.setDate(d.getDate() - 1)
      start = end = localIso(d)
    }
    if (filter === 'This Month') start = localIso(new Date(d.getFullYear(), d.getMonth(), 1))
    if (filter === 'This Year') start = localIso(new Date(d.getFullYear(), 0, 1))
    const q = start ? `?start=${start}&end=${end || localIso(new Date())}` : ''
    try {
      const [o, s, e] = await Promise.all([
        api.get(`/reports/overall${q}`),
        api.get(`/sales${q}`),
        api.get(`/expenses${q}`),
      ])
      setData(o.data)
      setSales(s.data.slice(0, 6))
      setExpenses(e.data.slice(0, 6))
    } catch {}
  }

  const cards = [
    ['Total Vegetable Sales', data.sales, 'green'],
    ['Petrol Expenses', data.petrol, 'orange'],
    ['Supermarket Expenses', data.supermarket, 'blue'],
    ['Worker Expenses', data.worker, 'teal'],
    ['Pesticide Expenses', data.pesticide, 'lime'],
    ['Tractor Expenses', data.tractor, 'amber'],
    ['Other Expenses', data.other, 'purple'],
    ['Total Expenses', data.expenses, 'red'],
    ['Overall Remaining', data.remaining, 'dark'],
  ]

  return (
    <>
      <div className="page-heading">
        <div>
          <p>VK Agri Friend Financial Overview</p>
          <h1>Dashboard</h1>
        </div>
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          {['All Time', 'Today', 'Yesterday', 'This Month', 'This Year'].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>

      <section className="cards">
        {cards.map(([name, value, color]) => (
          <div className="stat-card" key={name}>
            <span className={`stat-dot ${color}`} />
            <p>{name}</p>
            <strong>{rupees(value)}</strong>
          </div>
        ))}
      </section>

      <section className="grid-two">
        <Panel title="Recent Vegetable Sales">
          <Table
            headers={['Date', 'Vegetable', 'Amount']}
            rows={sales.map((r) => [
              r.sale_date?.slice(0, 10),
              r.vegetable_name,
              rupees(r.selling_amount),
            ])}
          />
        </Panel>
        <Panel title="Recent Expenses">
          <Table
            headers={['Date', 'Category', 'Details', 'Amount']}
            rows={expenses.map((r) => [
              r.expense_date?.slice(0, 10),
              r.category,
              formatExpenseDetail(r),
              rupees(r.amount),
            ])}
          />
        </Panel>
      </section>
    </>
  )
}

function Sales() {
  const [vegetables, setVegetables] = useState([])
  const [records, setRecords] = useState([])
  const [custom, setCustom] = useState('')
  const [feedback, setFeedback] = useState({ type: '', text: '' })
  const [form, setForm] = useState({
    vegetable_id: '',
    sale_date: today(),
    selling_amount: '',
    quantity_kg: '',
    notes: '',
  })

  const load = async () => {
    const [v, r] = await Promise.all([api.get('/vegetables'), api.get('/sales')])
    setVegetables(v.data)
    setRecords(r.data)
  }

  useEffect(() => {
    load()
  }, [])

  const addCustom = async () => {
    if (!custom.trim()) return
    try {
      const { data } = await api.post('/vegetables', { vegetable_name: custom.trim() })
      setVegetables((v) => [...v, data])
      setForm((f) => ({ ...f, vegetable_id: data.id }))
      setCustom('')
      setFeedback({ type: 'success', text: `Added vegetable "${data.vegetable_name}"` })
    } catch (x) {
      setFeedback({ type: 'alert', text: x.response?.data?.message || 'Could not add vegetable' })
    }
  }

  const submit = async (e) => {
    e.preventDefault()
    setFeedback({ type: '', text: '' })
    try {
      await api.post('/sales', form)
      setFeedback({ type: 'success', text: 'Vegetable sale saved successfully' })
      setForm((f) => ({ ...f, selling_amount: '', quantity_kg: '', notes: '' }))
      load()
    } catch (x) {
      setFeedback({ type: 'alert', text: x.response?.data?.message || 'Could not save' })
    }
  }

  const remove = async (id) => {
    if (confirm('Delete this sale?')) {
      await api.delete(`/sales/${id}`)
      load()
    }
  }

  return (
    <>
      <PageTitle title="Add Vegetable Sales" subtitle="Record a market sale" />
      <section className="form-layout">
        <form className="panel form-card" onSubmit={submit}>
          <div className="field-row">
            <label>
              Date
              <input
                type="date"
                required
                value={form.sale_date}
                onChange={(e) => setForm({ ...form, sale_date: e.target.value })}
              />
            </label>
            <label>
              Vegetable
              <select
                required
                value={form.vegetable_id}
                onChange={(e) => setForm({ ...form, vegetable_id: e.target.value })}
              >
                <option value="">Select vegetable</option>
                {vegetables.map((v) => (
                  <option value={v.id} key={v.id}>
                    {v.vegetable_name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Custom vegetable (optional)
            <div className="inline-field">
              <input
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                placeholder="e.g. Cucumber"
              />
              <button type="button" onClick={addCustom}>
                Add
              </button>
            </div>
          </label>
          <div className="field-row">
            <label>
              Selling Amount (₹)
              <input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                required
                value={form.selling_amount}
                onChange={(e) => setForm({ ...form, selling_amount: e.target.value })}
              />
            </label>
            <label>
              Quantity (kg)
              <input
                type="number"
                min="0"
                step="0.001"
                inputMode="decimal"
                value={form.quantity_kg}
                onChange={(e) => setForm({ ...form, quantity_kg: e.target.value })}
              />
            </label>
          </div>
          <label>
            Notes
            <textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </label>
          {feedback.text && <div className={feedback.type}>{feedback.text}</div>}
          <button className="primary">Save Sale</button>
        </form>

        <Panel title="Saved Sales">
          <Table
            headers={['Date', 'Vegetable', 'Qty (kg)', 'Amount', '']}
            rows={records.map((r) => [
              r.sale_date?.slice(0, 10),
              r.vegetable_name,
              r.quantity_kg || '-',
              rupees(r.selling_amount),
              <button className="delete" onClick={() => remove(r.id)}>
                Delete
              </button>,
            ])}
          />
        </Panel>
      </section>
    </>
  )
}

const buildEmptyExpenseForm = (category) => ({
  expense_date: today(),
  category: category === 'Other' ? 'Transportation' : category,
  amount: '',
  worker_count: '',
  pesticide_type: '',
  kalapai_type: 'Rotavator',
  description: '',
})

const EXPENSE_META = {
  Petrol: { title: 'Petrol Expenses', subtitle: 'Record fuel spending' },
  Supermarket: { title: 'Supermarket Expenses', subtitle: 'Record supermarket & grocery spending' },
  Worker: {
    title: 'Worker Expenses',
    subtitle: 'Track daily harvest & farm worker count and wages',
  },
  Pesticide: {
    title: 'Pesticide Expenses',
    subtitle: 'Track pesticide type and spending per application',
  },
  Tractor: {
    title: 'Tractor Expenses',
    subtitle: 'Record tractor ploughing by kalapai implement type',
  },
  Other: { title: 'Other Expenses', subtitle: 'Record transport, food & maintenance spending' },
}

function ExpensePage({ category }) {
  const [records, setRecords] = useState([])
  const [feedback, setFeedback] = useState({ type: '', text: '' })
  const [form, setForm] = useState(() => buildEmptyExpenseForm(category))

  const load = async () => {
    const { data } = await api.get(`/expenses?category=${encodeURIComponent(category)}`)
    setRecords(data)
  }

  useEffect(() => {
    setForm(buildEmptyExpenseForm(category))
    setFeedback({ type: '', text: '' })
    load()
  }, [category])

  const submit = async (e) => {
    e.preventDefault()
    setFeedback({ type: '', text: '' })
    // Always enforce the current route's category so fixed pages never mismatch
    const submitCategory = category === 'Other' ? form.category : category
    const payload = {
      expense_date: form.expense_date,
      category: submitCategory,
      amount: form.amount,
      description: form.description,
    }
    if (submitCategory === 'Worker') {
      payload.worker_count = Number(form.worker_count)
    } else if (submitCategory === 'Pesticide') {
      payload.pesticide_type = form.pesticide_type
    } else if (submitCategory === 'Tractor') {
      payload.kalapai_type = form.kalapai_type
    }

    try {
      await api.post('/expenses', payload)
      setFeedback({
        type: 'success',
        text: `${submitCategory} expense saved successfully`,
      })
      setForm((f) => ({
        ...buildEmptyExpenseForm(category),
        expense_date: f.expense_date,
        category: submitCategory,
      }))
      load()
    } catch (x) {
      setFeedback({ type: 'alert', text: x.response?.data?.message || 'Could not save' })
    }
  }

  const remove = async (id) => {
    if (confirm('Delete this expense?')) {
      await api.delete(`/expenses/${id}`)
      load()
    }
  }

  const meta = EXPENSE_META[category] || EXPENSE_META.Other

  const tableHeaders =
    category === 'Worker'
      ? ['Date', 'Workers', 'Amount', 'Notes', '']
      : category === 'Pesticide'
        ? ['Date', 'Pesticide Kind', 'Amount', 'Notes', '']
        : category === 'Tractor'
          ? ['Date', 'Kalapai Type', 'Amount', 'Notes', '']
          : ['Date', 'Category', 'Amount', 'Notes', '']

  const tableRows = records.map((r) => {
    const midCol =
      category === 'Worker'
        ? `${r.worker_count || 0} worker${Number(r.worker_count) === 1 ? '' : 's'}`
        : category === 'Pesticide'
          ? r.pesticide_type || '-'
          : category === 'Tractor'
            ? r.kalapai_type || '-'
            : r.category

    return [
      r.expense_date?.slice(0, 10),
      midCol,
      rupees(r.amount),
      r.description || '-',
      <button className="delete" onClick={() => remove(r.id)}>
        Delete
      </button>,
    ]
  })

  return (
    <>
      <PageTitle title={meta.title} subtitle={meta.subtitle} />
      <section className="form-layout">
        <form className="panel form-card" onSubmit={submit}>
          <div className="category-badge">
            Saving to: {category === 'Other' ? form.category : category}
          </div>

          <label>
            Date
            <input
              type="date"
              required
              value={form.expense_date}
              onChange={(e) => setForm({ ...form, expense_date: e.target.value })}
            />
          </label>

          {category === 'Other' && (
            <label>
              Expense Category
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {OTHER_EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          )}

          {category === 'Worker' && (
            <label>
              Number of Workers
              <input
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                required
                placeholder="e.g. 5"
                value={form.worker_count}
                onChange={(e) => setForm({ ...form, worker_count: e.target.value })}
              />
            </label>
          )}

          {category === 'Pesticide' && (
            <label>
              Kind of Pesticide
              <input
                type="text"
                required
                list="pesticide-list"
                placeholder="e.g. Neem Oil, Imidacloprid, Mancozeb"
                value={form.pesticide_type}
                onChange={(e) => setForm({ ...form, pesticide_type: e.target.value })}
              />
              <datalist id="pesticide-list">
                {PESTICIDE_SUGGESTIONS.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </label>
          )}

          {category === 'Tractor' && (
            <label>
              Kalapai Type
              <div className="kalapai-grid" role="group" aria-label="Kalapai Type">
                {KALAPAI_OPTIONS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    className={`kalapai-option ${form.kalapai_type === k ? 'selected' : ''}`}
                    onClick={() => setForm({ ...form, kalapai_type: k })}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </label>
          )}

          <label>
            Amount (₹)
            <input
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              required
              placeholder="0.00"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
            />
          </label>

          <label>
            {category === 'Worker'
              ? 'Work / Vegetable Details (optional)'
              : category === 'Pesticide'
                ? 'Crop / Spray Notes (optional)'
                : category === 'Tractor'
                  ? 'Field / Hours Notes (optional)'
                  : 'Description (optional)'}
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </label>

          {feedback.text && <div className={feedback.type}>{feedback.text}</div>}
          <button className="primary" type="submit">
            Save {category === 'Other' ? 'Expense' : `${category} Expense`}
          </button>
        </form>

        <Panel title={`Saved ${meta.title}`}>
          <Table headers={tableHeaders} rows={tableRows} />
        </Panel>
      </section>
    </>
  )
}

function DailyReport() {
  const [date, setDate] = useState(today())
  const [data, setData] = useState(null)

  useEffect(() => {
    api
      .get(`/reports/daily-details?date=${date}`)
      .then((r) => setData(r.data))
      .catch(() => setData(null))
  }, [date])

  return (
    <>
      <PageTitle title="Daily Report" subtitle="Complete summary for one date" />
      <Panel title="Select Date">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Panel>

      {data &&
        (data.sales.length || data.expenses.length ? (
          <>
            <section className="cards report-cards" style={{ marginTop: 16 }}>
              <div className="stat-card">
                <span className="stat-dot" />
                <p>Total Sales</p>
                <strong>{rupees(data.totalSales)}</strong>
              </div>
              <div className="stat-card">
                <span className="stat-dot orange" />
                <p>Petrol</p>
                <strong>{rupees(data.petrol)}</strong>
              </div>
              <div className="stat-card">
                <span className="stat-dot blue" />
                <p>Supermarket</p>
                <strong>{rupees(data.supermarket)}</strong>
              </div>
              <div className="stat-card">
                <span className="stat-dot teal" />
                <p>Worker</p>
                <strong>{rupees(data.worker)}</strong>
              </div>
              <div className="stat-card">
                <span className="stat-dot lime" />
                <p>Pesticide</p>
                <strong>{rupees(data.pesticide)}</strong>
              </div>
              <div className="stat-card">
                <span className="stat-dot amber" />
                <p>Tractor</p>
                <strong>{rupees(data.tractor)}</strong>
              </div>
              <div className="stat-card">
                <span className="stat-dot purple" />
                <p>Other</p>
                <strong>{rupees(data.other)}</strong>
              </div>
              <div className="stat-card">
                <span className="stat-dot red" />
                <p>Total Expenses</p>
                <strong>{rupees(data.totalExpenses)}</strong>
              </div>
              <div className="stat-card">
                <span className="stat-dot dark" />
                <p>Remaining</p>
                <strong>{rupees(data.remaining)}</strong>
              </div>
            </section>

            <section className="grid-two">
              <Panel title="Sales">
                <Table
                  headers={['Vegetable', 'Qty (kg)', 'Amount']}
                  rows={data.sales.map((r) => [
                    r.vegetable_name,
                    r.quantity_kg || '-',
                    rupees(r.selling_amount),
                  ])}
                />
              </Panel>
              <Panel title="Expenses">
                <Table
                  headers={['Category', 'Details', 'Amount']}
                  rows={data.expenses.map((r) => [
                    r.category,
                    formatExpenseDetail(r),
                    rupees(r.amount),
                  ])}
                />
              </Panel>
            </section>
          </>
        ) : (
          <div className="empty-state" style={{ marginTop: 16 }}>
            No records exist for {date}
          </div>
        ))}
    </>
  )
}

function HistoryPage() {
  const [sales, setSales] = useState([])
  const [expenses, setExpenses] = useState([])
  const [tab, setTab] = useState('All')
  const [month, setMonth] = useState('')
  const [search, setSearch] = useState('')

  const load = () => {
    Promise.all([api.get('/sales'), api.get('/expenses')]).then(([s, e]) => {
      setSales(s.data)
      setExpenses(e.data)
    })
  }

  useEffect(() => {
    load()
  }, [])

  const combined = [
    ...sales.map((r) => ({
      uid: `sale-${r.id}`,
      id: r.id,
      kind: 'Sale',
      date: r.sale_date?.slice(0, 10),
      label: r.vegetable_name,
      detail: r.quantity_kg ? `${r.quantity_kg} kg` : r.notes || '-',
      amount: Number(r.selling_amount || 0),
    })),
    ...expenses.map((r) => ({
      uid: `exp-${r.id}`,
      id: r.id,
      kind: 'Expense',
      date: r.expense_date?.slice(0, 10),
      label: r.category,
      detail: formatExpenseDetail(r),
      amount: -Number(r.amount || 0),
    })),
  ].sort((a, b) => b.date.localeCompare(a.date))

  const filtered = combined.filter((r) => {
    if (tab === 'Sales' && r.kind !== 'Sale') return false
    if (tab === 'Expenses' && r.kind !== 'Expense') return false
    if (month && !r.date.startsWith(month)) return false
    if (search) {
      const q = search.toLowerCase()
      if (!r.label.toLowerCase().includes(q) && !String(r.detail).toLowerCase().includes(q)) {
        return false
      }
    }
    return true
  })

  return (
    <>
      <PageTitle title="Transaction History" subtitle="Search saved sales and expenses" />
      <Panel
        title="Filters"
        action={
          <div className="filter-tabs">
            {['All', 'Sales', 'Expenses'].map((t) => (
              <button
                key={t}
                type="button"
                className={`filter-tab ${tab === t ? 'active' : ''}`}
                onClick={() => setTab(t)}
              >
                {t}
              </button>
            ))}
          </div>
        }
      >
        <div className="field-row">
          <label>
            Month
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
          </label>
          <label>
            Vegetable / Category / Detail
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="e.g. Tomato, Petrol, Rotavator"
            />
          </label>
        </div>
      </Panel>

      <div style={{ marginTop: 16 }}>
        <Panel title="Transactions">
          <Table
            headers={['Date', 'Type', 'Vegetable / Category', 'Details', 'Amount', '']}
            rows={filtered.map((r) => [
              r.date,
              r.kind,
              r.label,
              r.detail,
              <span style={{ color: r.amount < 0 ? '#b91c1c' : '#15803d', fontWeight: 700 }}>
                {rupees(r.amount)}
              </span>,
              <button
                className="delete"
                onClick={async () => {
                  const url = r.kind === 'Sale' ? `/sales/${r.id}` : `/expenses/${r.id}`
                  await api.delete(url)
                  load()
                }}
              >
                Delete
              </button>,
            ])}
          />
        </Panel>
      </div>
    </>
  )
}

function Analytics() {
  const [sales, setSales] = useState([])
  const [expenses, setExpenses] = useState([])

  useEffect(() => {
    Promise.all([api.get('/sales'), api.get('/expenses')]).then(([s, e]) => {
      setSales(s.data)
      setExpenses(e.data)
    })
  }, [])

  const salesByDate = Object.values(
    sales.reduce((a, r) => {
      a[r.sale_date] = a[r.sale_date] || { date: r.sale_date, sales: 0 }
      a[r.sale_date].sales += Number(r.selling_amount)
      return a
    }, {})
  ).sort((a, b) => a.date.localeCompare(b.date))

  const expenseByDate = Object.values(
    expenses.reduce((a, r) => {
      a[r.expense_date] = a[r.expense_date] || { date: r.expense_date, expenses: 0 }
      a[r.expense_date].expenses += Number(r.amount)
      return a
    }, {})
  ).sort((a, b) => a.date.localeCompare(b.date))

  const vegetableSales = Object.values(
    sales.reduce((a, r) => {
      a[r.vegetable_name] = a[r.vegetable_name] || { name: r.vegetable_name, sales: 0 }
      a[r.vegetable_name].sales += Number(r.selling_amount)
      return a
    }, {})
  )

  const sumCat = (cat) =>
    expenses.filter((r) => r.category === cat).reduce((n, r) => n + Number(r.amount), 0)

  const pie = [
    { name: 'Petrol', value: sumCat('Petrol') },
    { name: 'Supermarket', value: sumCat('Supermarket') },
    { name: 'Worker', value: sumCat('Worker') },
    { name: 'Pesticide', value: sumCat('Pesticide') },
    { name: 'Tractor', value: sumCat('Tractor') },
    {
      name: 'Other',
      value: expenses
        .filter(
          (r) => !['Petrol', 'Supermarket', 'Worker', 'Pesticide', 'Tractor'].includes(r.category)
        )
        .reduce((n, r) => n + Number(r.amount), 0),
    },
  ].filter((x) => x.value > 0)

  return (
    <>
      <PageTitle title="Graph & Analytics" subtitle="Financial trends across farm categories" />
      <section className="grid-two">
        <Chart title="Daily Sales">
          <ResponsiveContainer>
            <LineChart data={salesByDate}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis />
              <Tooltip />
              <Line dataKey="sales" stroke="#16a34a" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </Chart>
        <Chart title="Daily Expenses">
          <ResponsiveContainer>
            <BarChart data={expenseByDate}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="expenses" fill="#ef4444" />
            </BarChart>
          </ResponsiveContainer>
        </Chart>
        <Chart title="Vegetable-wise Sales">
          <ResponsiveContainer>
            <BarChart data={vegetableSales}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="sales" fill="#22c55e" />
            </BarChart>
          </ResponsiveContainer>
        </Chart>
        <Chart title="Expense Breakdown">
          <ResponsiveContainer>
            <PieChart>
              <Pie data={pie} dataKey="value" nameKey="name" outerRadius={85} label>
                {pie.map((entry, idx) => (
                  <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </Chart>
      </section>
    </>
  )
}

function Chart({ title, children }) {
  return (
    <Panel title={title}>
      <div className="chart">{children}</div>
    </Panel>
  )
}

function Downloads() {
  const [form, setForm] = useState({
    reportType: 'Overall Financial Report',
    start: '',
    end: '',
    vegetable: '',
  })
  const [error, setError] = useState('')

  const download = async (type) => {
    setError('')
    try {
      const p = new URLSearchParams({
        start: form.start,
        end: form.end,
        vegetable: form.vegetable,
        report: form.reportType,
      })
      const r = await fetch(`/api/download/${type}?${p}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('agriledger_token')}` },
      })
      if (!r.ok) {
        const msg = await r.text()
        throw new Error(msg || 'Download failed')
      }
      const blob = await r.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `vk-agri-friend-report.${type === 'excel' ? 'xlsx' : type}`
      a.click()
      URL.revokeObjectURL(url)
    } catch (e) {
      setError(e.message || 'Unable to download report')
    }
  }

  return (
    <>
      <PageTitle
        title="Download Reports"
        subtitle="Export date-grouped tables to PDF, Excel & CSV"
      />
      <Panel title="Report Filters">
        <div className="field-row">
          <label>
            Report Type
            <select
              value={form.reportType}
              onChange={(e) => setForm({ ...form, reportType: e.target.value })}
            >
              <option>Overall Financial Report</option>
              <option>Daily Report</option>
              <option>Weekly Report</option>
              <option>Monthly Report</option>
              <option>Yearly Report</option>
              <option>Vegetable-wise Sales Report</option>
              <option>Petrol Expense Report</option>
              <option>Supermarket Expense Report</option>
              <option>Worker Expense Report</option>
              <option>Pesticide Expense Report</option>
              <option>Tractor Expense Report</option>
              <option>Complete Transaction History</option>
            </select>
          </label>
          <label>
            Vegetable (optional filter)
            <input
              placeholder="e.g. tomato"
              value={form.vegetable}
              onChange={(e) => setForm({ ...form, vegetable: e.target.value })}
            />
          </label>
        </div>
        <div className="field-row" style={{ marginTop: 14 }}>
          <label>
            Start Date
            <input
              type="date"
              value={form.start}
              onChange={(e) => setForm({ ...form, start: e.target.value })}
            />
          </label>
          <label>
            End Date
            <input
              type="date"
              value={form.end}
              onChange={(e) => setForm({ ...form, end: e.target.value })}
            />
          </label>
        </div>
        {error && (
          <div className="alert" style={{ marginTop: 14 }}>
            {error}
          </div>
        )}
        <div className="download-actions">
          <button className="primary" onClick={() => download('pdf')}>
            Download PDF
          </button>
          <button className="secondary" onClick={() => download('excel')}>
            Download Excel
          </button>
          <button className="secondary" onClick={() => download('csv')}>
            Download CSV
          </button>
        </div>
      </Panel>
    </>
  )
}

function Profile() {
  const [profile, setProfile] = useState({})

  useEffect(() => {
    api
      .get('/auth/profile')
      .then((r) => setProfile(r.data))
      .catch(() => {})
  }, [])

  return (
    <>
      <PageTitle title="Profile" subtitle="Your VK Agri Friend account information" />
      <section className="panel profile-card">
        <div className="avatar large">{(profile.full_name || 'F')[0]}</div>
        <h2>{profile.full_name}</h2>
        <p>@{profile.username}</p>
        <p>{profile.mobile_number}</p>
      </section>
    </>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />
        <Route
          path="/*"
          element={
            <Protected>
              <Layout />
            </Protected>
          }
        />
      </Routes>
    </BrowserRouter>
  )
}
