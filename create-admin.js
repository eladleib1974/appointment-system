// Script to create first admin user
// Usage: node create-admin.js <username> <password> [email] [shop_id]

require('dotenv').config();
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcrypt');

const BCRYPT_ROUNDS = parseInt(process.env.BCRYPT_ROUNDS) || 10;

const db = new sqlite3.Database('./booking.db');

// Ensure users table exists
function ensureUsersTable() {
  return new Promise((resolve, reject) => {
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
    )`, (err) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

async function createAdmin(username, password, email = null, shopId = null) {
  return new Promise((resolve, reject) => {
    // Check if user already exists
    db.get('SELECT id FROM users WHERE username = ?', [username], async (err, row) => {
      if (err) {
        return reject(err);
      }
      
      if (row) {
        return reject(new Error('שם המשתמש כבר קיים'));
      }
      
      try {
        // Hash password
        const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
        
        // Create user
        db.run(
          'INSERT INTO users (username, email, password_hash, shop_id, role) VALUES (?, ?, ?, ?, ?)',
          [username, email, passwordHash, shopId, 'admin'],
          function(err) {
            if (err) {
              return reject(err);
            }
            
            console.log('✅ משתמש נוצר בהצלחה!');
            console.log(`   ID: ${this.lastID}`);
            console.log(`   שם משתמש: ${username}`);
            console.log(`   אימייל: ${email || 'לא צוין'}`);
            console.log(`   תפקיד: admin`);
            console.log(`   עסק ID: ${shopId || 'לא צוין'}`);
            console.log('');
            console.log('🔐 פרטי התחברות:');
            console.log(`   שם משתמש: ${username}`);
            console.log(`   סיסמה: ${password}`);
            console.log('');
            console.log('🌐 התחבר ב: http://localhost:8001/login.html');
            
            resolve({
              id: this.lastID,
              username,
              email,
              shop_id: shopId,
              role: 'admin'
            });
          }
        );
      } catch (error) {
        reject(error);
      }
    });
  });
}

// Get command line arguments
const args = process.argv.slice(2);

if (args.length < 2) {
  console.log('📝 יצירת משתמש מנהל ראשון');
  console.log('');
  console.log('שימוש:');
  console.log('  node create-admin.js <username> <password> [email] [shop_id]');
  console.log('');
  console.log('דוגמאות:');
  console.log('  node create-admin.js admin mypassword123');
  console.log('  node create-admin.js admin mypassword123 admin@example.com');
  console.log('  node create-admin.js admin mypassword123 admin@example.com 1');
  console.log('');
  process.exit(1);
}

const username = args[0];
const password = args[1];
const email = args[2] || null;
const shopId = args[3] ? parseInt(args[3]) : null;

// First ensure table exists, then create admin
ensureUsersTable()
  .then(() => createAdmin(username, password, email, shopId))
  .then(() => {
    db.close();
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ שגיאה:', error.message);
    db.close();
    process.exit(1);
  });

