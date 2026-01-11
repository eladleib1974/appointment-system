# 🚀 מדריך פריסה ל-Heroku

**תאריך:** ${new Date().toLocaleDateString('he-IL')}  
**פלטפורמה:** Heroku

---

## 📋 דרישות מוקדמות

1. **חשבון Heroku** - צור חשבון ב: https://heroku.com (חינמי)
2. **Heroku CLI** - התקן את Heroku CLI
3. **Git** - ודא ש-Git מותקן
4. **Node.js** - ודא ש-Node.js מותקן

---

## 🔧 התקנת Heroku CLI

### macOS:
```bash
brew tap heroku/brew && brew install heroku
```

### Windows:
הורד מ: https://devcenter.heroku.com/articles/heroku-cli

### Linux:
```bash
curl https://cli-assets.heroku.com/install.sh | sh
```

### בדיקה:
```bash
heroku --version
```

---

## 📝 שלב 1: הכנות מקומיות

### 1.1 בדוק את package.json

ודא שיש לך:
- `"start": "node server.js"` (Heroku משתמש בזה)
- `"engines"` עם גרסת Node.js

**הקובץ כבר מוכן!** ✅

### 1.2 יצירת Procfile

Procfile אומר ל-Heroku איך להריץ את האפליקציה.

**הקובץ כבר נוצר!** ✅ (`Procfile`)

### 1.3 עדכון server.js

ודא שהשרת משתמש ב-`process.env.PORT`:

```javascript
const PORT = process.env.PORT || 8001;
```

**כבר מעודכן!** ✅

---

## 📦 שלב 2: יצירת Git Repository

Heroku צריך Git כדי לפרוס.

### 2.1 אתחל Git (אם עדיין לא):

```bash
cd appointment-management
git init
```

### 2.2 צור .gitignore (אם עדיין לא):

ודא שהקובץ `.gitignore` כולל:
```
node_modules/
.env
*.db
*.log
.DS_Store
```

### 2.3 Commit ראשון:

```bash
git add .
git commit -m "Initial commit - Ready for Heroku"
```

---

## 🔐 שלב 3: התחברות ל-Heroku

### 3.1 התחברות:

```bash
heroku login
```

זה יפתח דפדפן - התחבר שם.

### 3.2 יצירת אפליקציה:

```bash
heroku create your-app-name
```

**דוגמאות לשמות:**
- `your-booking-system`
- `appointments-manager`
- `torli-app` (אם השם פנוי)

**⚠️ חשוב:** שם האפליקציה צריך להיות ייחודי בכל Heroku!

---

## ⚙️ שלב 4: הגדרת משתני סביבה

### 4.1 משתנים חשובים:

```bash
# Security
heroku config:set JWT_SECRET=your-very-strong-secret-key-here
heroku config:set NODE_ENV=production
heroku config:set ALLOWED_ORIGINS=https://your-app-name.herokuapp.com

# Database (Heroku משתמש ב-PostgreSQL, אבל אנחנו משתמשים ב-SQLite)
# ⚠️ חשוב: SQLite לא עובד טוב ב-Heroku (filesystem ephemeral)
# נצטרך לעבור ל-PostgreSQL או להשתמש ב-JawsDB/addon אחר

# Twilio (אם יש)
heroku config:set TWILIO_ACCOUNT_SID=your_twilio_account_sid
heroku config:set TWILIO_AUTH_TOKEN=your_twilio_auth_token
heroku config:set TWILIO_WHATSAPP_FROM=whatsapp:+1234567890

# Email (אם יש)
heroku config:set EMAIL_HOST=smtp.gmail.com
heroku config:set EMAIL_PORT=587
heroku config:set EMAIL_USER=your_email@gmail.com
heroku config:set EMAIL_PASS=your_app_password
heroku config:set EMAIL_FROM=your_email@gmail.com
```

### 4.2 בדיקת משתנים:

```bash
heroku config
```

---

## 🗄️ שלב 5: בסיס נתונים (חשוב!)

**⚠️ בעיה:** SQLite לא עובד טוב ב-Heroku!

Heroku משתמש ב-ephemeral filesystem - קבצים נעלמים כל פעם שהאפליקציה restart.

**פתרונות:**

### אופציה 1: PostgreSQL (מומלץ) ⭐

```bash
# הוסף PostgreSQL addon (חינמי עד 10,000 rows)
heroku addons:create heroku-postgresql:mini
```

**אבל:** צריך לעדכן את הקוד להשתמש ב-PostgreSQL במקום SQLite.

### אופציה 2: JawsDB MySQL (חלופה)

```bash
heroku addons:create jawsdb:free
```

### אופציה 3: SQLite עם persistent storage (לא מומלץ)

אפשר להשתמש ב-SQLite, אבל:
- הנתונים יאבדו בכל restart
- לא מומלץ לפרודקשן

**המלצה:** עבור ל-PostgreSQL או הישאר עם SQLite רק לבדיקות.

---

## 🚀 שלב 6: פריסה

### 6.1 פריסה ראשונה:

```bash
git push heroku main
```

או אם אתה ב-master:
```bash
git push heroku master
```

### 6.2 בדיקה:

```bash
heroku open
```

זה יפתח את האפליקציה בדפדפן.

---

## 📊 שלב 7: ניטור וניהול

### 7.1 לוגים:

```bash
# צפה בלוגים בזמן אמת
heroku logs --tail

# לוגים אחרונים
heroku logs
```

### 7.2 סטטוס:

```bash
heroku ps
```

### 7.3 Restart:

```bash
heroku restart
```

### 7.4 מידע:

```bash
heroku info
```

---

## 🔧 שלב 8: עדכונים עתידיים

אחרי שינויים בקוד:

```bash
git add .
git commit -m "Your commit message"
git push heroku main
```

---

## ⚠️ בעיות נפוצות ופתרונות

### בעיה 1: "Error: Cannot find module"

**פתרון:**
```bash
# ודא ש-node_modules לא ב-.gitignore
# או:
heroku run npm install
```

### בעיה 2: "App crashed"

**פתרון:**
```bash
# בדוק לוגים:
heroku logs --tail

# בדוק משתני סביבה:
heroku config
```

### בעיה 3: Database לא עובד

**פתרון:**
- SQLite לא עובד טוב ב-Heroku
- עבור ל-PostgreSQL או JawsDB

### בעיה 4: Port error

**פתרון:**
- ודא שהקוד משתמש ב-`process.env.PORT`
- Heroku קובע את הפורט אוטומטית

---

## 💰 עלויות

### חינמי (Hobby Tier):
- **Dyno hours:** 550 שעות/חודש
- **Sleep:** אחרי 30 דקות ללא פעילות
- **Database:** PostgreSQL עד 10,000 rows
- **SSL:** כלול

### בתשלום:
- **Hobby:** $7/חודש - ללא sleep
- **Standard:** $25/חודש - יותר כוח

---

## 📝 רשימת בדיקה לפני פריסה

- [ ] Heroku CLI מותקן
- [ ] חשבון Heroku נוצר
- [ ] Git repository מוכן
- [ ] `.gitignore` מעודכן
- [ ] `Procfile` קיים
- [ ] `package.json` עם `start` script
- [ ] `server.js` משתמש ב-`process.env.PORT`
- [ ] משתני סביבה מוגדרים
- [ ] Database addon נוסף (אם צריך)

---

## 🎯 צעדים מהירים (Quick Start)

```bash
# 1. התחבר
heroku login

# 2. צור אפליקציה
heroku create your-app-name

# 3. הגדר משתנים
heroku config:set JWT_SECRET=your-secret-key
heroku config:set NODE_ENV=production

# 4. הוסף PostgreSQL (מומלץ)
heroku addons:create heroku-postgresql:mini

# 5. פרוס
git push heroku main

# 6. פתח בדפדפן
heroku open
```

---

## 📞 משאבים

- **Heroku Dashboard:** https://dashboard.heroku.com
- **Documentation:** https://devcenter.heroku.com
- **Support:** https://help.heroku.com

---

📅 **נוצר:** ${new Date().toLocaleDateString('he-IL')}

