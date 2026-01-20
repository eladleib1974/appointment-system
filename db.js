// Database connection handler - supports both SQLite and PostgreSQL
const sqlite3 = require('sqlite3').verbose();
const { Pool } = require('pg');

let db = null;
let dbType = 'sqlite'; // 'sqlite' or 'postgres'

function normalizeSql(sql) {
  if (dbType !== 'postgres') return sql;
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
}

function withReturningId(sql) {
  if (dbType !== 'postgres') return sql;
  if (/^\s*insert\s+into/i.test(sql) && !/returning\s+/i.test(sql)) {
    return `${sql} RETURNING id`;
  }
  return sql;
}

// Initialize database connection
function initDatabase() {
  const DATABASE_URL = process.env.DATABASE_URL;
  
  // If DATABASE_URL is set, use PostgreSQL
  if (DATABASE_URL && DATABASE_URL.startsWith('postgres')) {
    dbType = 'postgres';
    db = new Pool({
      connectionString: DATABASE_URL,
      ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
    });
    console.log('✅ Connected to PostgreSQL database');
    return initPostgresTables();
  } else {
    // Use SQLite as fallback
    dbType = 'sqlite';
    db = new sqlite3.Database('./booking.db');
    console.log('✅ Connected to SQLite database');
    return initSqliteTables();
  }
}

// Initialize SQLite tables
function initSqliteTables() {
  return new Promise((resolve, reject) => {
    db.serialize(() => {
      // Shops table
      db.run(`CREATE TABLE IF NOT EXISTS shops (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        slug TEXT,
        timezone TEXT DEFAULT 'Asia/Jerusalem',
        business_type TEXT DEFAULT 'general',
        address TEXT,
        phone TEXT,
        email TEXT,
        website TEXT,
        logo_url TEXT,
        brand_color TEXT DEFAULT '#007cba',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);

      // Customers table
      db.run(`CREATE TABLE IF NOT EXISTS customers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        shop_id INTEGER,
        name TEXT NOT NULL,
        phone TEXT,
        email TEXT,
        birth_date TEXT,
        notes TEXT,
        total_appointments INTEGER DEFAULT 0,
        last_appointment TEXT,
        customer_since DATETIME DEFAULT CURRENT_TIMESTAMP,
        status TEXT DEFAULT 'active'
      )`);

      // Availabilities table
      db.run(`CREATE TABLE IF NOT EXISTS availabilities (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        shop_id INTEGER,
        day_of_week INTEGER, -- 0 Sun .. 6 Sat
        start_time TEXT, -- "09:00"
        end_time TEXT,   -- "17:00"
        slot_minutes INTEGER DEFAULT 30
      )`);

      // Create staff/barbers table - supports any type of business
      db.run(`CREATE TABLE IF NOT EXISTS barbers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        shop_id INTEGER,
        name TEXT NOT NULL,
        phone TEXT,
        email TEXT,
        specialties TEXT, -- JSON array of specialties/services
        work_days TEXT DEFAULT '1,2,3,4,5', -- 0=Sunday, 1=Monday... 6=Saturday
        start_time TEXT DEFAULT '09:00',
        end_time TEXT DEFAULT '17:00',
        break_start TEXT, -- e.g. '13:00'
        break_end TEXT,   -- e.g. '14:00'
        status TEXT DEFAULT 'active',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);

      // Settings table
      db.run(`CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);

      // Bookings table
      db.run(`CREATE TABLE IF NOT EXISTS bookings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        shop_id INTEGER,
        barber_id INTEGER, -- staff member assigned to this booking
        customer_id INTEGER,
        customer_name TEXT,
        customer_phone TEXT,
        customer_email TEXT,
        start_iso TEXT NOT NULL,
        end_iso TEXT,
        service_type TEXT DEFAULT 'general',
        notes TEXT,
        price DECIMAL(10,2),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        status TEXT DEFAULT 'confirmed',
        reminder_sent BOOLEAN DEFAULT 0,
        calendar_event_id TEXT
      )`);

      db.run(`CREATE TABLE IF NOT EXISTS services (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        shop_id INTEGER,
        name TEXT NOT NULL,
        description TEXT,
        duration_minutes INTEGER DEFAULT 30,
        price DECIMAL(10,2),
        color TEXT DEFAULT '#007cba',
        active BOOLEAN DEFAULT 1
      )`);

      db.run(`CREATE TABLE IF NOT EXISTS calendar_integrations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        shop_id INTEGER,
        provider TEXT, -- 'google', 'outlook'
        calendar_id TEXT,
        access_token TEXT,
        refresh_token TEXT,
        expires_at DATETIME,
        active BOOLEAN DEFAULT 1
      )`);

      db.run(`CREATE TABLE IF NOT EXISTS support_tickets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        shop_id INTEGER,
        subject TEXT NOT NULL,
        description TEXT,
        status TEXT DEFAULT 'open',
        priority TEXT DEFAULT 'medium',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        resolved_at DATETIME
      )`);

      // Security: Users table for authentication
      db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        shop_id INTEGER,
        username TEXT UNIQUE NOT NULL,
        email TEXT UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT DEFAULT 'admin',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        last_login DATETIME,
        is_active BOOLEAN DEFAULT 1,
        FOREIGN KEY (shop_id) REFERENCES shops (id)
      )`);

      resolve();
    });
  });
}

// Initialize PostgreSQL tables
async function initPostgresTables() {
  const client = await db.connect();
  try {
    // Shops table
    await client.query(`CREATE TABLE IF NOT EXISTS shops (
      id SERIAL PRIMARY KEY,
      name TEXT,
      slug TEXT,
      timezone TEXT DEFAULT 'Asia/Jerusalem',
      business_type TEXT DEFAULT 'general',
      address TEXT,
      phone TEXT,
      email TEXT,
      website TEXT,
      logo_url TEXT,
      brand_color TEXT DEFAULT '#007cba',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    // Customers table
    await client.query(`CREATE TABLE IF NOT EXISTS customers (
      id SERIAL PRIMARY KEY,
      shop_id INTEGER,
      name TEXT NOT NULL,
      phone TEXT,
      email TEXT,
      birth_date TEXT,
      notes TEXT,
      total_appointments INTEGER DEFAULT 0,
      last_appointment TEXT,
      customer_since TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      status TEXT DEFAULT 'active'
    )`);

    // Availabilities table
    await client.query(`CREATE TABLE IF NOT EXISTS availabilities (
      id SERIAL PRIMARY KEY,
      shop_id INTEGER,
      day_of_week INTEGER, -- 0 Sun .. 6 Sat
      start_time TEXT, -- "09:00"
      end_time TEXT,   -- "17:00"
      slot_minutes INTEGER DEFAULT 30
    )`);

    // Barbers table
    await client.query(`CREATE TABLE IF NOT EXISTS barbers (
      id SERIAL PRIMARY KEY,
      shop_id INTEGER,
      name TEXT NOT NULL,
      phone TEXT,
      email TEXT,
      specialties TEXT, -- JSON array of specialties/services
      work_days TEXT DEFAULT '1,2,3,4,5', -- 0=Sunday, 1=Monday... 6=Saturday
      start_time TEXT DEFAULT '09:00',
      end_time TEXT DEFAULT '17:00',
      break_start TEXT, -- e.g. '13:00'
      break_end TEXT,   -- e.g. '14:00'
      status TEXT DEFAULT 'active',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    // Settings table
    await client.query(`CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    // Bookings table
    await client.query(`CREATE TABLE IF NOT EXISTS bookings (
      id SERIAL PRIMARY KEY,
      shop_id INTEGER,
      barber_id INTEGER, -- staff member assigned to this booking
      customer_id INTEGER,
      customer_name TEXT,
      customer_phone TEXT,
      customer_email TEXT,
      start_iso TEXT NOT NULL,
      end_iso TEXT,
      service_type TEXT DEFAULT 'general',
      notes TEXT,
      price DECIMAL(10,2),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      status TEXT DEFAULT 'confirmed',
      reminder_sent BOOLEAN DEFAULT FALSE,
      calendar_event_id TEXT
    )`);

    await client.query(`CREATE TABLE IF NOT EXISTS services (
      id SERIAL PRIMARY KEY,
      shop_id INTEGER,
      name TEXT NOT NULL,
      description TEXT,
      duration_minutes INTEGER DEFAULT 30,
      price DECIMAL(10,2),
      color TEXT DEFAULT '#007cba',
      active BOOLEAN DEFAULT TRUE
    )`);

    await client.query(`CREATE TABLE IF NOT EXISTS calendar_integrations (
      id SERIAL PRIMARY KEY,
      shop_id INTEGER,
      provider TEXT, -- 'google', 'outlook'
      calendar_id TEXT,
      access_token TEXT,
      refresh_token TEXT,
      expires_at TIMESTAMP,
      active BOOLEAN DEFAULT TRUE
    )`);

    await client.query(`CREATE TABLE IF NOT EXISTS support_tickets (
      id SERIAL PRIMARY KEY,
      shop_id INTEGER,
      subject TEXT NOT NULL,
      description TEXT,
      status TEXT DEFAULT 'open',
      priority TEXT DEFAULT 'medium',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      resolved_at TIMESTAMP
    )`);

    // Security: Users table for authentication
    await client.query(`CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      shop_id INTEGER,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT DEFAULT 'admin',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      last_login TIMESTAMP,
      is_active BOOLEAN DEFAULT TRUE,
      FOREIGN KEY (shop_id) REFERENCES shops (id)
    )`);

    console.log('✅ PostgreSQL tables initialized');
  } catch (error) {
    console.error('Error initializing PostgreSQL tables:', error);
    throw error;
  } finally {
    client.release();
  }
}

// Database query helper - works with both SQLite and PostgreSQL
function query(sql, params = []) {
  if (dbType === 'postgres') {
    return db.query(normalizeSql(sql), params);
  } else {
    return new Promise((resolve, reject) => {
      db.all(sql, params, (err, rows) => {
        if (err) reject(err);
        else resolve({ rows });
      });
    });
  }
}

// Database get helper - returns single row
function get(sql, params = []) {
  if (dbType === 'postgres') {
    return db.query(normalizeSql(sql), params).then(result => result.rows[0] || null);
  } else {
    return new Promise((resolve, reject) => {
      db.get(sql, params, (err, row) => {
        if (err) reject(err);
        else resolve(row || null);
      });
    });
  }
}

// Database run helper - for INSERT/UPDATE/DELETE
function run(sql, params = []) {
  if (dbType === 'postgres') {
    const normalizedSql = withReturningId(normalizeSql(sql));
    return db.query(normalizedSql, params).then(result => ({
      lastID: result.rows[0]?.id || null,
      changes: result.rowCount || 0
    }));
  } else {
    return new Promise((resolve, reject) => {
      db.run(sql, params, function(err) {
        if (err) reject(err);
        else resolve({
          lastID: this.lastID,
          changes: this.changes
        });
      });
    });
  }
}

// Close database connection
function close() {
  if (dbType === 'postgres') {
    return db.end();
  } else {
    return new Promise((resolve) => {
      db.close(resolve);
    });
  }
}

// Create a db object that mimics SQLite interface for backward compatibility
const dbWrapper = {
  run: function(sql, params, callback) {
    if (typeof params === 'function') {
      callback = params;
      params = [];
    }
    
    run(sql, params || [])
      .then(result => {
        if (callback) {
          // SQLite callback signature: callback(err) with this.lastID/this.changes
          callback.call(
            { lastID: result.lastID, changes: result.changes },
            null
          );
        }
      })
      .catch(err => {
        if (callback) {
          callback.call({ lastID: null, changes: 0 }, err);
        }
      });
    
    // Return object with lastID property (for SQLite compatibility)
    return {
      lastID: null,
      changes: 0
    };
  },
  
  get: function(sql, params, callback) {
    if (typeof params === 'function') {
      callback = params;
      params = [];
    }
    
    get(sql, params || [])
      .then(row => {
        if (callback) callback(null, row);
      })
      .catch(err => {
        if (callback) callback(err);
      });
  },
  
  all: function(sql, params, callback) {
    if (typeof params === 'function') {
      callback = params;
      params = [];
    }
    
    query(sql, params || [])
      .then(result => {
        if (callback) callback(null, result.rows || []);
      })
      .catch(err => {
        if (callback) callback(err);
      });
  },
  
  serialize: function(callback) {
    // PostgreSQL doesn't need serialize, but we support it for compatibility
    if (callback) callback();
  },
  
  prepare: function(sql) {
    // Return a prepared statement wrapper
    return {
      run: function(params, callback) {
        return dbWrapper.run(sql, params, callback);
      },
      finalize: function() {
        // No-op for PostgreSQL
      }
    };
  }
};

module.exports = {
  initDatabase,
  query,
  get,
  run,
  close,
  db: dbWrapper, // Export wrapper instead of raw db
  dbType
};

