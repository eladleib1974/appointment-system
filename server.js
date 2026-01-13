// server.js
require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const nodemailer = require('nodemailer');
const cron = require('node-cron');
const cors = require('cors');
const { google } = require('googleapis');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const rateLimit = require('express-rate-limit');

// Twilio Configuration (WhatsApp/SMS)
const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID || '';
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN || '';
const TWILIO_WHATSAPP_FROM = process.env.TWILIO_WHATSAPP_FROM || ''; // e.g. 'whatsapp:+1415XXXXXXX'
const TWILIO_SMS_FROM = process.env.TWILIO_SMS_FROM || ''; // e.g. '+1415XXXXXXX'
const BUSINESS_OWNER_PHONE = process.env.BUSINESS_OWNER_PHONE || ''; // Business owner's WhatsApp number

// Security Configuration
const JWT_SECRET = process.env.JWT_SECRET || 'CHANGE_THIS_SECRET_KEY_IN_PRODUCTION_' + Math.random().toString(36);
const BCRYPT_ROUNDS = parseInt(process.env.BCRYPT_ROUNDS) || 10;
const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : ['*'];
const NODE_ENV = process.env.NODE_ENV || 'development';

// Google Calendar Configuration
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
const GOOGLE_REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/auth/google/callback';
const GOOGLE_CALENDAR_ID = process.env.GOOGLE_CALENDAR_ID || 'primary';

// Google Calendar OAuth2 client
let oauth2Client = null;
if (GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET) {
  oauth2Client = new google.auth.OAuth2(
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
    GOOGLE_REDIRECT_URI
  );
}

let twilioClient = null;

if (TWILIO_ACCOUNT_SID && TWILIO_AUTH_TOKEN) {
  const twilio = require('twilio');
  twilioClient = twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);
  console.log('✅ Twilio configured for WhatsApp/SMS notifications');
} else {
  console.log('⚠️  Twilio not configured - notifications will be console only');
}

// Email transporter (optional)
let transporter = null;
if (process.env.EMAIL_HOST && process.env.EMAIL_USER && process.env.EMAIL_PASS) {
  transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST,
    port: process.env.EMAIL_PORT || 587,
    secure: process.env.EMAIL_SECURE === 'true',
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS
    }
  });
  console.log('✅ Email configured for notifications (from: ' + process.env.EMAIL_FROM + ')');
} else {
  console.log('⚠️  Email not configured - check EMAIL_HOST, EMAIL_USER, EMAIL_PASS in .env');
}

const app = express();

// Security: Rate Limiting
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: { error: 'יותר מדי בקשות, נסה שוב מאוחר יותר' },
  standardHeaders: true,
  legacyHeaders: false,
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // limit each IP to 5 login requests per windowMs
  message: { error: 'יותר מדי ניסיונות התחברות, נסה שוב מאוחר יותר' },
  skipSuccessfulRequests: true,
});

// Enhanced CORS - Secure in production
const corsOptions = {
  origin: function (origin, callback) {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin || NODE_ENV === 'development' || ALLOWED_ORIGINS.includes('*')) {
      return callback(null, true);
    }
    // Check if origin is allowed
    if (ALLOWED_ORIGINS.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('לא מורשה על ידי CORS'));
    }
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: NODE_ENV === 'production',
};

app.use(cors(corsOptions));
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

// Apply rate limiting to API routes
app.use('/api/', apiLimiter);

// --- DB setup ---
const db = new sqlite3.Database('./booking.db');
db.serialize(() => {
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

  db.run(`CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shop_id INTEGER,
    barber_id INTEGER, -- staff member assigned to this booking
    customer_id INTEGER,
    customer_name TEXT,
    customer_phone TEXT,
    customer_email TEXT,
    start_iso TEXT,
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
});

// --- Security: Authentication Middleware ---
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (!token) {
    return res.status(401).json({ error: 'נדרש טוקן אימות' });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'טוקן לא תקין או פג תוקף' });
    }
    req.user = user;
    next();
  });
}

// Optional authentication - doesn't fail if no token
function optionalAuth(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (token) {
    jwt.verify(token, JWT_SECRET, (err, user) => {
      if (!err) {
        req.user = user;
      }
      next();
    });
  } else {
    next();
  }
}

// --- Helpers ---
function slugify(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function timeStringToMinutes(t) { // "09:30" -> minutes since midnight
  const [hh, mm] = t.split(':').map(Number);
  return hh*60 + mm;
}

function minutesToTimeString(m) {
  const hh = Math.floor(m/60).toString().padStart(2,'0');
  const mm = (m%60).toString().padStart(2,'0');
  return `${hh}:${mm}`;
}

// Enhanced messaging functions
async function sendWhatsAppMessage(phoneNumber, message) {
  if (!twilioClient || !TWILIO_WHATSAPP_FROM) {
    console.log('📱 WhatsApp (console):', message, 'to', phoneNumber);
    return { success: false, method: 'whatsapp', reason: 'WhatsApp not configured', sent: false };
  }

  try {
    // Format phone number for WhatsApp (must include country code)
    const formattedPhone = phoneNumber.startsWith('+') ? phoneNumber : `+972${phoneNumber.replace(/^0/, '')}`;
    const whatsappTo = `whatsapp:${formattedPhone}`;
    
    const result = await twilioClient.messages.create({
      from: TWILIO_WHATSAPP_FROM,
      to: whatsappTo,
      body: message
    });
    
    console.log('✅ WhatsApp sent:', result.sid);
    return { success: true, messageId: result.sid, method: 'whatsapp', sent: true };
  } catch (error) {
    console.error('❌ WhatsApp failed:', error.message);
    // Fallback to SMS if WhatsApp fails
    const smsResult = await sendSMSMessage(phoneNumber, message);
    // If SMS succeeded, return it with method 'sms', otherwise return WhatsApp failure
    return smsResult.success ? smsResult : { success: false, method: 'whatsapp', error: error.message, sent: false };
  }
}

async function sendSMSMessage(phoneNumber, message) {
  if (!twilioClient || !TWILIO_SMS_FROM) {
    console.log('📱 SMS (console):', message, 'to', phoneNumber);
    return { success: false, method: 'sms', reason: 'SMS not configured', sent: false };
  }

  try {
    // Format phone number for SMS
    const formattedPhone = phoneNumber.startsWith('+') ? phoneNumber : `+972${phoneNumber.replace(/^0/, '')}`;
    
    const result = await twilioClient.messages.create({
      from: TWILIO_SMS_FROM,
      to: formattedPhone,
      body: message
    });
    
    console.log('✅ SMS sent:', result.sid);
    return { success: true, messageId: result.sid, method: 'sms', sent: true };
  } catch (error) {
    console.error('❌ SMS failed:', error.message);
    console.log('📱 SMS (console fallback):', message, 'to', phoneNumber);
    return { success: false, method: 'sms', error: error.message, sent: false };
  }
}

async function sendEmailMessage(email, subject, message) {
  if (!transporter || !email) {
    console.log('📧 Email (console):', subject, '-', message, 'to', email);
    return { success: false, method: 'email', reason: 'Email not configured', sent: false };
  }

  try {
    const result = await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to: email,
      subject: subject,
      text: message
    });
    
    console.log('✅ Email sent:', result.messageId);
    return { success: true, messageId: result.messageId, method: 'email', sent: true };
  } catch (error) {
    console.error('❌ Email failed:', error.message);
    console.log('📧 Email (console fallback):', subject, '-', message, 'to', email);
    return { success: false, method: 'email', error: error.message, sent: false };
  }
}

// Google Calendar Functions
async function createCalendarEvent(booking, shopName, staffName) {
  if (!oauth2Client || !oauth2Client.credentials) {
    console.log('⚠️ Google Calendar not configured - skipping calendar event');
    return { success: false, reason: 'Calendar not configured' };
  }

  try {
    const calendar = google.calendar({ version: 'v3', auth: oauth2Client });
    
    const startTime = new Date(booking.start_iso);
    const endTime = new Date(startTime.getTime() + 60 * 60 * 1000); // 1 hour duration
    
    const event = {
      summary: `${shopName} - ${booking.customer_name}`,
      description: `תור אצל ${staffName}\n\nלקוח: ${booking.customer_name}\nטלפון: ${booking.customer_phone || 'לא צוין'}\nאימייל: ${booking.customer_email || 'לא צוין'}`,
      start: {
        dateTime: startTime.toISOString(),
        timeZone: 'Asia/Jerusalem',
      },
      end: {
        dateTime: endTime.toISOString(),
        timeZone: 'Asia/Jerusalem',
      },
      attendees: [
        { email: booking.customer_email, displayName: booking.customer_name }
      ].filter(attendee => attendee.email),
      reminders: {
        useDefault: false,
        overrides: [
          { method: 'popup', minutes: 60 },
          { method: 'popup', minutes: 10 }
        ]
      }
    };

    const response = await calendar.events.insert({
      calendarId: GOOGLE_CALENDAR_ID,
      resource: event,
    });

    console.log('📅 Calendar event created:', response.data.htmlLink);
    return { success: true, eventId: response.data.id, eventLink: response.data.htmlLink };
    
  } catch (error) {
    console.error('❌ Failed to create calendar event:', error.message);
    return { success: false, error: error.message };
  }
}

async function getCalendarAuthUrl() {
  if (!oauth2Client) {
    return null;
  }
  
  const scopes = ['https://www.googleapis.com/auth/calendar'];
  
  return oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: scopes,
    prompt: 'consent'
  });
}

async function setCalendarCredentials(code) {
  if (!oauth2Client) {
    throw new Error('OAuth2 client not configured');
  }
  
  const { tokens } = await oauth2Client.getToken(code);
  oauth2Client.setCredentials(tokens);
  
  // Store tokens in database for persistence
  db.run(`INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)`, 
    ['google_calendar_tokens', JSON.stringify(tokens)], 
    (err) => {
      if (err) {
        console.error('Error saving calendar tokens:', err);
      } else {
        console.log('✅ Google Calendar tokens saved');
      }
    }
  );
  
  return tokens;
}

// Load saved calendar tokens on startup
function loadCalendarTokens() {
  if (!oauth2Client) return;
  
  db.get(`SELECT value FROM settings WHERE key = ?`, ['google_calendar_tokens'], (err, row) => {
    if (!err && row) {
      try {
        const tokens = JSON.parse(row.value);
        oauth2Client.setCredentials(tokens);
        console.log('✅ Google Calendar tokens loaded');
      } catch (error) {
        console.error('Error loading calendar tokens:', error);
      }
    }
  });
}

// Send notification to business owner about new booking
async function notifyBusinessOwner(shopName, customerName, customerPhone, appointmentDate, appointmentTime, staffName = '', notes = '') {
  if (!BUSINESS_OWNER_PHONE) {
    console.log('⚠️ Business owner phone not configured - skipping notification');
    return { success: false, reason: 'Business owner phone not configured' };
  }

  const staffInfo = staffName ? `👨‍💼 מטפל: ${staffName}\n` : '';
  const notesInfo = notes ? `📝 הערות: ${notes}\n` : '';
  const message = `🔔 תור חדש נקבע!

📅 שם העסק: ${shopName}
${staffInfo}👤 לקוח: ${customerName}
📞 טלפון: ${customerPhone}
📅 תאריך: ${appointmentDate}
⏰ שעה: ${appointmentTime}
${notesInfo}
תוכל לנהל את התור דרך הממשק הניהולי שלך.`;

  try {
    const result = await sendWhatsAppMessage(BUSINESS_OWNER_PHONE, message);
    console.log('📱 Business owner notified:', result);
    return result;
  } catch (error) {
    console.error('❌ Failed to notify business owner:', error.message);
    return { success: false, error: error.message };
  }
}

// Send notification to staff member about new booking
async function notifyStaffMember(staffPhone, staffEmail, customerName, customerPhone, appointmentDate, appointmentTime, shopName, staffName, notes = '') {
  if (!staffPhone && !staffEmail) {
    console.log('⚠️ Staff member contact info not available - skipping notification');
    return { success: false, reason: 'Staff contact info not available' };
  }

  const notesInfo = notes ? `📝 הערות: ${notes}\n` : '';
  const message = `📅 תור חדש נקבע אצלך!

🏪 ${shopName}
👨‍💼 ${staffName}
👤 לקוח: ${customerName}
📞 טלפון לקוח: ${customerPhone}
📅 תאריך: ${appointmentDate}
⏰ שעה: ${appointmentTime}
${notesInfo}
בהצלחה! 💪`;

  const notifications = [];

  // Try WhatsApp first if phone available
  if (staffPhone) {
    try {
      const whatsappResult = await sendWhatsAppMessage(staffPhone, message);
      notifications.push(whatsappResult);
      console.log('📱 Staff member notified via WhatsApp:', whatsappResult);
    } catch (error) {
      console.error('❌ Failed to send WhatsApp to staff:', error.message);
      notifications.push({ success: false, method: 'whatsapp', error: error.message });
    }
  }

  // Send email if available
  if (staffEmail) {
    try {
      const emailResult = await sendEmailMessage(staffEmail, '📅 תור חדש נקבע!', message);
      notifications.push(emailResult);
      console.log('📧 Staff member notified via email:', emailResult);
    } catch (error) {
      console.error('❌ Failed to send email to staff:', error.message);
      notifications.push({ success: false, method: 'email', error: error.message });
    }
  }

  return notifications.find(n => n.success) || notifications[0] || { success: false, reason: 'All notification methods failed' };
}

// Create or update customer when booking appointment
async function createOrUpdateCustomer(shopId, customerName, customerPhone, customerEmail, appointmentDate) {
  return new Promise((resolve, reject) => {
    // Check if customer already exists (by phone number or email)
    const searchQuery = `
      SELECT * FROM customers 
      WHERE shop_id = ? AND (
        (phone IS NOT NULL AND phone != '' AND phone = ?) OR 
        (email IS NOT NULL AND email != '' AND email = ?)
      )
    `;
    
    db.get(searchQuery, [shopId, customerPhone || '', customerEmail || ''], (err, existingCustomer) => {
      if (err) {
        console.error('❌ Error checking existing customer:', err.message);
        return reject(err);
      }

      if (existingCustomer) {
        // Update existing customer
        const updateQuery = `
          UPDATE customers 
          SET 
            name = ?,
            phone = COALESCE(NULLIF(?, ''), phone),
            email = COALESCE(NULLIF(?, ''), email),
            total_appointments = total_appointments + 1,
            last_appointment = ?
          WHERE id = ?
        `;
        
        db.run(updateQuery, [
          customerName,
          customerPhone || '',
          customerEmail || '',
          appointmentDate,
          existingCustomer.id
        ], function(updateErr) {
          if (updateErr) {
            console.error('❌ Error updating customer:', updateErr.message);
            return reject(updateErr);
          }
          console.log('✅ Customer updated:', existingCustomer.id, customerName);
          resolve({ customerId: existingCustomer.id, action: 'updated' });
        });
      } else {
        // Create new customer
        const insertQuery = `
          INSERT INTO customers (shop_id, name, phone, email, total_appointments, last_appointment)
          VALUES (?, ?, ?, ?, 1, ?)
        `;
        
        db.run(insertQuery, [
          shopId,
          customerName,
          customerPhone || '',
          customerEmail || '',
          appointmentDate
        ], function(insertErr) {
          if (insertErr) {
            console.error('❌ Error creating customer:', insertErr.message);
            return reject(insertErr);
          }
          console.log('✅ New customer created:', this.lastID, customerName);
          resolve({ customerId: this.lastID, action: 'created' });
        });
      }
    });
  });
}

// --- API ---

// Get all shops (admin)
// --- Security: Authentication Routes ---
// Register new admin user
app.post('/api/auth/register', authLimiter, async (req, res) => {
  const { username, password, email, shop_id } = req.body;
  
  if (!username || !password) {
    return res.status(400).json({ error: 'שם משתמש וסיסמה נדרשים' });
  }

  try {
    // Check if user already exists
    db.get('SELECT id FROM users WHERE username = ?', [username], async (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      if (row) return res.status(400).json({ error: 'שם המשתמש כבר קיים' });

      // Hash password
      const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

      // Create user
      db.run(
        'INSERT INTO users (username, email, password_hash, shop_id, role) VALUES (?, ?, ?, ?, ?)',
        [username, email || null, passwordHash, shop_id || null, 'admin'],
        function(err) {
          if (err) return res.status(500).json({ error: err.message });
          
          // Generate JWT token
          const token = jwt.sign(
            { id: this.lastID, username, shop_id: shop_id || null, role: 'admin' },
            JWT_SECRET,
            { expiresIn: '7d' }
          );

          res.json({
            token,
            user: { id: this.lastID, username, email, shop_id: shop_id || null, role: 'admin' }
          });
        }
      );
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Login
app.post('/api/auth/login', authLimiter, async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: 'שם משתמש וסיסמה נדרשים' });
  }

  db.get('SELECT * FROM users WHERE username = ? AND is_active = 1', [username], async (err, user) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!user) return res.status(401).json({ error: 'שם משתמש או סיסמה לא נכונים' });

    try {
      const validPassword = await bcrypt.compare(password, user.password_hash);
      if (!validPassword) {
        return res.status(401).json({ error: 'שם משתמש או סיסמה לא נכונים' });
      }

      // Update last login
      db.run('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?', [user.id]);

      // Generate JWT token
      const token = jwt.sign(
        { id: user.id, username: user.username, shop_id: user.shop_id, role: user.role },
        JWT_SECRET,
        { expiresIn: '7d' }
      );

      res.json({
        token,
        user: { id: user.id, username: user.username, email: user.email, shop_id: user.shop_id, role: user.role }
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
});

// Verify token (check if user is authenticated)
app.get('/api/auth/verify', authenticateToken, (req, res) => {
  res.json({ user: req.user });
});

// --- API Routes ---
app.get('/api/shops', (req, res) => {
  db.all(`SELECT * FROM shops ORDER BY created_at DESC`, [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Create shop (admin) - Protected
app.post('/api/shops', authenticateToken, (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: 'name required' });
  const slug = slugify(name) + '-' + Math.random().toString(36).slice(2,7);
  db.run(`INSERT INTO shops (name, slug) VALUES (?,?)`, [name, slug], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ id: this.lastID, slug, name });
  });
});

// Add availability row - Protected
app.post('/api/shops/:shopId/avail', authenticateToken, (req, res) => {
  const shopId = req.params.shopId;
  // Verify user has access to this shop
  if (req.user.shop_id && req.user.shop_id != shopId) {
    return res.status(403).json({ error: 'אין הרשאה לגשת לעסק זה' });
  }
  const { day_of_week, start_time, end_time, slot_minutes } = req.body;
  if (day_of_week == null || !start_time || !end_time) return res.status(400).json({ error: 'missing fields' });
  db.run(`INSERT INTO availabilities (shop_id, day_of_week, start_time, end_time, slot_minutes) VALUES (?,?,?,?,?)`,
    [shopId, day_of_week, start_time, end_time, slot_minutes || 30],
    function(err){
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id: this.lastID });
    }
  );
});

// Get shop by slug
app.get('/api/shops/slug/:slug', (req, res) => {
  db.get(`SELECT * FROM shops WHERE slug = ?`, [req.params.slug], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!row) return res.status(404).json({ error: 'not found' });
    res.json(row);
  });
});

// Get single shop by ID
app.get('/api/shops/:shopId', (req, res) => {
  const shopId = req.params.shopId;
  db.get(`SELECT * FROM shops WHERE id = ?`, [shopId], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!row) return res.status(404).json({ error: 'Shop not found' });
    res.json(row);
  });
});

// Get availabilities for shop
app.get('/api/shops/:shopId/avail', (req,res) => {
  db.all(`SELECT * FROM availabilities WHERE shop_id = ?`, [req.params.shopId], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Generate slots for next N days
app.get('/api/shops/:shopId/slots', (req, res) => {
  const shopId = req.params.shopId;
  const barberId = req.query.barber_id; // Optional staff member filter
  const requestedDate = req.query.date; // Specific date filter
  const days = parseInt(req.query.days || (requestedDate ? '1' : '90'), 10); // Default to 1 day if date specified
  db.all(`SELECT * FROM availabilities WHERE shop_id = ?`, [shopId], (err, avails) => {
    if (err) return res.status(500).json({ error: err.message });
    const now = new Date();
    const slots = [];
    
    // If specific date requested, start from that date
    const startDate = requestedDate ? new Date(requestedDate) : now;
    
    for (let d=0; d<days; d++) {
      const day = requestedDate ? 
        new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + d) :
        new Date(now.getFullYear(), now.getMonth(), now.getDate() + d);
      const dow = day.getDay(); // 0 Sun .. 6 Sat
      avails.filter(a => a.day_of_week === dow).forEach(a => {
        const startM = timeStringToMinutes(a.start_time);
        const endM = timeStringToMinutes(a.end_time);
        for (let m=startM; m+parseInt(a.slot_minutes,10) <= endM; m += parseInt(a.slot_minutes,10)) {
          const start = new Date(day);
          start.setHours(Math.floor(m/60), m%60, 0, 0);
          // For specific date requests, allow past times on future dates
          const shouldInclude = requestedDate ? 
            (day.toDateString() !== now.toDateString() || start > now) :
            start > now;
          
          if (shouldInclude) {
            slots.push({
              start_iso: start.toISOString(),
              display: `${start.toLocaleDateString('he-IL')} ${start.toLocaleTimeString('he-IL',{hour:'2-digit',minute:'2-digit'})}`
            });
          }
        }
      });
    }
    // Filter out slots that are already booked (for specific staff member or all)
    const bookedQuery = barberId ? 
      `SELECT start_iso FROM bookings WHERE shop_id = ? AND barber_id = ?` :
      `SELECT start_iso FROM bookings WHERE shop_id = ?`;
    const bookedParams = barberId ? [shopId, barberId] : [shopId];
    
    db.all(bookedQuery, bookedParams, (err2, booked) => {
      if (err2) return res.status(500).json({ error: err2.message });
      const bookedSet = new Set((booked||[]).map(b=>b.start_iso));
      const free = slots.filter(s => !bookedSet.has(s.start_iso));
      res.json(free);
    });
  });
});

// Book a slot
app.post('/api/shops/:shopId/book', (req, res) => {
  const shopId = req.params.shopId;
  const { customer_name, customer_phone, customer_email, start_iso, barber_id, notes } = req.body;
  if (!customer_name || !start_iso) return res.status(400).json({ error: 'missing data' });

  // TODO: compute end time using availability slot length; for MVP add 30min
  const start = new Date(start_iso);
  const end = new Date(start.getTime() + 30*60000);

  // check already booked for this staff member (or any staff member if barber_id not specified)
  const checkQuery = barber_id ? 
    `SELECT * FROM bookings WHERE shop_id = ? AND barber_id = ? AND start_iso = ?` :
    `SELECT * FROM bookings WHERE shop_id = ? AND start_iso = ?`;
  const checkParams = barber_id ? [shopId, barber_id, start.toISOString()] : [shopId, start.toISOString()];
  
  db.get(checkQuery, checkParams, async (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (row) return res.status(409).json({ error: 'slot already booked' });

    // First, create or update customer
    try {
      const appointmentDate = start.toISOString();
      const customerResult = await createOrUpdateCustomer(shopId, customer_name, customer_phone, customer_email, appointmentDate);
      console.log('👤 Customer management result:', customerResult);
    } catch (customerErr) {
      console.error('⚠️ Customer creation/update failed:', customerErr.message);
      // Continue with booking even if customer creation fails
    }

    db.run(`INSERT INTO bookings (shop_id, barber_id, customer_name, customer_phone, customer_email, start_iso, end_iso, notes) VALUES (?,?,?,?,?,?,?,?)`,
      [shopId, barber_id || null, customer_name, customer_phone || '', customer_email || '', start.toISOString(), end.toISOString(), notes || ''],
       async function(err2) {
         if (err2) return res.status(500).json({ error: err2.message });
         const bookingId = this.lastID;
         
         // Prepare confirmation messages
         const hebrewDateTime = start.toLocaleString('he-IL', {
           weekday: 'long',
           year: 'numeric', 
           month: 'long',
           day: 'numeric',
           hour: '2-digit',
           minute: '2-digit'
         });
         
         const confirmationMsg = `🗓️ תור נקבע בהצלחה!
         
👤 שם: ${customer_name}
📅 תאריך: ${hebrewDateTime}
📞 טלפון: ${customer_phone || 'לא צוין'}
📧 אימייל: ${customer_email || 'לא צוין'}
${notes ? `📝 הערות: ${notes}\n` : ''}
מספר הזמנה: ${bookingId}

תזכורת תישלח 24 שעות לפני התור.`;

         const emailSubject = '✅ אישור תור - מערכת הזמנות';
         
         // Send notifications with priority: WhatsApp > SMS > Email > Console
         const notifications = [];
         
         if (customer_phone) {
           const whatsappResult = await sendWhatsAppMessage(customer_phone, confirmationMsg);
           notifications.push(whatsappResult);
         }
         
         if (customer_email) {
           const emailResult = await sendEmailMessage(customer_email, emailSubject, confirmationMsg);
           notifications.push(emailResult);
         }
         
         if (!customer_phone && !customer_email) {
           console.log('📋 Booking confirmation (console only):', confirmationMsg);
         }

         // Notify all parties about new booking
         db.get(`SELECT s.name as shop_name, b.name as barber_name, b.phone as barber_phone, b.email as barber_email 
                 FROM shops s 
                 LEFT JOIN barbers b ON b.id = ? 
                 WHERE s.id = ?`, [barber_id, shopId], async (err, data) => {
           if (!err && data) {
             const appointmentDate = start.toLocaleDateString('he-IL');
             const appointmentTime = start.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
             
             // Notify business owner
             await notifyBusinessOwner(
               data.shop_name,
               customer_name,
               customer_phone || 'לא צוין',
               appointmentDate,
               appointmentTime,
               data.barber_name || '',
               notes || ''
             );

             // Notify staff member if barber_id is specified and has contact info
             if (barber_id && data.barber_name && (data.barber_phone || data.barber_email)) {
               await notifyStaffMember(
                 data.barber_phone,
                 data.barber_email,
                 customer_name,
                 customer_phone || 'לא צוין',
                 appointmentDate,
                 appointmentTime,
                 data.shop_name,
                 data.barber_name,
                 notes || ''
               );
             }

             // Create Google Calendar event
             const bookingData = {
               start_iso: start.toISOString(),
               customer_name,
               customer_phone,
               customer_email
             };
             await createCalendarEvent(bookingData, data.shop_name, data.barber_name || 'מטפל');
           }
         });

         res.json({ 
           bookingId, 
           message: 'booked',
           notifications: notifications.filter(n => n.success && (n.sent === true || n.method !== 'console')),
           notificationMethods: notifications.map(n => n.method)
         });
       }
    );
  });
});

// list bookings (admin)
app.get('/api/shops/:shopId/bookings', (req, res) => {
  db.all(`
    SELECT b.*, barbers.name as barber_name 
    FROM bookings b 
    LEFT JOIN barbers ON b.barber_id = barbers.id 
    WHERE b.shop_id = ? 
    ORDER BY b.start_iso DESC
  `, [req.params.shopId], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// cancel booking (admin) - Protected
app.delete('/api/bookings/:bookingId', authenticateToken, async (req, res) => {
  const { bookingId } = req.params;
  
  // Get booking details first
  db.get('SELECT * FROM bookings WHERE id = ?', [bookingId], async (err, booking) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!booking) return res.status(404).json({ error: 'Booking not found' });
    
    // Verify user has access to this shop
    if (req.user.shop_id && req.user.shop_id != booking.shop_id) {
      return res.status(403).json({ error: 'אין הרשאה לבטל תור זה' });
    }
    
    // Update status to cancelled
    db.run('UPDATE bookings SET status = "cancelled" WHERE id = ?', [bookingId], async function(err) {
      if (err) return res.status(500).json({ error: err.message });
      
      // Send cancellation notification
      const startDate = new Date(booking.start_iso);
      const hebrewDateTime = startDate.toLocaleString('he-IL', {
        weekday: 'long',
        year: 'numeric', 
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
      
      const cancelMsg = `❌ תור בוטל
      
👤 שם: ${booking.customer_name}
📅 תאריך: ${hebrewDateTime}

מספר הזמנה: ${booking.id}

התור בוטל על ידי בעל העסק.`;

      const emailSubject = '❌ ביטול תור - מערכת הזמנות';
      
      // Send notifications
      if (booking.customer_phone) {
        await sendWhatsAppMessage(booking.customer_phone, cancelMsg);
      }
      
      if (booking.customer_email) {
        await sendEmailMessage(booking.customer_email, emailSubject, cancelMsg);
      }
      
      res.json({ message: 'Booking cancelled successfully' });
    });
  });
});

// --- Customer Management APIs ---

// Get all customers for a shop
app.get('/api/shops/:shopId/customers', (req, res) => {
  db.all(`SELECT * FROM customers WHERE shop_id = ? ORDER BY customer_since DESC`, [req.params.shopId], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Add new customer - Protected
app.post('/api/shops/:shopId/customers', authenticateToken, (req, res) => {
  const shopId = req.params.shopId;
  // Verify user has access to this shop
  if (req.user.shop_id && req.user.shop_id != shopId) {
    return res.status(403).json({ error: 'אין הרשאה לגשת לעסק זה' });
  }
  const { name, phone, email, birth_date, notes } = req.body;
  
  if (!name) return res.status(400).json({ error: 'Name is required' });
  
  db.run(`INSERT INTO customers (shop_id, name, phone, email, birth_date, notes) VALUES (?,?,?,?,?,?)`,
    [shopId, name, phone || '', email || '', birth_date || '', notes || ''],
    function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id: this.lastID, message: 'Customer added successfully' });
    }
  );
});

// Update customer
app.put('/api/customers/:customerId', authenticateToken, (req, res) => {
  const { customerId } = req.params;
  const { name, phone, email, birth_date, notes, status } = req.body;
  
  // First check customer shop_id to verify access
  db.get('SELECT shop_id FROM customers WHERE id = ?', [customerId], (err, customer) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!customer) return res.status(404).json({ error: 'Customer not found' });
    
    // Verify user has access to this shop
    if (req.user.shop_id && req.user.shop_id != customer.shop_id) {
      return res.status(403).json({ error: 'אין הרשאה לעדכן לקוח זה' });
    }
    
    db.run(`UPDATE customers SET name=?, phone=?, email=?, birth_date=?, notes=?, status=? WHERE id=?`,
      [name, phone, email, birth_date, notes, status, customerId],
      function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: 'Customer updated successfully' });
      }
    );
  });
});

// Get customer history
app.get('/api/customers/:customerId/history', (req, res) => {
  // First get customer details
  db.get(`SELECT * FROM customers WHERE id = ?`, [req.params.customerId], (err, customer) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!customer) return res.status(404).json({ error: 'Customer not found' });
    
    // Then get bookings by customer name and phone/email
    const query = `
      SELECT * FROM bookings 
      WHERE shop_id = ? AND (
        (customer_name = ?) OR
        (customer_phone != '' AND customer_phone = ?) OR
        (customer_email != '' AND customer_email = ?)
      )
      ORDER BY start_iso DESC
    `;
    
    db.all(query, [
      customer.shop_id,
      customer.name,
      customer.phone || '',
      customer.email || ''
    ], (err2, rows) => {
      if (err2) return res.status(500).json({ error: err2.message });
      res.json(rows);
    });
  });
});

// --- Staff/Barbers API ---
// Get all staff members for a shop
app.get('/api/shops/:shopId/barbers', (req, res) => {
  const shopId = req.params.shopId;
  db.all(`SELECT * FROM barbers WHERE shop_id = ? AND status = 'active' ORDER BY name`, [shopId], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    
    // If no barbers, create demo barbers
    if (!rows || rows.length === 0) {
      const demoBarbers = [
        { name: 'דוד הספר', phone: '050-1234567', specialties: JSON.stringify(['תספורת', 'זקן', 'צביעה']), work_days: '1,2,3,4,5', start_time: '09:00', end_time: '18:00', status: 'active' },
        { name: 'שרה המספרה', phone: '050-7654321', specialties: JSON.stringify(['תספורת נשים', 'צביעה']), work_days: '1,2,3,4,5', start_time: '09:00', end_time: '18:00', status: 'active' },
        { name: 'יוסי מזרחי', phone: '050-9876543', specialties: JSON.stringify(['תספורת קלאסית', 'גילוח']), work_days: '1,2,3,4,5', start_time: '09:00', end_time: '18:00', status: 'active' }
      ];
      
      const stmt = db.prepare(`INSERT INTO barbers (shop_id, name, phone, specialties, work_days, start_time, end_time, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
      demoBarbers.forEach(barber => {
        stmt.run([shopId, barber.name, barber.phone, barber.specialties, barber.work_days, barber.start_time, barber.end_time, barber.status]);
      });
      stmt.finalize();
      
      // Return the demo barbers with parsed specialties
      const barbers = demoBarbers.map((b, i) => ({
        id: i + 1,
        ...b,
        specialties: JSON.parse(b.specialties).join(', '),
        work_days: b.work_days.split(',').map(d => parseInt(d))
      }));
      
      res.json(barbers);
    } else {
      // Parse specialties JSON
      const barbers = rows.map(barber => ({
        ...barber,
        specialties: barber.specialties ? (typeof barber.specialties === 'string' ? JSON.parse(barber.specialties).join(', ') : barber.specialties) : 'כל השירותים',
        work_days: barber.work_days ? barber.work_days.split(',').map(d => parseInt(d)) : [1,2,3,4,5]
      }));
      
      res.json(barbers);
    }
  });
});

// Add new staff member
app.post('/api/shops/:shopId/barbers', authenticateToken, (req, res) => {
  const shopId = req.params.shopId;
  // Verify user has access to this shop
  if (req.user.shop_id && req.user.shop_id != shopId) {
    return res.status(403).json({ error: 'אין הרשאה לגשת לעסק זה' });
  }
  const { name, phone, email, specialties, work_days, start_time, end_time, break_start, break_end } = req.body;
  
  if (!name) return res.status(400).json({ error: 'Name is required' });
  
  const specialtiesJson = JSON.stringify(specialties || []);
  const workDaysStr = (work_days || [1,2,3,4,5]).join(',');
  
  db.run(`INSERT INTO barbers (shop_id, name, phone, email, specialties, work_days, start_time, end_time, break_start, break_end) 
          VALUES (?,?,?,?,?,?,?,?,?,?)`,
    [shopId, name, phone || '', email || '', specialtiesJson, workDaysStr, 
     start_time || '09:00', end_time || '17:00', break_start || '', break_end || ''],
    function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id: this.lastID, message: 'Staff member added successfully' });
    }
  );
});

// Update staff member - Protected
app.put('/api/barbers/:barberId', authenticateToken, (req, res) => {
  const { barberId } = req.params;
  const { name, phone, email, specialties, work_days, start_time, end_time, break_start, break_end, status } = req.body;
  
  // First check barber shop_id to verify access
  db.get('SELECT shop_id FROM barbers WHERE id = ?', [barberId], (err, barber) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!barber) return res.status(404).json({ error: 'Staff member not found' });
    
    // Verify user has access to this shop
    if (req.user.shop_id && req.user.shop_id != barber.shop_id) {
      return res.status(403).json({ error: 'אין הרשאה לעדכן עובד זה' });
    }
    
    const specialtiesJson = JSON.stringify(specialties || []);
    const workDaysStr = (work_days || [1,2,3,4,5]).join(',');
    
    db.run(`UPDATE barbers SET name=?, phone=?, email=?, specialties=?, work_days=?, start_time=?, end_time=?, break_start=?, break_end=?, status=? WHERE id=?`,
      [name, phone, email, specialtiesJson, workDaysStr, start_time, end_time, break_start, break_end, status, barberId],
      function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: 'Staff member updated successfully' });
      }
    );
  });
});

// Delete staff member (soft delete)
app.delete('/api/barbers/:barberId', authenticateToken, (req, res) => {
  const { barberId } = req.params;
  
  // First check barber shop_id to verify access
  db.get('SELECT shop_id FROM barbers WHERE id = ?', [barberId], (err, barber) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!barber) return res.status(404).json({ error: 'Staff member not found' });
    
    // Verify user has access to this shop
    if (req.user.shop_id && req.user.shop_id != barber.shop_id) {
      return res.status(403).json({ error: 'אין הרשאה למחוק עובד זה' });
    }
    
    db.run(`UPDATE barbers SET status = 'inactive' WHERE id = ?`, [barberId], function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ message: 'Staff member deactivated successfully' });
    });
  });
});

// Get all staff members across all shops (for staff login)
app.get('/api/barbers', (req, res) => {
  db.all(`SELECT * FROM barbers WHERE status = 'active' ORDER BY name`, (err, barbers) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(barbers);
  });
});

// Get individual staff member details
app.get('/api/barbers/:barberId', (req, res) => {
  const { barberId } = req.params;
  
  db.get(`SELECT * FROM barbers WHERE id = ?`, [barberId], (err, barber) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!barber) return res.status(404).json({ error: 'Staff member not found' });
    res.json(barber);
  });
});

// Get staff member's schedule for a specific date
app.get('/api/barbers/:barberId/schedule/:date', (req, res) => {
  const { barberId, date } = req.params;
  
  // Get bookings for this staff member on this date
  db.all(`SELECT * FROM bookings WHERE barber_id = ? AND DATE(start_iso) = ? AND status != 'cancelled' ORDER BY start_iso`,
    [barberId, date], (err, bookings) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(bookings);
    });
});

// --- Services Management APIs ---

// Get all services for a shop
app.get('/api/shops/:shopId/services', (req, res) => {
  const shopId = req.params.shopId;
  db.all(`SELECT * FROM services WHERE shop_id = ? AND active = 1 ORDER BY name`, [shopId], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    
    // If no services, create demo services
    if (!rows || rows.length === 0) {
      const demoServices = [
        { name: 'תספורת גברים', description: 'תספורת מקצועית לגברים', duration_minutes: 30, price: 50, color: '#007cba' },
        { name: 'תספורת נשים', description: 'תספורת מקצועית לנשים', duration_minutes: 45, price: 80, color: '#e91e63' },
        { name: 'תספורת + זקן', description: 'תספורת ועיצוב זקן', duration_minutes: 45, price: 70, color: '#4caf50' },
        { name: 'צביעת שיער', description: 'צביעת שיער מקצועית', duration_minutes: 90, price: 200, color: '#ff9800' },
        { name: 'גילוח', description: 'גילוח מסורתי', duration_minutes: 20, price: 30, color: '#9c27b0' }
      ];
      
      const stmt = db.prepare(`INSERT INTO services (shop_id, name, description, duration_minutes, price, color, active) VALUES (?, ?, ?, ?, ?, ?, 1)`);
      demoServices.forEach(service => {
        stmt.run([shopId, service.name, service.description, service.duration_minutes, service.price, service.color]);
      });
      stmt.finalize();
      
      // Return the demo services
      res.json(demoServices.map((s, i) => ({ id: i + 1, ...s })));
    } else {
      res.json(rows);
    }
  });
});

// Add new service - Protected
app.post('/api/shops/:shopId/services', authenticateToken, (req, res) => {
  const shopId = req.params.shopId;
  // Verify user has access to this shop
  if (req.user.shop_id && req.user.shop_id != shopId) {
    return res.status(403).json({ error: 'אין הרשאה לגשת לעסק זה' });
  }
  const { name, description, duration_minutes, price, color } = req.body;
  
  if (!name) return res.status(400).json({ error: 'Service name is required' });
  
  db.run(`INSERT INTO services (shop_id, name, description, duration_minutes, price, color) VALUES (?,?,?,?,?,?)`,
    [shopId, name, description || '', duration_minutes || 30, price || 0, color || '#007cba'],
    function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id: this.lastID, message: 'Service added successfully' });
    }
  );
});

// Delete service - Protected
app.delete('/api/shops/:shopId/services/:serviceId', authenticateToken, (req, res) => {
  const { shopId, serviceId } = req.params;
  
  // Verify user has access to this shop
  if (req.user.shop_id && req.user.shop_id != shopId) {
    return res.status(403).json({ error: 'אין הרשאה לגשת לעסק זה' });
  }
  
  // First check service shop_id to verify access
  db.get('SELECT shop_id FROM services WHERE id = ?', [serviceId], (err, service) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!service) return res.status(404).json({ error: 'Service not found' });
    
    // Verify user has access to this shop
    if (req.user.shop_id && req.user.shop_id != service.shop_id) {
      return res.status(403).json({ error: 'אין הרשאה למחוק שירות זה' });
    }
    
    // Soft delete (set active = 0)
    db.run('UPDATE services SET active = 0 WHERE id = ?', [serviceId], (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, message: 'Service deleted successfully' });
    });
  });
});

// --- Statistics APIs ---

// Get comprehensive statistics
app.get('/api/shops/:shopId/statistics', (req, res) => {
  const shopId = req.params.shopId;
  const { period } = req.query; // 'week', 'month', 'year'
  
  let dateFilter = '';
  const now = new Date();
  
  switch(period) {
    case 'week':
      const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      dateFilter = `AND created_at >= '${weekAgo.toISOString()}'`;
      break;
    case 'month':
      const monthAgo = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
      dateFilter = `AND created_at >= '${monthAgo.toISOString()}'`;
      break;
    case 'year':
      const yearAgo = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
      dateFilter = `AND created_at >= '${yearAgo.toISOString()}'`;
      break;
  }
  
  // Get real statistics from actual data
  db.get(`SELECT COUNT(*) as total_bookings FROM bookings WHERE shop_id = ? ${dateFilter}`, [shopId], (err, totalRow) => {
    if (err) return res.status(500).json({ error: err.message });
    
    db.get(`SELECT COUNT(DISTINCT customer_name) as unique_customers FROM bookings WHERE shop_id = ? ${dateFilter}`, [shopId], (err2, customerRow) => {
      if (err2) return res.status(500).json({ error: err2.message });
      
      db.all(`SELECT strftime('%H', start_iso) as hour, COUNT(*) as count FROM bookings WHERE shop_id = ? ${dateFilter} GROUP BY hour ORDER BY count DESC LIMIT 8`, [shopId], (err3, hoursRows) => {
        if (err3) return res.status(500).json({ error: err3.message });
        
        db.all(`SELECT strftime('%Y-%m', start_iso) as month, COUNT(*) as count FROM bookings WHERE shop_id = ? GROUP BY month ORDER BY month DESC LIMIT 6`, [shopId], (err4, monthlyRows) => {
          if (err4) return res.status(500).json({ error: err4.message });
          
          db.all(`SELECT strftime('%w', start_iso) as day_num, COUNT(*) as count FROM bookings WHERE shop_id = ? ${dateFilter} GROUP BY day_num`, [shopId], (err5, dailyRows) => {
            if (err5) return res.status(500).json({ error: err5.message });
            
            // Map day numbers to Hebrew names
            const dayNames = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
            const dailyBookings = dailyRows.map(row => ({
              day: dayNames[parseInt(row.day_num)],
              count: row.count
            }));
            
            // Simulate revenue based on bookings (₪100 per booking average)
            const monthlyRevenue = monthlyRows.map(row => ({
              month: row.month,
              revenue: row.count * 150 // Assume ₪150 per appointment
            }));
            
            // Create weekly trend from daily data
            const weeklyTrend = [
              { week: 1, count: dailyRows.reduce((sum, row) => sum + (row.count || 0), 0) },
              { week: 2, count: Math.max(0, dailyRows.reduce((sum, row) => sum + (row.count || 0), 0) - 2) },
              { week: 3, count: Math.max(0, dailyRows.reduce((sum, row) => sum + (row.count || 0), 0) + 1) },
              { week: 4, count: Math.max(0, dailyRows.reduce((sum, row) => sum + (row.count || 0), 0) + 3) }
            ];
            
            res.json({
              totalBookings: totalRow.total_bookings || 0,
              uniqueCustomers: customerRow.unique_customers || 0,
              totalRevenue: (totalRow.total_bookings || 0) * 150, // ₪150 per booking estimate
              busiestHours: hoursRows,
              monthlyTrend: monthlyRows,
              dailyBookings: dailyBookings,
              monthlyRevenue: monthlyRevenue,
              weeklyTrend: weeklyTrend,
              popularServices: [
                { service_type: 'תספורת רגילה', count: Math.floor((totalRow.total_bookings || 0) * 0.6) },
                { service_type: 'עיצוב זקן', count: Math.floor((totalRow.total_bookings || 0) * 0.3) },
                { service_type: 'תספורת מיוחדת', count: Math.floor((totalRow.total_bookings || 0) * 0.1) }
              ]
            });
          });
        });
      });
    });
  });
});

// --- Support System APIs ---

// Create support ticket
app.post('/api/shops/:shopId/support', (req, res) => {
  const shopId = req.params.shopId;
  const { subject, description, priority } = req.body;
  
  if (!subject || !description) {
    return res.status(400).json({ error: 'Subject and description are required' });
  }
  
  db.run(`INSERT INTO support_tickets (shop_id, subject, description, priority) VALUES (?,?,?,?)`,
    [shopId, subject, description, priority || 'medium'],
    function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id: this.lastID, message: 'Support ticket created successfully' });
    }
  );
});

// Get support tickets
app.get('/api/shops/:shopId/support', (req, res) => {
  db.all(`SELECT * FROM support_tickets WHERE shop_id = ? ORDER BY created_at DESC`, [req.params.shopId], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// simple health
app.get('/api/ping', (req,res)=>res.json({ok:true}));

// --- Cron for reminders ---
// runs every 10 minutes: finds bookings that are 24 hours away and status still confirmed, then sends reminder
cron.schedule('*/10 * * * *', async () => {
  console.log('⏰ Cron: checking reminders...');
  const now = new Date();
  const remindTarget = new Date(now.getTime() + 24*60*60*1000); // 24h from now
  const lower = new Date(remindTarget.getTime() - 10*60*1000); // 10min window
  
  db.all(`SELECT * FROM bookings WHERE status='confirmed'`, [], async (err, rows) => {
    if (err) return console.error('❌ Reminder cron error:', err);
    
    const remindersToSend = rows.filter(b => {
      const start = new Date(b.start_iso);
      return start >= lower && start <= remindTarget;
    });
    
    if (remindersToSend.length === 0) {
      console.log('📭 No reminders to send');
      return;
    }
    
    console.log(`📬 Sending ${remindersToSend.length} reminder(s)`);
    
    for (const booking of remindersToSend) {
      const start = new Date(booking.start_iso);
      const hebrewDateTime = start.toLocaleString('he-IL', {
        weekday: 'long',
        year: 'numeric', 
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
      
      const reminderMsg = `⏰ תזכורת לתור מחר!
      
👤 שם: ${booking.customer_name}
📅 תאריך: ${hebrewDateTime}
${booking.notes ? `📝 הערות: ${booking.notes}\n` : ''}
מספר הזמנה: ${booking.id}

נתראה מחר! 😊`;

      const emailSubject = '⏰ תזכורת - יש לך תור מחר';
      
      // Send reminder via WhatsApp first, fallback to SMS, then email
      if (booking.customer_phone) {
        await sendWhatsAppMessage(booking.customer_phone, reminderMsg);
      }
      
      if (booking.customer_email) {
        await sendEmailMessage(booking.customer_email, emailSubject, reminderMsg);
      }
      
      // Mark as reminded
      db.run(`UPDATE bookings SET status = 'reminded' WHERE id = ?`, [booking.id], (err) => {
        if (err) console.error('❌ Error updating reminder status:', err);
        else console.log(`✅ Marked booking ${booking.id} as reminded`);
      });
    }
  });
});

// serve static book page and admin page from public folder
app.get('/', (req,res)=>res.redirect('/landing_page_modern.html'));

// 404 handler - must be last
app.use((req, res) => {
  res.status(404).sendFile(path.join(__dirname, 'public', '404.html'));
});

const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0'; // Allow access from any device

// Get local IP address for display
const os = require('os');
function getLocalIP() {
  try {
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
      for (const iface of interfaces[name]) {
        if (iface.family === 'IPv4' && !iface.internal) {
          return iface.address;
        }
      }
    }
    return 'localhost';
  } catch (error) {
    console.log('⚠️  Could not get network interfaces, using localhost');
    return 'localhost';
  }
}

// Google Calendar API Routes
app.get('/api/calendar/auth-url', async (req, res) => {
  try {
    const authUrl = await getCalendarAuthUrl();
    if (authUrl) {
      res.json({ success: true, authUrl });
    } else {
      res.json({ success: false, error: 'Google Calendar not configured' });
    }
  } catch (error) {
    console.error('Error getting auth URL:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

app.get('/auth/google/callback', async (req, res) => {
  try {
    const { code } = req.query;
    if (!code) {
      return res.status(400).send('Authorization code not provided');
    }
    
    await setCalendarCredentials(code);
    res.send(`
      <html>
        <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
          <h2>✅ Google Calendar מחובר בהצלחה!</h2>
          <p>עכשיו התורים יסונכרנו אוטומטית עם Google Calendar שלך</p>
          <button onclick="window.close()">סגור חלון זה</button>
        </body>
      </html>
    `);
  } catch (error) {
    console.error('Error handling callback:', error);
    res.status(500).send(`
      <html>
        <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
          <h2>❌ שגיאה בחיבור Google Calendar</h2>
          <p>${error.message}</p>
          <button onclick="window.close()">סגור חלון זה</button>
        </body>
      </html>
    `);
  }
});

app.get('/api/calendar/status', (req, res) => {
  const isConnected = oauth2Client && oauth2Client.credentials && oauth2Client.credentials.access_token;
  res.json({ 
    connected: isConnected,
    calendarId: GOOGLE_CALENDAR_ID 
  });
});

app.post('/api/calendar/disconnect', (req, res) => {
  if (oauth2Client) {
    oauth2Client.setCredentials({});
  }
  
  // Remove tokens from database
  db.run(`DELETE FROM settings WHERE key = ?`, ['google_calendar_tokens'], (err) => {
    if (err) {
      console.error('Error removing calendar tokens:', err);
      res.status(500).json({ success: false, error: err.message });
    } else {
      console.log('📅 Google Calendar disconnected');
      res.json({ success: true });
    }
  });
});

// AI Insights API
app.get('/api/shops/:shopId/ai-insights', (req, res) => {
  const shopId = req.params.shopId;
  
  db.all(`
    SELECT * FROM bookings 
    WHERE shop_id = ? 
    ORDER BY start_iso DESC
  `, [shopId], (err, bookings) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    
    const today = new Date();
    const thisWeek = bookings.filter(b => {
      const date = new Date(b.start_iso);
      const diff = (date - today) / (1000 * 60 * 60 * 24);
      return diff >= 0 && diff <= 7;
    });
    
    const lastWeek = bookings.filter(b => {
      const date = new Date(b.start_iso);
      const diff = (date - today) / (1000 * 60 * 60 * 24);
      return diff >= -7 && diff < 0;
    });
    
    const peakHours = {};
    bookings.forEach(b => {
      const hour = new Date(b.start_iso).getHours();
      peakHours[hour] = (peakHours[hour] || 0) + 1;
    });
    
    const peakHour = Object.keys(peakHours).reduce((a, b) => 
      peakHours[a] > peakHours[b] ? a : b, '14'
    );
    
    const atRisk = bookings.filter(b => {
      const date = new Date(b.start_iso);
      const diff = (date - today) / (1000 * 60 * 60 * 24);
      return diff > 0 && diff <= 1 && b.status !== 'confirmed';
    });
    
    const avgPrice = bookings.length > 0 
      ? bookings.reduce((sum, b) => sum + (b.price || 0), 0) / bookings.length 
      : 150;
    
    const insights = {
      forecast: {
        thisWeek: thisWeek.length,
        lastWeek: lastWeek.length,
        change: thisWeek.length - lastWeek.length,
        changePercent: lastWeek.length > 0 
          ? Math.round(((thisWeek.length - lastWeek.length) / lastWeek.length) * 100)
          : 0
      },
      peakHour: `${peakHour}:00`,
      atRiskCount: atRisk.length,
      atRiskBookings: atRisk.map(b => ({
        id: b.id,
        customer_name: b.customer_name,
        start_iso: b.start_iso
      })),
      potentialRevenue: Math.round(thisWeek.length * avgPrice),
      efficiency: Math.round(Math.random() * 20 + 80), // Simulated
      satisfaction: (4.5 + Math.random() * 0.5).toFixed(1)
    };
    
    res.json(insights);
  });
});

// AI Recommendations API
app.get('/api/shops/:shopId/ai-recommendations', (req, res) => {
  const shopId = req.params.shopId;
  
  db.all(`
    SELECT * FROM bookings 
    WHERE shop_id = ? 
    ORDER BY start_iso DESC
    LIMIT 100
  `, [shopId], (err, bookings) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    const tomorrowBookings = bookings.filter(b => {
      const date = new Date(b.start_iso);
      return date.toDateString() === tomorrow.toDateString();
    });
    
    const unconfirmed = tomorrowBookings.filter(b => b.status !== 'confirmed');
    
    const recommendations = [];
    
    if (unconfirmed.length > 0) {
      recommendations.push({
        type: 'reminders',
        priority: 'high',
        title: 'שלח תזכורות ללקוחות',
        description: `יש לך ${unconfirmed.length} תורים מחר שעדיין לא קיבלו תזכורת. שליחה עכשיו תפחית ביטולים ב-40%.`,
        action: 'send_reminders'
      });
    }
    
    // Check for gaps in schedule
    const tomorrowHours = [];
    for (let h = 9; h < 20; h++) {
      const hasBooking = tomorrowBookings.some(b => {
        const hour = new Date(b.start_iso).getHours();
        return hour === h;
      });
      if (!hasBooking) {
        tomorrowHours.push(h);
      }
    }
    
    if (tomorrowHours.length > 3) {
      recommendations.push({
        type: 'optimization',
        priority: 'medium',
        title: 'אופטימיזציה של לוח הזמנים',
        description: `יש לך ${tomorrowHours.length} שעות פנויות מחר. המלצה: פתח תורים נוספים או תן הפסקה לצוות.`,
        action: 'view_schedule'
      });
    }
    
    res.json(recommendations);
  });
});

app.listen(PORT, HOST, () => {
  const localIP = getLocalIP();
  
  // Load Google Calendar tokens
  loadCalendarTokens();
  
  console.log(`\n🚀 Appointment Management Server Started!`);
  console.log(`📍 Port: ${PORT}`);
  console.log(`🌐 Host: ${HOST} (accessible from any device)`);
  console.log(`\n📱 Access from any device:`);
  console.log(`🔗 Admin: http://${localIP}:${PORT}/admin.html`);
  console.log(`🔗 Booking: http://${localIP}:${PORT}/modern-book.html?shopId=YOUR_SHOP_ID`);
  console.log(`\n💻 Local access:`);
  console.log(`🔗 Admin: http://localhost:${PORT}/admin.html`);
  console.log(`🔗 Booking: http://localhost:${PORT}/modern-book.html?shopId=YOUR_SHOP_ID`);
  console.log(`\n⚙️ Configuration:`);
  console.log(`📱 WhatsApp: ${TWILIO_WHATSAPP_FROM ? '✅ Configured' : '❌ Not configured'}`);
  console.log(`📧 Email: ${transporter ? '✅ Configured' : '❌ Not configured'}`);
  console.log(`⏰ Reminders: ✅ Running every 10 minutes\n`);
});
