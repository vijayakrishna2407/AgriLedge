require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const express = require('express');
const cors = require('cors');
const {
  initializeDatabase,
  query,
  EXPENSE_CATEGORIES,
  KALAPAI_TYPES,
} = require('./database');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const PDFDocument = require('pdfkit');
const ExcelJS = require('exceljs');
const { stringify } = require('csv-stringify');

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json());

initializeDatabase();

const pool = { query };

function auth(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  if (!token) return res.status(401).json({ message: 'Authentication required' });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET || 'development-secret');
    next();
  } catch {
    res.status(401).json({ message: 'Invalid or expired session' });
  }
}

function normalizeKalapai(value) {
  const trimmed = String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const map = {
    rotavator: 'Rotavator',
    '9kalapai': '9 Kalapai',
    '9 kalapai': '9 Kalapai',
    '5kalapai': '5 Kalapai',
    '5 kalapai': '5 Kalapai',
    'par kalapai': 'Par Kalapai',
    parkalapai: 'Par Kalapai',
  };
  return map[trimmed] || null;
}

function validateExpensePayload(body) {
  const {
    expense_date,
    category,
    amount,
    worker_count,
    pesticide_type,
    kalapai_type,
    description,
  } = body;

  if (!expense_date || !String(expense_date).trim()) {
    return { error: 'Valid expense date is required' };
  }
  if (!EXPENSE_CATEGORIES.includes(category)) {
    return { error: 'Invalid expense category' };
  }
  const numericAmount = Number(amount);
  if (amount === '' || amount === null || amount === undefined || !Number.isFinite(numericAmount) || numericAmount < 0) {
    return { error: 'Valid amount is required' };
  }

  let cleanWorkerCount = null;
  let cleanPesticideType = null;
  let cleanKalapaiType = null;

  if (category === 'Worker') {
    const workers = Number(worker_count);
    if (!Number.isInteger(workers) || workers < 1) {
      return { error: 'Number of workers must be a whole number of at least 1' };
    }
    cleanWorkerCount = workers;
  } else if (category === 'Pesticide') {
    const trimmedPesticide = String(pesticide_type || '').trim();
    if (!trimmedPesticide) {
      return { error: 'Pesticide kind/name is required' };
    }
    cleanPesticideType = trimmedPesticide;
  } else if (category === 'Tractor') {
    const normalizedKalapai = normalizeKalapai(kalapai_type);
    if (!normalizedKalapai || !KALAPAI_TYPES.includes(normalizedKalapai)) {
      return { error: 'Please select a valid kalapai type (Rotavator, 9 Kalapai, 5 Kalapai, or Par Kalapai)' };
    }
    cleanKalapaiType = normalizedKalapai;
  }

  return {
    data: {
      expense_date: String(expense_date).trim().slice(0, 10),
      category,
      amount: numericAmount,
      worker_count: cleanWorkerCount,
      pesticide_type: cleanPesticideType,
      kalapai_type: cleanKalapaiType,
      description: description ? String(description).trim() : null,
    },
  };
}

async function totals(userId, start, end) {
  const params = [userId];
  let where = ' WHERE user_id=?';
  if (start) {
    where += ' AND sale_date>=?';
    params.push(start);
  }
  if (end) {
    where += ' AND sale_date<=?';
    params.push(end);
  }
  const [sales] = await pool.query(`SELECT COALESCE(SUM(selling_amount),0) sales FROM sales${where}`, params);

  const eparams = [userId];
  let ewhere = ' WHERE user_id=?';
  if (start) {
    ewhere += ' AND expense_date>=?';
    eparams.push(start);
  }
  if (end) {
    ewhere += ' AND expense_date<=?';
    eparams.push(end);
  }
  const [expenses] = await pool.query(
    `SELECT COALESCE(SUM(amount),0) total,
      COALESCE(SUM(CASE WHEN category='Petrol' THEN amount ELSE 0 END),0) petrol,
      COALESCE(SUM(CASE WHEN category='Supermarket' THEN amount ELSE 0 END),0) supermarket,
      COALESCE(SUM(CASE WHEN category='Worker' THEN amount ELSE 0 END),0) worker,
      COALESCE(SUM(CASE WHEN category='Pesticide' THEN amount ELSE 0 END),0) pesticide,
      COALESCE(SUM(CASE WHEN category='Tractor' THEN amount ELSE 0 END),0) tractor,
      COALESCE(SUM(CASE WHEN category NOT IN ('Petrol','Supermarket','Worker','Pesticide','Tractor') THEN amount ELSE 0 END),0) other
    FROM expenses${ewhere}`,
    eparams
  );

  const totalSales = Number(sales[0].sales);
  const totalExpenses = Number(expenses[0].total);
  return {
    sales: totalSales,
    petrol: Number(expenses[0].petrol),
    supermarket: Number(expenses[0].supermarket),
    worker: Number(expenses[0].worker),
    pesticide: Number(expenses[0].pesticide),
    tractor: Number(expenses[0].tractor),
    other: Number(expenses[0].other),
    expenses: totalExpenses,
    remaining: totalSales - totalExpenses,
  };
}

app.get('/api/health', (req, res) => res.json({ status: 'ok', app: 'VK Agri Friend' }));

app.post('/api/auth/register', async (req, res) => {
  try {
    const { full_name, mobile_number, username, password, confirm_password } = req.body;
    if (!full_name || !mobile_number || !username || !password) {
      return res.status(400).json({ message: 'All fields are required' });
    }
    if (full_name.trim().length < 2) {
      return res.status(400).json({ message: 'Full name must contain at least 2 characters' });
    }
    if (!/^\d{10}$/.test(mobile_number.trim())) {
      return res.status(400).json({ message: 'Mobile number must contain exactly 10 digits' });
    }
    if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(username.trim())) {
      return res.status(400).json({
        message: 'Username must be 3-30 characters and use only letters, numbers, dots, hyphens or underscores',
      });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must contain at least 6 characters' });
    }
    if (confirm_password !== undefined && password !== confirm_password) {
      return res.status(400).json({ message: 'Passwords do not match' });
    }
    const hash = await bcrypt.hash(password, 12);
    const [result] = await pool.query(
      'INSERT INTO users(full_name,mobile_number,username,password_hash) VALUES(?,?,?,?)',
      [full_name.trim(), mobile_number.trim(), username.trim().toLowerCase(), hash]
    );
    res.status(201).json({ id: result.insertId, message: 'Registration successful' });
  } catch (e) {
    console.error('Registration error:', e);
    if (e.code === 'SQLITE_CONSTRAINT_UNIQUE' || e.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Username already exists' });
    }
    res.status(500).json({ message: e.message || 'Registration failed' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body;
  const [rows] = await pool.query('SELECT * FROM users WHERE username=?', [
    String(username || '').trim().toLowerCase(),
  ]);
  if (!rows.length || !(await bcrypt.compare(password || '', rows[0].password_hash))) {
    return res.status(401).json({ message: 'Invalid username or password' });
  }
  const token = jwt.sign(
    { id: rows[0].id, username: rows[0].username },
    process.env.JWT_SECRET || 'development-secret',
    { expiresIn: '7d' }
  );
  res.json({
    token,
    user: {
      id: rows[0].id,
      full_name: rows[0].full_name,
      mobile_number: rows[0].mobile_number,
      username: rows[0].username,
    },
  });
});

app.get('/api/auth/profile', auth, async (req, res) => {
  const [rows] = await pool.query(
    'SELECT id,full_name,mobile_number,username,created_at FROM users WHERE id=?',
    [req.user.id]
  );
  res.json(rows[0]);
});

app.get('/api/vegetables', auth, async (req, res) => {
  const [rows] = await pool.query(
    'SELECT * FROM vegetables WHERE user_id=? ORDER BY vegetable_name',
    [req.user.id]
  );
  res.json(rows);
});

app.post('/api/vegetables', auth, async (req, res) => {
  const name = (req.body.vegetable_name || '').trim();
  if (!name) return res.status(400).json({ message: 'Vegetable name is required' });
  try {
    const [r] = await pool.query('INSERT INTO vegetables(user_id,vegetable_name) VALUES(?,?)', [
      req.user.id,
      name,
    ]);
    res.status(201).json({ id: r.insertId, vegetable_name: name });
  } catch (e) {
    if (e.code === 'SQLITE_CONSTRAINT_UNIQUE' || e.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Vegetable already exists' });
    }
    throw e;
  }
});

app.put('/api/vegetables/:id', auth, async (req, res) => {
  await pool.query('UPDATE vegetables SET vegetable_name=? WHERE id=? AND user_id=?', [
    req.body.vegetable_name,
    req.params.id,
    req.user.id,
  ]);
  res.json({ message: 'Updated' });
});

app.delete('/api/vegetables/:id', auth, async (req, res) => {
  await pool.query('DELETE FROM vegetables WHERE id=? AND user_id=?', [req.params.id, req.user.id]);
  res.json({ message: 'Deleted' });
});

app.get('/api/sales', auth, async (req, res) => {
  const { start, end, vegetable } = req.query;
  let sql =
    'SELECT s.*,v.vegetable_name FROM sales s JOIN vegetables v ON v.id=s.vegetable_id WHERE s.user_id=?';
  const p = [req.user.id];
  if (start) {
    sql += ' AND sale_date>=?';
    p.push(start);
  }
  if (end) {
    sql += ' AND sale_date<=?';
    p.push(end);
  }
  if (vegetable) {
    sql += ' AND v.vegetable_name=?';
    p.push(vegetable);
  }
  sql += ' ORDER BY sale_date DESC,s.id DESC';
  const [rows] = await pool.query(sql, p);
  res.json(rows);
});

app.post('/api/sales', auth, async (req, res) => {
  const { vegetable_id, sale_date, selling_amount, quantity_kg, notes } = req.body;
  if (!vegetable_id || !sale_date || Number(selling_amount) < 0) {
    return res.status(400).json({ message: 'Valid vegetable, date and amount are required' });
  }
  const [own] = await pool.query('SELECT id FROM vegetables WHERE id=? AND user_id=?', [
    vegetable_id,
    req.user.id,
  ]);
  if (!own.length) return res.status(403).json({ message: 'Invalid vegetable' });
  const [r] = await pool.query(
    'INSERT INTO sales(user_id,vegetable_id,sale_date,selling_amount,quantity_kg,notes) VALUES(?,?,?,?,?,?)',
    [req.user.id, vegetable_id, sale_date, selling_amount, quantity_kg || null, notes || null]
  );
  res.status(201).json({ id: r.insertId });
});

app.put('/api/sales/:id', auth, async (req, res) => {
  const { vegetable_id, sale_date, selling_amount, quantity_kg, notes } = req.body;
  const [r] = await pool.query(
    'UPDATE sales SET vegetable_id=?,sale_date=?,selling_amount=?,quantity_kg=?,notes=? WHERE id=? AND user_id=?',
    [vegetable_id, sale_date, selling_amount, quantity_kg || null, notes || null, req.params.id, req.user.id]
  );
  if (!r.affectedRows) return res.status(404).json({ message: 'Record not found' });
  res.json({ message: 'Updated' });
});

app.delete('/api/sales/:id', auth, async (req, res) => {
  const [r] = await pool.query('DELETE FROM sales WHERE id=? AND user_id=?', [
    req.params.id,
    req.user.id,
  ]);
  res.json({ deleted: r.affectedRows > 0 });
});

app.get('/api/expenses', auth, async (req, res) => {
  const { start, end, category } = req.query;
  let sql = 'SELECT * FROM expenses WHERE user_id=?';
  const p = [req.user.id];
  if (start) {
    sql += ' AND expense_date>=?';
    p.push(start);
  }
  if (end) {
    sql += ' AND expense_date<=?';
    p.push(end);
  }
  if (category) {
    if (category === 'Other') {
      sql += " AND category IN ('Transportation','Food','Vehicle Maintenance','Other')";
    } else {
      sql += ' AND category=?';
      p.push(category);
    }
  }
  sql += ' ORDER BY expense_date DESC,id DESC';
  const [rows] = await pool.query(sql, p);
  res.json(rows);
});

app.post('/api/expenses', auth, async (req, res) => {
  const validated = validateExpensePayload(req.body);
  if (validated.error) {
    return res.status(400).json({ message: validated.error });
  }
  const d = validated.data;
  const [r] = await pool.query(
    'INSERT INTO expenses(user_id,expense_date,category,amount,worker_count,pesticide_type,kalapai_type,description) VALUES(?,?,?,?,?,?,?,?)',
    [
      req.user.id,
      d.expense_date,
      d.category,
      d.amount,
      d.worker_count,
      d.pesticide_type,
      d.kalapai_type,
      d.description,
    ]
  );
  res.status(201).json({ id: r.insertId });
});

app.put('/api/expenses/:id', auth, async (req, res) => {
  const validated = validateExpensePayload(req.body);
  if (validated.error) {
    return res.status(400).json({ message: validated.error });
  }
  const d = validated.data;
  const [r] = await pool.query(
    'UPDATE expenses SET expense_date=?,category=?,amount=?,worker_count=?,pesticide_type=?,kalapai_type=?,description=? WHERE id=? AND user_id=?',
    [
      d.expense_date,
      d.category,
      d.amount,
      d.worker_count,
      d.pesticide_type,
      d.kalapai_type,
      d.description,
      req.params.id,
      req.user.id,
    ]
  );
  if (!r.affectedRows) return res.status(404).json({ message: 'Record not found' });
  res.json({ message: 'Updated' });
});

app.delete('/api/expenses/:id', auth, async (req, res) => {
  const [r] = await pool.query('DELETE FROM expenses WHERE id=? AND user_id=?', [
    req.params.id,
    req.user.id,
  ]);
  res.json({ deleted: r.affectedRows > 0 });
});

app.get('/api/reports/daily', auth, async (req, res) =>
  res.json(await totals(req.user.id, req.query.date, req.query.date))
);
app.get('/api/reports/weekly', auth, async (req, res) =>
  res.json(await totals(req.user.id, req.query.start, req.query.end))
);
app.get('/api/reports/monthly', auth, async (req, res) =>
  res.json(await totals(req.user.id, req.query.start, req.query.end))
);
app.get('/api/reports/yearly', auth, async (req, res) =>
  res.json(await totals(req.user.id, req.query.start, req.query.end))
);
app.get('/api/reports/overall', auth, async (req, res) =>
  res.json(await totals(req.user.id, req.query.start, req.query.end))
);

app.get('/api/reports/daily-details', auth, async (req, res) => {
  const date = req.query.date;
  if (!date) return res.status(400).json({ message: 'Date required' });
  const [sales] = await pool.query(
    'SELECT s.*,v.vegetable_name FROM sales s JOIN vegetables v ON v.id=s.vegetable_id WHERE s.user_id=? AND s.sale_date=?',
    [req.user.id, date]
  );
  const [expenses] = await pool.query(
    'SELECT * FROM expenses WHERE user_id=? AND expense_date=?',
    [req.user.id, date]
  );
  const sumCat = (cat) =>
    expenses.filter((x) => x.category === cat).reduce((n, r) => n + Number(r.amount), 0);
  const totalSales = sales.reduce((n, r) => n + Number(r.selling_amount), 0);
  const totalExpenses = expenses.reduce((n, r) => n + Number(r.amount), 0);
  res.json({
    date,
    sales,
    expenses,
    totalSales,
    totalExpenses,
    remaining: totalSales - totalExpenses,
    petrol: sumCat('Petrol'),
    supermarket: sumCat('Supermarket'),
    worker: sumCat('Worker'),
    pesticide: sumCat('Pesticide'),
    tractor: sumCat('Tractor'),
    other: expenses
      .filter((x) => !['Petrol', 'Supermarket', 'Worker', 'Pesticide', 'Tractor'].includes(x.category))
      .reduce((n, r) => n + Number(r.amount), 0),
  });
});

function formatExpenseDetail(row) {
  if (row.category === 'Worker' && row.worker_count) {
    return `${row.worker_count} worker${Number(row.worker_count) === 1 ? '' : 's'}`;
  }
  if (row.category === 'Pesticide' && row.pesticide_type) {
    return row.pesticide_type;
  }
  if (row.category === 'Tractor' && row.kalapai_type) {
    return row.kalapai_type;
  }
  return row.description || '-';
}

async function buildReportPayload(userId, { start = null, end = null, vegetable = null, report = null }) {
  const cleanVeg = vegetable ? vegetable.trim() : null;

  let salesSql =
    'SELECT s.id, s.sale_date AS date, v.vegetable_name, s.selling_amount, s.quantity_kg, s.notes FROM sales s JOIN vegetables v ON v.id=s.vegetable_id WHERE s.user_id=?';
  const salesParams = [userId];
  if (start) {
    salesSql += ' AND s.sale_date>=?';
    salesParams.push(start);
  }
  if (end) {
    salesSql += ' AND s.sale_date<=?';
    salesParams.push(end);
  }
  if (cleanVeg) {
    salesSql += ' AND LOWER(v.vegetable_name) LIKE LOWER(?)';
    salesParams.push(`%${cleanVeg}%`);
  }
  salesSql += ' ORDER BY s.sale_date DESC, s.id DESC';
  const [salesRows] = await pool.query(salesSql, salesParams);

  let expSql = 'SELECT * FROM expenses WHERE user_id=?';
  const expParams = [userId];
  if (start) {
    expSql += ' AND expense_date>=?';
    expParams.push(start);
  }
  if (end) {
    expSql += ' AND expense_date<=?';
    expParams.push(end);
  }
  expSql += ' ORDER BY expense_date DESC, id DESC';
  const [expenseRows] = await pool.query(expSql, expParams);

  const reportCategoryMap = {
    'Petrol Expense Report': 'Petrol',
    'Supermarket Expense Report': 'Supermarket',
    'Worker Expense Report': 'Worker',
    'Pesticide Expense Report': 'Pesticide',
    'Tractor Expense Report': 'Tractor',
  };

  if (report === 'Vegetable-wise Sales Report') {
    const columns = [
      { key: 'date', header: 'Date', width: 14, align: 'left' },
      { key: 'vegetable_name', header: 'Vegetable', width: 22, align: 'left' },
      { key: 'quantity_kg', header: 'Qty (kg)', width: 14, align: 'right', isQty: true },
      { key: 'selling_amount', header: 'Sales (Rs.)', width: 16, align: 'right', isMoney: true },
      { key: 'notes', header: 'Notes', width: 28, align: 'left' },
    ];
    const rows = salesRows.map((r) => ({
      date: String(r.date).slice(0, 10),
      vegetable_name: r.vegetable_name,
      quantity_kg: r.quantity_kg ? Number(r.quantity_kg) : 0,
      selling_amount: Number(r.selling_amount || 0),
      notes: r.notes || '-',
    }));
    const totalsRow = {
      date: 'TOTAL',
      vegetable_name: `${rows.length} entries`,
      quantity_kg: rows.reduce((s, r) => s + r.quantity_kg, 0),
      selling_amount: rows.reduce((s, r) => s + r.selling_amount, 0),
      notes: '',
    };
    return { mode: 'sales', title: report, columns, rows, totalsRow, itemizedRows: [] };
  }

  if (report && reportCategoryMap[report]) {
    const targetCategory = reportCategoryMap[report];
    const filtered = expenseRows.filter((e) => e.category === targetCategory);
    const detailHeader =
      targetCategory === 'Worker'
        ? 'Workers Count'
        : targetCategory === 'Pesticide'
          ? 'Pesticide Kind'
          : targetCategory === 'Tractor'
            ? 'Kalapai Type'
            : 'Category';

    const columns = [
      { key: 'date', header: 'Date', width: 14, align: 'left' },
      { key: 'detail', header: detailHeader, width: 24, align: 'left' },
      { key: 'amount', header: 'Amount (Rs.)', width: 16, align: 'right', isMoney: true },
      { key: 'description', header: 'Notes', width: 32, align: 'left' },
    ];
    const rows = filtered.map((e) => ({
      date: String(e.expense_date).slice(0, 10),
      detail:
        targetCategory === 'Worker'
          ? `${e.worker_count || 0} worker${Number(e.worker_count) === 1 ? '' : 's'}`
          : targetCategory === 'Pesticide'
            ? e.pesticide_type || '-'
            : targetCategory === 'Tractor'
              ? e.kalapai_type || '-'
              : e.category,
      amount: Number(e.amount || 0),
      description: e.description || '-',
    }));
    const totalWorkers =
      targetCategory === 'Worker'
        ? `${filtered.reduce((s, e) => s + Number(e.worker_count || 0), 0)} workers`
        : `${rows.length} entries`;
    const totalsRow = {
      date: 'TOTAL',
      detail: totalWorkers,
      amount: rows.reduce((s, r) => s + r.amount, 0),
      description: '',
    };
    return { mode: 'category', title: report, columns, rows, totalsRow, itemizedRows: [] };
  }

  // Default: Date-grouped Daily Summary where all sales & expenses on the same date appear on the SAME row!
  const allowedDates = cleanVeg ? new Set(salesRows.map((s) => String(s.date).slice(0, 10))) : null;
  const byDate = new Map();

  function ensureDate(dateStr) {
    if (!byDate.has(dateStr)) {
      byDate.set(dateStr, {
        date: dateStr,
        vegetablesSet: new Set(),
        sales: 0,
        petrol: 0,
        supermarket: 0,
        worker: 0,
        pesticide: 0,
        tractor: 0,
        other_expenses: 0,
        detailsList: [],
      });
    }
    return byDate.get(dateStr);
  }

  for (const s of salesRows) {
    const dateStr = String(s.date).slice(0, 10);
    const entry = ensureDate(dateStr);
    entry.vegetablesSet.add(s.vegetable_name);
    entry.sales += Number(s.selling_amount || 0);
  }

  for (const e of expenseRows) {
    const dateStr = String(e.expense_date).slice(0, 10);
    if (allowedDates && !allowedDates.has(dateStr)) continue;
    const entry = ensureDate(dateStr);
    const amt = Number(e.amount || 0);
    if (e.category === 'Petrol') entry.petrol += amt;
    else if (e.category === 'Supermarket') entry.supermarket += amt;
    else if (e.category === 'Worker') {
      entry.worker += amt;
      if (e.worker_count) entry.detailsList.push(`${e.worker_count} workers`);
    } else if (e.category === 'Pesticide') {
      entry.pesticide += amt;
      if (e.pesticide_type) entry.detailsList.push(`Pest: ${e.pesticide_type}`);
    } else if (e.category === 'Tractor') {
      entry.tractor += amt;
      if (e.kalapai_type) entry.detailsList.push(`Tractor: ${e.kalapai_type}`);
    } else {
      entry.other_expenses += amt;
    }
  }

  const sortedDates = Array.from(byDate.keys()).sort((a, b) => b.localeCompare(a));
  const rows = sortedDates.map((d) => {
    const g = byDate.get(d);
    const totalExpenses =
      g.petrol + g.supermarket + g.worker + g.pesticide + g.tractor + g.other_expenses;
    return {
      date: g.date,
      vegetable: g.vegetablesSet.size ? Array.from(g.vegetablesSet).join(', ') : '-',
      sales: g.sales,
      petrol: g.petrol,
      supermarket: g.supermarket,
      worker: g.worker,
      pesticide: g.pesticide,
      tractor: g.tractor,
      other_expenses: g.other_expenses,
      total_expenses: totalExpenses,
      daily_remaining: g.sales - totalExpenses,
      details: g.detailsList.length ? g.detailsList.join('; ') : '-',
    };
  });

  const totalsRow = {
    date: 'TOTAL',
    vegetable: `${rows.length} day${rows.length === 1 ? '' : 's'}`,
    sales: rows.reduce((s, r) => s + r.sales, 0),
    petrol: rows.reduce((s, r) => s + r.petrol, 0),
    supermarket: rows.reduce((s, r) => s + r.supermarket, 0),
    worker: rows.reduce((s, r) => s + r.worker, 0),
    pesticide: rows.reduce((s, r) => s + r.pesticide, 0),
    tractor: rows.reduce((s, r) => s + r.tractor, 0),
    other_expenses: rows.reduce((s, r) => s + r.other_expenses, 0),
    total_expenses: rows.reduce((s, r) => s + r.total_expenses, 0),
    daily_remaining: rows.reduce((s, r) => s + r.daily_remaining, 0),
    details: '',
  };

  const columns = [
    { key: 'date', header: 'Date', width: 13, align: 'left' },
    { key: 'vegetable', header: 'Vegetable', width: 18, align: 'left' },
    { key: 'sales', header: 'Sales', width: 12, align: 'right', isMoney: true },
    { key: 'petrol', header: 'Petrol', width: 11, align: 'right', isMoney: true },
    { key: 'supermarket', header: 'Supermarket', width: 14, align: 'right', isMoney: true },
    { key: 'worker', header: 'Worker', width: 11, align: 'right', isMoney: true },
    { key: 'pesticide', header: 'Pesticide', width: 12, align: 'right', isMoney: true },
    { key: 'tractor', header: 'Tractor', width: 11, align: 'right', isMoney: true },
    { key: 'other_expenses', header: 'Other Exp', width: 12, align: 'right', isMoney: true },
    { key: 'total_expenses', header: 'Total Exp', width: 13, align: 'right', isMoney: true },
    { key: 'daily_remaining', header: 'Remaining', width: 13, align: 'right', isMoney: true },
    { key: 'details', header: 'Details', width: 26, align: 'left' },
  ];

  const itemizedRows = [
    ...salesRows.map((s) => ({
      date: String(s.date).slice(0, 10),
      type: 'Sale',
      item: s.vegetable_name,
      detail: s.quantity_kg ? `${s.quantity_kg} kg` : '-',
      amount: Number(s.selling_amount || 0),
      notes: s.notes || '-',
    })),
    ...expenseRows
      .filter((e) => !allowedDates || allowedDates.has(String(e.expense_date).slice(0, 10)))
      .map((e) => ({
        date: String(e.expense_date).slice(0, 10),
        type: 'Expense',
        item: e.category,
        detail: formatExpenseDetail(e),
        amount: -Number(e.amount || 0),
        notes: e.description || '-',
      })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  return {
    mode: 'daily',
    title: report || 'VK Agri Friend Financial Report',
    columns,
    rows,
    totalsRow,
    itemizedRows,
  };
}

function formatPdfNumber(num) {
  return Number(num || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

app.get('/api/download/csv', auth, async (req, res) => {
  const payload = await buildReportPayload(req.user.id, req.query);
  const [u] = await pool.query('SELECT full_name FROM users WHERE id=?', [req.user.id]);
  const headers = payload.columns.map((c) => (c.isMoney ? `${c.header} (Rs.)` : c.header));
  const dataRows = payload.rows.map((r) => payload.columns.map((c) => r[c.key]));
  const totalLine = payload.columns.map((c) => payload.totalsRow[c.key]);

  stringify(
    [
      ['VK Agri Friend - Financial Report'],
      ['Report Type', payload.title],
      ['Farmer', u[0].full_name],
      ['Generated', new Date().toLocaleString('en-IN')],
      [],
      headers,
      ...dataRows,
      totalLine,
    ],
    (e, out) => {
      if (e) throw e;
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="vk-agri-friend-report.csv"');
      res.send(out);
    }
  );
});

app.get('/api/download/excel', auth, async (req, res) => {
  const payload = await buildReportPayload(req.user.id, req.query);
  const [u] = await pool.query('SELECT full_name FROM users WHERE id=?', [req.user.id]);
  const wb = new ExcelJS.Workbook();
  wb.creator = 'VK Agri Friend';
  wb.created = new Date();

  const sheetName = payload.mode === 'daily' ? 'Daily Summary' : 'Report';
  const ws = wb.addWorksheet(sheetName);

  const titleRow = ws.addRow(['VK Agri Friend Financial Report']);
  titleRow.font = { bold: true, size: 15, color: { argb: 'FF153D2B' } };
  ws.addRow(['Report Type', payload.title]);
  ws.addRow(['Farmer', u[0].full_name]);
  ws.addRow(['Generated', new Date().toLocaleString('en-IN')]);
  ws.addRow([]);

  const headerRow = ws.addRow(
    payload.columns.map((c) => (c.isMoney ? `${c.header} (Rs.)` : c.header))
  );
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF153D2B' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5CE' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5CE' } },
      left: { style: 'thin', color: { argb: 'FFCBD5CE' } },
      right: { style: 'thin', color: { argb: 'FFCBD5CE' } },
    };
  });

  payload.rows.forEach((r, idx) => {
    const excelRow = ws.addRow(payload.columns.map((c) => r[c.key]));
    excelRow.height = 20;
    excelRow.eachCell((cell, colNumber) => {
      const colDef = payload.columns[colNumber - 1];
      if (colDef.isMoney || colDef.isQty) {
        cell.numFmt = '#,##0.00';
      }
      cell.alignment = { vertical: 'middle', horizontal: colDef.align || 'left', wrapText: true };
      if (idx % 2 === 1) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4F8F5' } };
      }
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8E4' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8E4' } },
        left: { style: 'thin', color: { argb: 'FFE2E8E4' } },
        right: { style: 'thin', color: { argb: 'FFE2E8E4' } },
      };
    });
  });

  const totalRow = ws.addRow(payload.columns.map((c) => payload.totalsRow[c.key]));
  totalRow.font = { bold: true, color: { argb: 'FF153D2B' } };
  totalRow.height = 22;
  totalRow.eachCell((cell, colNumber) => {
    const colDef = payload.columns[colNumber - 1];
    if (colDef.isMoney || colDef.isQty) {
      cell.numFmt = '#,##0.00';
    }
    cell.alignment = { vertical: 'middle', horizontal: colDef.align || 'left' };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2F2E8' } };
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF153D2B' } },
      bottom: { style: 'medium', color: { argb: 'FF153D2B' } },
      left: { style: 'thin', color: { argb: 'FFCBD5CE' } },
      right: { style: 'thin', color: { argb: 'FFCBD5CE' } },
    };
  });

  payload.columns.forEach((col, i) => {
    const maxLen = Math.max(
      col.width,
      col.header.length + 6,
      ...payload.rows.map((r) => String(r[col.key] ?? '').length + 3)
    );
    ws.getColumn(i + 1).width = Math.min(maxLen, 36);
  });

  if (payload.itemizedRows && payload.itemizedRows.length) {
    const ws2 = wb.addWorksheet('Itemized Transactions');
    const h2 = ws2.addRow(['Date', 'Type', 'Category / Vegetable', 'Detail (Qty / Workers / Pesticide / Kalapai)', 'Amount (Rs.)', 'Notes']);
    h2.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    h2.height = 24;
    h2.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF153D2B' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
    });
    payload.itemizedRows.forEach((item) => {
      const row = ws2.addRow([item.date, item.type, item.item, item.detail, item.amount, item.notes]);
      row.getCell(5).numFmt = '#,##0.00';
      row.getCell(5).alignment = { horizontal: 'right' };
    });
    ws2.columns = [
      { width: 14 },
      { width: 12 },
      { width: 22 },
      { width: 34 },
      { width: 16 },
      { width: 28 },
    ];
  }

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader('Content-Disposition', 'attachment; filename="vk-agri-friend-report.xlsx"');
  await wb.xlsx.write(res);
  res.end();
});

app.get('/api/download/pdf', auth, async (req, res) => {
  const payload = await buildReportPayload(req.user.id, req.query);
  const [u] = await pool.query('SELECT full_name FROM users WHERE id=?', [req.user.id]);

  const doc = new PDFDocument({ margin: 28, size: 'A4', layout: 'landscape' });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename="vk-agri-friend-report.pdf"');
  doc.pipe(res);

  const pageLeft = doc.page.margins.left;
  const usableWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const pageBottom = doc.page.height - doc.page.margins.bottom;

  // Header Banner
  doc.rect(pageLeft, 24, usableWidth, 52).fill('#153d2b');
  doc
    .fillColor('#ffffff')
    .font('Helvetica-Bold')
    .fontSize(18)
    .text('VK Agri Friend - Financial Report', pageLeft + 16, 33, { width: usableWidth - 32 });
  doc
    .font('Helvetica')
    .fontSize(9.5)
    .fillColor('#d8eee0')
    .text(
      `Farmer: ${u[0].full_name}   |   Report: ${payload.title}   |   Generated: ${new Date().toLocaleString('en-IN')}   |   Currency: INR (Rs.)`,
      pageLeft + 16,
      57,
      { width: usableWidth - 32 }
    );

  let y = 88;

  if (payload.mode === 'daily') {
    const kpis = [
      { label: 'Total Vegetable Sales', value: `Rs. ${formatPdfNumber(payload.totalsRow.sales)}`, bg: '#eaf7ef', fg: '#166534' },
      { label: 'Total Expenses', value: `Rs. ${formatPdfNumber(payload.totalsRow.total_expenses)}`, bg: '#fef2f2', fg: '#991b1b' },
      { label: 'Net Remaining', value: `Rs. ${formatPdfNumber(payload.totalsRow.daily_remaining)}`, bg: '#eef6ff', fg: '#1e3a8a' },
    ];
    const boxGap = 12;
    const boxW = (usableWidth - boxGap * 2) / 3;
    kpis.forEach((k, i) => {
      const bx = pageLeft + i * (boxW + boxGap);
      doc.rect(bx, y, boxW, 40).fillAndStroke(k.bg, '#dce5de');
      doc.fillColor('#4b5563').font('Helvetica').fontSize(8.5).text(k.label, bx + 10, y + 7, { width: boxW - 20 });
      doc.fillColor(k.fg).font('Helvetica-Bold').fontSize(13).text(k.value, bx + 10, y + 20, { width: boxW - 20 });
    });
    y += 52;
  }

  // Scale column widths proportionally to fit usableWidth cleanly
  const pdfCols =
    payload.mode === 'daily'
      ? [
          { key: 'date', header: 'Date', w: 62, align: 'left' },
          { key: 'vegetable', header: 'Vegetable', w: 78, align: 'left' },
          { key: 'sales', header: 'Sales', w: 58, align: 'right', isMoney: true },
          { key: 'petrol', header: 'Petrol', w: 52, align: 'right', isMoney: true },
          { key: 'supermarket', header: 'Supermkt', w: 58, align: 'right', isMoney: true },
          { key: 'worker', header: 'Worker', w: 54, align: 'right', isMoney: true },
          { key: 'pesticide', header: 'Pesticide', w: 58, align: 'right', isMoney: true },
          { key: 'tractor', header: 'Tractor', w: 54, align: 'right', isMoney: true },
          { key: 'other_expenses', header: 'Other', w: 52, align: 'right', isMoney: true },
          { key: 'total_expenses', header: 'Total Exp', w: 62, align: 'right', isMoney: true },
          { key: 'daily_remaining', header: 'Remaining', w: 66, align: 'right', isMoney: true },
          { key: 'details', header: 'Details', w: 132, align: 'left' },
        ]
      : payload.columns.map((c, idx) => ({
          ...c,
          w: Math.floor((usableWidth * c.width) / payload.columns.reduce((s, col) => s + col.width, 0)),
          isLast: idx === payload.columns.length - 1,
        }));

  const rawWidth = pdfCols.reduce((s, c) => s + c.w, 0);
  const scale = usableWidth / rawWidth;
  pdfCols.forEach((c) => {
    c.w = c.w * scale;
  });

  function drawTableHeader(topY) {
    const headerH = 24;
    doc.rect(pageLeft, topY, usableWidth, headerH).fill('#153d2b');
    let cx = pageLeft;
    doc.font('Helvetica-Bold').fontSize(8.2).fillColor('#ffffff');
    pdfCols.forEach((c) => {
      doc.text(c.header, cx + 4, topY + 7, { width: c.w - 8, align: c.align === 'right' ? 'right' : 'left' });
      cx += c.w;
    });
    return topY + headerH;
  }

  function formatCellValue(row, col) {
    const val = row[col.key];
    if (col.isMoney) return formatPdfNumber(val);
    if (col.isQty) return val ? formatPdfNumber(val) : '0';
    return String(val ?? '-');
  }

  function drawRow(row, topY, { isEven = false, isTotal = false } = {}) {
    doc.font(isTotal ? 'Helvetica-Bold' : 'Helvetica').fontSize(8);
    let maxH = 20;
    pdfCols.forEach((c) => {
      const txt = formatCellValue(row, c);
      const h = doc.heightOfString(txt, { width: c.w - 8 }) + 10;
      if (h > maxH) maxH = h;
    });

    if (topY + maxH > pageBottom) {
      doc.addPage();
      topY = drawTableHeader(doc.page.margins.top);
      doc.font(isTotal ? 'Helvetica-Bold' : 'Helvetica').fontSize(8);
    }

    const bg = isTotal ? '#e2f2e8' : isEven ? '#f5f9f6' : '#ffffff';
    doc.rect(pageLeft, topY, usableWidth, maxH).fill(bg);

    let cx = pageLeft;
    pdfCols.forEach((c) => {
      doc.rect(cx, topY, c.w, maxH).strokeColor('#d7e2db').lineWidth(0.5).stroke();
      const txt = formatCellValue(row, c);
      let textColor = isTotal ? '#153d2b' : '#1f2937';
      if (!isTotal && c.key === 'daily_remaining') {
        textColor = Number(row[c.key]) < 0 ? '#b91c1c' : '#15803d';
      }
      doc
        .fillColor(textColor)
        .font(isTotal || c.key === 'daily_remaining' ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(8)
        .text(txt, cx + 4, topY + 6, {
          width: c.w - 8,
          align: c.align === 'right' ? 'right' : 'left',
        });
      cx += c.w;
    });

    return topY + maxH;
  }

  y = drawTableHeader(y);

  if (!payload.rows.length) {
    doc.rect(pageLeft, y, usableWidth, 28).strokeColor('#d7e2db').stroke();
    doc
      .fillColor('#6b7280')
      .font('Helvetica')
      .fontSize(9)
      .text('No records found for the selected filters.', pageLeft, y + 9, {
        width: usableWidth,
        align: 'center',
      });
  } else {
    payload.rows.forEach((r, idx) => {
      y = drawRow(r, y, { isEven: idx % 2 === 1 });
    });
    y = drawRow(payload.totalsRow, y, { isTotal: true });
  }

  doc.end();
});

app.use((e, req, res, next) => {
  console.error(e);
  res.status(500).json({ message: e.message || 'Server error' });
});

const port = process.env.PORT || 5000;
if (!process.env.VERCEL) {
  app.listen(port, () => console.log(`VK Agri Friend API running on http://localhost:${port}`));
}

module.exports = app;
