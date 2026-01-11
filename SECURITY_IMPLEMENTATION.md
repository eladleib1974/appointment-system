# 🔐 יישום אבטחה - מערכת ניהול תורים

**תאריך:** ${new Date().toLocaleDateString('he-IL')}  
**סטטוס:** ✅ **יושם - חלקי**

---

## ✅ מה יושם

### 1. אימות משתמשים (Authentication) ✅

**יושם:**
- ✅ טבלת `users` בבסיס הנתונים
- ✅ מערכת Login/Register עם JWT
- ✅ bcrypt להצפנת סיסמאות
- ✅ Middleware לאימות (`authenticateToken`)
- ✅ Routes: `/api/auth/login`, `/api/auth/register`, `/api/auth/verify`

**איך להשתמש:**
```javascript
// Login
POST /api/auth/login
{
  "username": "admin",
  "password": "your_password"
}

// Response:
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": { "id": 1, "username": "admin", "shop_id": 1, "role": "admin" }
}

// Use token in requests:
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### 2. Rate Limiting ✅

**יושם:**
- ✅ API Rate Limiting: 100 בקשות ל-15 דקות
- ✅ Auth Rate Limiting: 5 ניסיונות התחברות ל-15 דקות

**הגבלות:**
- כל IP יכול לבצע עד 100 בקשות API ב-15 דקות
- כל IP יכול לנסות להתחבר עד 5 פעמים ב-15 דקות

### 3. CORS מוגבל ✅

**יושם:**
- ✅ CORS מוגבל לדומיינים ספציפיים בפרודקשן
- ✅ גמישות בפיתוח (מומלץ לשנות לפני פרודקשן)

**הגדרות:**
- `NODE_ENV=development` - מאפשר כל Origin
- `NODE_ENV=production` + `ALLOWED_ORIGINS` - רק Origins מורשים

### 4. בטיחות בסיסית ✅

**טבלת users:**
- ✅ סיסמאות מוצפנות עם bcrypt (10 rounds)
- ✅ JWT tokens עם תפוגה של 7 ימים
- ✅ שדה `is_active` לחסימת משתמשים

---

## ⚠️ מה עדיין צריך לעשות

### 1. הגנה על Routes רגישים ⚠️

**Routes שצריך להגן:**
- [ ] `POST /api/shops` - יצירת עסק חדש
- [ ] `DELETE /api/bookings/:id` - מחיקת תורים
- [ ] `POST /api/shops/:shopId/barbers` - הוספת עובדים
- [ ] `PUT /api/barbers/:id` - עדכון עובדים
- [ ] `DELETE /api/barbers/:id` - מחיקת עובדים
- [ ] `POST /api/shops/:shopId/customers` - הוספת לקוחות
- [ ] כל routes שמשנים/מוחקים נתונים

**איך להגן:**
```javascript
// במקום:
app.post('/api/shops', (req, res) => { ... });

// צריך:
app.post('/api/shops', authenticateToken, (req, res) => { ... });
```

### 2. בדיקת SQL Injection ⚠️

**מה לבדוק:**
- [ ] כל השאילתות משתמשות ב-placeholders (`?`) ולא ב-string concatenation
- [ ] אין `db.run(`SELECT * FROM table WHERE id = ${id}`)` 
- [ ] רק `db.run('SELECT * FROM table WHERE id = ?', [id])`

**מצב נוכחי:**
- ✅ רוב השאילתות משתמשות ב-placeholders
- ⚠️ צריך לבדוק את כל הקוד שוב

### 3. HTTPS ⚠️

**צריך:**
- [ ] SSL Certificate
- [ ] הגדרת HTTPS בפרודקשן
- [ ] Redirect מ-HTTP ל-HTTPS

**איך:**
- השתמש ב-Nginx/Apache כגשר
- או השתמש ב-Heroku/Render שכוללים HTTPS אוטומטית

### 4. משתני סביבה (.env) ⚠️

**צריך לוודא:**
- [ ] `JWT_SECRET` מוגדר (לא ברירת מחדל)
- [ ] `ALLOWED_ORIGINS` מוגדר בפרודקשן
- [ ] כל המפתחות האישיים ב-.env (לא בקוד)
- [ ] קובץ `.env` ב-.gitignore

---

## 📋 רשימת בדיקה לפני פרודקשן

### אבטחה בסיסית:
- [x] אימות משתמשים (JWT)
- [x] הצפנת סיסמאות (bcrypt)
- [x] Rate Limiting
- [x] CORS מוגבל
- [ ] הגנה על Routes רגישים
- [ ] HTTPS
- [ ] בדיקת SQL Injection מלאה

### הגדרות:
- [ ] `JWT_SECRET` מוגדר (חזק!)
- [ ] `ALLOWED_ORIGINS` מוגדר
- [ ] `NODE_ENV=production`
- [ ] כל המפתחות האישיים ב-.env

### בדיקות:
- [ ] בדיקת Login/Register
- [ ] בדיקת הגנה על Routes
- [ ] בדיקת Rate Limiting
- [ ] בדיקת CORS
- [ ] בדיקת SQL Injection

---

## 🔧 הגדרות נדרשות

### קובץ .env

```bash
# Security
JWT_SECRET=your-very-strong-secret-key-here-change-this-in-production
BCRYPT_ROUNDS=10
NODE_ENV=production
ALLOWED_ORIGINS=https://yourdomain.com,https://www.yourdomain.com

# Database
DATABASE_URL=sqlite:///booking.db

# Twilio (optional)
TWILIO_ACCOUNT_SID=your_twilio_account_sid
TWILIO_AUTH_TOKEN=your_twilio_auth_token
TWILIO_WHATSAPP_FROM=whatsapp:+1234567890
TWILIO_SMS_FROM=+1234567890

# Email (optional)
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_SECURE=false
EMAIL_USER=your_email@gmail.com
EMAIL_PASS=your_app_password
EMAIL_FROM=your_email@gmail.com

# Google Calendar (optional)
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_REDIRECT_URI=https://yourdomain.com/auth/google/callback
GOOGLE_CALENDAR_ID=primary
```

---

## 📝 הערות חשובות

### ⚠️ לפני פרודקשן:

1. **שנה את JWT_SECRET!**
   - השתמש במפתח חזק (לפחות 32 תווים)
   - אל תשתמש בברירת המחדל

2. **הגדר ALLOWED_ORIGINS**
   - רק דומיינים ספציפיים
   - אל תשאיר `*` בפרודקשן

3. **הגדר NODE_ENV=production**
   - זה משנה התנהגות CORS
   - משפר ביצועים

4. **הגן על Routes רגישים**
   - הוסף `authenticateToken` לכל route שמשנה/מוחק נתונים

5. **השתמש ב-HTTPS**
   - JWT tokens לא מוצפנים - צריך HTTPS
   - סיסמאות לא מוצפנות ב-HTTP

---

## 🚀 צעדים הבאים

1. **הוסף הגנה ל-Routes רגישים**
   - `authenticateToken` לכל POST/PUT/DELETE

2. **בדוק SQL Injection**
   - ודא שכל השאילתות משתמשות ב-placeholders

3. **הגדר HTTPS**
   - SSL Certificate
   - Redirect HTTP -> HTTPS

4. **בדוק הכל**
   - בדיקות ידניות
   - בדיקת חדירה בסיסית

---

📅 **נוצר:** ${new Date().toLocaleDateString('he-IL')}  
🔄 **עדכון אחרון:** ${new Date().toLocaleDateString('he-IL')}

