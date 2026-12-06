const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const dbDirectory = process.env.VERCEL ? '/tmp' : path.join(__dirname, '..', 'data');
const dbPath = process.env.DB_PATH
  ? path.resolve(path.join(__dirname, '..'), process.env.DB_PATH)
  : path.join(dbDirectory, 'agriledger.sqlite');

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new DatabaseSync(dbPath);
db.exec('PRAGMA foreign_keys = ON');

const EXPENSE_CATEGORIES = [
  'Petrol',
  'Supermarket',
  'Worker',
  'Pesticide',
  'Tractor',
  'Transportation',
  'Food',
  'Vehicle Maintenance',
  'Other',
];

const KALAPAI_TYPES = ['Rotavator', '9 Kalapai', '5 Kalapai', 'Par Kalapai'];

const EXPENSES_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    expense_date TEXT NOT NULL,
    category TEXT NOT NULL CHECK(category IN ('Petrol','Supermarket','Worker','Pesticide','Tractor','Transportation','Food','Vehicle Maintenance','Other')),
    amount REAL NOT NULL,
    worker_count INTEGER,
    pesticide_type TEXT,
    kalapai_type TEXT,
    description TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )
`;

function migrateExpensesTableIfNeeded() {
  const tableRow = db
    .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='expenses'")
    .get();

  if (!tableRow) {
    db.exec(EXPENSES_TABLE_SQL);
    db.exec('CREATE INDEX IF NOT EXISTS idx_expenses_user_date ON expenses(user_id, expense_date);');
    return;
  }

  const sql = tableRow.sql || '';
  const hasNewSchema =
    sql.includes("'Worker'") &&
    sql.includes("'Pesticide'") &&
    sql.includes("'Tractor'") &&
    sql.includes('worker_count') &&
    sql.includes('pesticide_type') &&
    sql.includes('kalapai_type');

  if (hasNewSchema) {
    db.exec('CREATE INDEX IF NOT EXISTS idx_expenses_user_date ON expenses(user_id, expense_date);');
    return;
  }

  db.exec('PRAGMA foreign_keys = OFF');
  try {
    db.exec('BEGIN IMMEDIATE');
    db.exec(`
      CREATE TABLE expenses_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        expense_date TEXT NOT NULL,
        category TEXT NOT NULL CHECK(category IN ('Petrol','Supermarket','Worker','Pesticide','Tractor','Transportation','Food','Vehicle Maintenance','Other')),
        amount REAL NOT NULL,
        worker_count INTEGER,
        pesticide_type TEXT,
        kalapai_type TEXT,
        description TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
      INSERT INTO expenses_new (id, user_id, expense_date, category, amount, description, created_at)
      SELECT id, user_id, expense_date, category, amount, description, created_at FROM expenses;
      DROP TABLE expenses;
      ALTER TABLE expenses_new RENAME TO expenses;
      CREATE INDEX IF NOT EXISTS idx_expenses_user_date ON expenses(user_id, expense_date);
      COMMIT;
    `);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }
}

function initializeDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      mobile_number TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);

    CREATE TABLE IF NOT EXISTS vegetables (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      vegetable_name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, vegetable_name),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      vegetable_id INTEGER NOT NULL,
      sale_date TEXT NOT NULL,
      selling_amount REAL NOT NULL,
      quantity_kg REAL,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (vegetable_id) REFERENCES vegetables(id) ON DELETE RESTRICT
    );
    CREATE INDEX IF NOT EXISTS idx_sales_user_date ON sales(user_id, sale_date);
  `);

  migrateExpensesTableIfNeeded();
}

function query(sql, params = []) {
  const statement = db.prepare(sql);
  if (/^\s*(SELECT|PRAGMA|WITH)\b/i.test(sql)) {
    return [statement.all(...params)];
  }
  const result = statement.run(...params);
  return [{ insertId: Number(result.lastInsertRowid), affectedRows: Number(result.changes) }];
}

module.exports = {
  db,
  dbPath,
  initializeDatabase,
  query,
  EXPENSE_CATEGORIES,
  KALAPAI_TYPES,
};
