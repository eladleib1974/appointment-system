# 🚀 Heroku - התחלה מהירה

## ✅ מה כבר מוכן

- ✅ `Procfile` - קובץ הפריסה
- ✅ `package.json` עם `start` script
- ✅ `server.js` משתמש ב-`process.env.PORT`
- ✅ `.gitignore` מעודכן

---

## 📝 צעדים מהירים

### 1. התקן Heroku CLI

**macOS:**
```bash
brew tap heroku/brew && brew install heroku
```

**Windows/Linux:**
הורד מ: https://devcenter.heroku.com/articles/heroku-cli

### 2. התחבר

```bash
heroku login
```

### 3. אתחל Git (אם עדיין לא)

```bash
cd appointment-management
git init
git add .
git commit -m "Initial commit - Ready for Heroku"
```

### 4. צור אפליקציה

```bash
heroku create your-app-name
```

**⚠️ חשוב:** בחר שם ייחודי! (לדוגמה: `torli-booking-2024`)

### 5. הגדר משתני סביבה

```bash
# Security (חשוב!)
heroku config:set JWT_SECRET=$(openssl rand -base64 32)
heroku config:set NODE_ENV=production
heroku config:set ALLOWED_ORIGINS=https://your-app-name.herokuapp.com

# Database - ⚠️ SQLite לא עובד טוב ב-Heroku!
# אפשרויות:
# א. הוסף PostgreSQL (מומלץ):
heroku addons:create heroku-postgresql:mini

# ב. או הישאר עם SQLite (לא מומלץ לפרודקשן)
```

### 6. פרוס

```bash
git push heroku main
```

אם אתה ב-master:
```bash
git push heroku master
```

### 7. פתח

```bash
heroku open
```

---

## 🔐 משתני סביבה נוספים (אופציונלי)

```bash
# Twilio (אם יש)
heroku config:set TWILIO_ACCOUNT_SID=your_twilio_account_sid
heroku config:set TWILIO_AUTH_TOKEN=your_twilio_auth_token

# Email (אם יש)
heroku config:set EMAIL_HOST=smtp.gmail.com
heroku config:set EMAIL_USER=your_email@gmail.com
heroku config:set EMAIL_PASS=your_app_password
```

---

## ⚠️ בעיות נפוצות

### בעיה: SQLite לא עובד

**פתרון:**
Heroku משתמש ב-ephemeral filesystem - קבצים נעלמים.

**אופציות:**
1. **PostgreSQL** (מומלץ):
   ```bash
   heroku addons:create heroku-postgresql:mini
   ```
   אבל צריך לעדכן את הקוד להשתמש ב-PostgreSQL.

2. **השאר SQLite** (רק לבדיקות):
   - הנתונים יאבדו בכל restart
   - לא מומלץ לפרודקשן

### בעיה: App crashed

```bash
# בדוק לוגים:
heroku logs --tail

# בדוק משתנים:
heroku config
```

---

## 📊 ניהול

```bash
# לוגים:
heroku logs --tail

# Restart:
heroku restart

# סטטוס:
heroku ps

# מידע:
heroku info
```

---

## 💰 עלויות

**חינמי (Hobby):**
- 550 שעות dyno/חודש
- Sleep אחרי 30 דקות
- PostgreSQL עד 10,000 rows
- SSL כלול

**בתשלום:**
- Hobby: $7/חודש (ללא sleep)
- Standard: $25/חודש

---

## 📞 עזרה

- **מדריך מלא:** `HEROKU_DEPLOYMENT.md`
- **Heroku Docs:** https://devcenter.heroku.com
- **Dashboard:** https://dashboard.heroku.com

---

📅 **נוצר:** ${new Date().toLocaleDateString('he-IL')}

