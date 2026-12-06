import axios from 'axios'
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  where,
} from 'firebase/firestore'
import { db } from './firebase'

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

function parseUrl(url = '') {
  const [pathPart, queryPart = ''] = url.replace(/^\/api/, '').split('?')
  return { path: pathPart, params: new URLSearchParams(queryPart) }
}

function filterItems(items, params) {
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

function getCurrentUserId() {
  const token = localStorage.getItem('agriledger_token') || ''
  if (token.startsWith('fb_')) return token.split('_')[1]
  return 'default'
}

async function firestoreAdapter(config) {
  const method = (config.method || 'get').toUpperCase()
  const { path, params } = parseUrl(config.url)
  const body = typeof config.data === 'string' ? JSON.parse(config.data || '{}') : (config.data || {})

  // Auth
  if (method === 'POST' && path === '/auth/register') {
    const email = (body.email || body.phone || body.username || '').trim().toLowerCase()
    if (!email) return fail(config, 'Email or phone is required')
    const existing = await getDocs(query(collection(db, 'users'), where('email', '==', email)))
    if (!existing.empty) return fail(config, 'User already exists', 409)
    const ref = await addDoc(collection(db, 'users'), {
      name: body.name || 'Farmer',
      email,
      password: body.password || '',
      created_at: new Date().toISOString(),
    })
    return ok(config, { user: { id: ref.id, name: body.name || 'Farmer', email } }, 201)
  }

  if (method === 'POST' && path === '/auth/login') {
    const email = (body.email || body.phone || body.username || '').trim().toLowerCase()
    if (!email) return fail(config, 'Email or phone is required')
    const snap = await getDocs(query(collection(db, 'users'), where('email', '==', email)))
    let userDoc = snap.docs[0]
    if (!userDoc) {
      const ref = await addDoc(collection(db, 'users'), {
        name: body.name || 'Farmer',
        email,
        password: body.password || '',
        created_at: new Date().toISOString(),
      })
      const token = `fb_${ref.id}_${Date.now()}`
      return ok(config, { token, user: { id: ref.id, name: body.name || 'Farmer', email } })
    }
    const userData = userDoc.data()
    if (userData.password && body.password && userData.password !== body.password) {
      return fail(config, 'Invalid credentials', 401)
    }
    const token = `fb_${userDoc.id}_${Date.now()}`
    return ok(config, { token, user: { id: userDoc.id, name: userData.name, email: userData.email } })
  }

  if (method === 'GET' && path === '/auth/profile') {
    return ok(config, { user: { id: getCurrentUserId(), name: 'Farmer', email: 'farmer@agriledger.app' } })
  }

  // Vegetables
  if (method === 'GET' && path === '/vegetables') {
    const snap = await getDocs(collection(db, 'vegetables'))
    if (snap.empty) {
      const seeded = []
      for (const name of DEFAULT_VEGETABLES) {
        const ref = await addDoc(collection(db, 'vegetables'), { vegetable_name: name })
        seeded.push({ id: ref.id, vegetable_name: name })
      }
      return ok(config, seeded)
    }
    return ok(config, snap.docs.map((d) => ({ id: d.id, ...d.data() })))
  }

  if (method === 'POST' && path === '/vegetables') {
    const name = (body.vegetable_name || '').trim()
    if (!name) return fail(config, 'Vegetable name is required')
    const snap = await getDocs(collection(db, 'vegetables'))
    const existing = snap.docs.find((d) => (d.data().vegetable_name || '').toLowerCase() === name.toLowerCase())
    if (existing) return ok(config, { id: existing.id, ...existing.data() })
    const ref = await addDoc(collection(db, 'vegetables'), { vegetable_name: name })
    return ok(config, { id: ref.id, vegetable_name: name }, 201)
  }

  // Sales
  if (method === 'GET' && path === '/sales') {
    const snap = await getDocs(collection(db, 'sales'))
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    items.sort((a, b) => (b.sale_date || '').localeCompare(a.sale_date || ''))
    return ok(config, filterItems(items, params))
  }

  if (method === 'POST' && path === '/sales') {
    const qty = Number(body.quantity_kg ?? body.quantity ?? 0)
    const price = Number(body.price_per_kg ?? body.price ?? 0)
    const total = Number(body.total_amount ?? body.total ?? qty * price)
    const payload = {
      ...body,
      user_id: getCurrentUserId(),
      quantity_kg: qty,
      price_per_kg: price,
      total_amount: total,
      sale_date: body.sale_date || new Date().toISOString().slice(0, 10),
      created_at: new Date().toISOString(),
    }
    const ref = await addDoc(collection(db, 'sales'), payload)
    return ok(config, { id: ref.id, ...payload }, 201)
  }

  if (method === 'DELETE' && path.startsWith('/sales/')) {
    const id = path.split('/').pop()
    await deleteDoc(doc(db, 'sales', id))
    return ok(config, { deleted: true })
  }

  // Expenses
  if (method === 'GET' && path === '/expenses') {
    const snap = await getDocs(collection(db, 'expenses'))
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    items.sort((a, b) => (b.expense_date || '').localeCompare(a.expense_date || ''))
    return ok(config, filterItems(items, params))
  }

  if (method === 'POST' && path === '/expenses') {
    const amount = Number(body.amount ?? 0)
    const payload = {
      ...body,
      user_id: getCurrentUserId(),
      amount,
      expense_date: body.expense_date || new Date().toISOString().slice(0, 10),
      created_at: new Date().toISOString(),
    }
    const ref = await addDoc(collection(db, 'expenses'), payload)
    return ok(config, { id: ref.id, ...payload }, 201)
  }

  if (method === 'DELETE' && path.startsWith('/expenses/')) {
    const id = path.split('/').pop()
    await deleteDoc(doc(db, 'expenses', id))
    return ok(config, { deleted: true })
  }

  // Reports
  if (method === 'GET' && path === '/reports/overall') {
    const [salesSnap, expSnap] = await Promise.all([
      getDocs(collection(db, 'sales')),
      getDocs(collection(db, 'expenses')),
    ])
    const sales = filterItems(salesSnap.docs.map((d) => d.data()), params)
    const expenses = filterItems(expSnap.docs.map((d) => d.data()), params)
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
  ...(useBackend ? {} : { adapter: firestoreAdapter }),
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('agriledger_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

export default api
