require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { initializeDatabase, dbPath } = require('./database');

try {
  initializeDatabase();
  console.log(`SQLite database created successfully at ${dbPath}`);
} catch (error) {
  console.error(error);
  process.exit(1);
}
