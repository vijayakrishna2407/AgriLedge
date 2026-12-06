import axios from 'axios'

const STORAGE_KEY = 'agriledger_db_v1'
const DEFAULT_VEGETABLES = [
  'Tomato',
  'Onion',
  'Potato',
  'Brinjal',
  'Okra',
  'Carrot',
  'Cabbage',
  'Chilli',
]

function loadDb() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return JSON.parse(raw)
  } catch {
    // ignore corrupted storage
  }
  const initial = {
    users: [],
    vegetables: DEFAULT_VEGETABLES.map((name, idx) => ({ id: idx + 1, vegetable_name: name })),
    sales: [],
    expenses: [],
    nextId: 100,
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(initial))
  return initial
}

function saveDb(db) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db))
}

function parseUrl(url = '') {
  const [pathPart, queryPart = ''] = url.replace(/^\/api/, '').split('?')
  const params = new URLSearchParams(queryPart)
  return { path: pathPart, params }
}

function filterByDateAndCategory(items, params) {
  const from = params.get('from')
  const to = params.get('to')
  const category = params.get('category')
  return items.filter((item) => {
    const d = (item.sale_date || item.expense_date || item.date || '').slice(0, 10)
    if (from && d && d < from) return false
    if (to && d && d > to) return false
    if (category && item.category !== category) return false
    return true
  })
}

function ok(config, data, status = 200) {
  return { data, status, statusText: 'OK', headers: {}, config }
}

function fail(config, message, status = 400) {
  const err = new Error(message)
  err.response = { data: { error: message, message }, status, statusText: 'Error', headers: {}, config }
  return Promise.reject(err)
}

async function localAdapter(config) {
  const method = (config.method || 'get').toUpperCase()
  const { path, params } = parseUrl(config.url)
  const body = typeof config.data === 'string' ? JSON.parse(config.data || '{}') : (config.data || {})
  const db = loadDb()

  // Auth
  if (method === 'POST' && path === '/auth/register') {
    const email = (body.email || body.phone || body.username || '').trim().toLowerCase()
    if (!email) return fail(config, 'Email or phone is required')
    if (db.users.some((u) => u.email === email)) return fail(config, 'User already exists', 409)
    const user = {
      id: ++db.nextId,
      name: body.name || 'Farmer',
      email,
      password: body.password || '',
    }
    db.users.push(user)
    saveDb(db)
    return ok(config, { user: { id: user.id, name: user.name, email: user.email } }, 201)
  }

  if (method === 'POST' && path === '/auth/login') {
    const email = (body.email || body.phone || body.username || '').trim().toLowerCase()
    let user = db.users.find((u) => u.email === email)
    if (!user && db.users.length === 0 && email) {
      user = { id: ++db.nextId, name: body.name || 'Farmer', email, password: body.password || '' }
      db.users.push(user)
      saveDb(db)
    }
    if (!user) return fail(config, 'Invalid credentials', 401)
    if (user.password && body.password && user.password !== body.password) {
      return fail(config, 'Invalid credentials', 401)
    }
    const token = `local_${user.id}_${Date.now()}`
    return ok(config, { token, user: { id: user.id, name: user.name, email: user.email } })
  }

  if (method === 'GET' && path === '/auth/profile') {
    const user = db.users[0] || { id: 1, name: 'Farmer', email: 'farmer@agriledger.app' }
    return ok(config, { user })
  }

  // Vegetables
  if (method === 'GET' && path === '/vegetables') {
    return ok(config, db.vegetables)
  }
  if (method === 'POST' && path === '/vegetables') {
    const name = (body.vegetable_name || '').trim()
    if (!name) return fail(config, 'Vegetable name is required')
    const existing = db.vegetables.find((v) => v.vegetable_name.toLowerCase() === name.toLowerCase())
    if (existing) return ok(config, existing)
    const item = { id: ++db.nextId, vegetable_name: name }
    db.vegetables.push(item)
    saveDb(db)
    return ok(config, item, 201)
  }

  // Sales
  if (method === 'GET' && path === '/sales') {
    return ok(config, filterByDateAndCategory(db.sales, params))
  }
  if (method === 'POST' && path === '/sales') {
    const qty = Number(body.quantity_kg ?? body.quantity ?? 0)
    const price = Number(body.price_per_kg ?? body.price ?? 0)
    const total = Number(body.total_amount ?? body.total ?? qty * price)
    const item = {
      id: ++db.nextId,
      ...body,
      quantity_kg: qty,
      price_per_kg: price,
      total_amount: total,
      sale_date: body.sale_date || new Date().toISOString().slice(0, 10),
    }
    db.sales.unshift(item)
    saveDb(db)
    return ok(config, item, 201)
  }
  if (method === 'DELETE' && path.startsWith('/sales/')) {
    const id = Number(path.split('/').pop())
    db.sales = db.sales.filter((s) => s.id !== id)
    saveDb(db)
    return ok(config, { deleted: true })
  }

  // Expenses
  if (method === 'GET' && path === '/expenses') {
    return ok(config, filterByDateAndCategory(db.expenses, params))
  }
  if (method === 'POST' && path === '/expenses') {
    const amount = Number(body.amount ?? 0)
    const item = {
      id: ++db.nextId,
      ...body,
      amount,
      expense_date: body.expense_date || new Date().toISOString().slice(0, 10),
    }
    db.expenses.unshift(item)
    saveDb(db)
    return ok(config, item, 201)
  }
  if (method === 'DELETE' && path.startsWith('/expenses/')) {
    const id = Number(path.split('/').pop())
    db.expenses = db.expenses.filter((e) => e.id !== id)
    saveDb(db)
    return ok(config, { deleted: true })
  }

  // Reports
  if (method === 'GET' && path === '/reports/overall') {
    const sales = filterByDateAndCategory(db.sales, params)
    const expenses = filterByDateAndCategory(db.expenses, params)
    const totalSales = sales.reduce((sum, s) => sum + Number(s.total_amount || 0), 0)
    const totalExpenses = expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0)
    return ok(config, {
      totalSales,
      totalExpenses,
      netProfit: totalSales - totalExpenses,
      salesCount: sales.length,
      expensesCount: expenses.length,
    })
  }

  return fail(config, `Endpoint not found: ${method} ${path}`, 404)
}

const useBackend = import.meta.env.VITE_USE_BACKEND === 'true'
const api = axios.create({
  baseURL: '/api',
  ...(useBackend ? {} : { adapter: localAdapter }),
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('agriledger_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

export default api
