# 🔐 פרטי התחברות מנהל

## משתמש ראשון שנוצר:

**שם משתמש:** `admin`  
**סיסמה:** `admin123`  
**אימייל:** `admin@example.com`  
**תפקיד:** `admin`

---

## 🌐 איך להתחבר:

1. לך ל: `http://localhost:8001/login.html`
2. הזן:
   - **שם משתמש:** `admin`
   - **סיסמה:** `admin123`
3. לחץ "התחבר"

---

## ⚠️ חשוב!

**שנה את הסיסמה מיד אחרי ההתחברות הראשונה!**

הסיסמה הנוכחית (`admin123`) היא סיסמה זמנית ולא מאובטחת.

---

## 📝 יצירת משתמשים נוספים:

### דרך 1: דרך דף ההרשמה
1. לך ל: `http://localhost:8001/login.html`
2. לחץ על "הרשמה"
3. מלא פרטים

### דרך 2: דרך שורת פקודה
```bash
npm run create-admin <username> <password> [email] [shop_id]
```

**דוגמאות:**
```bash
# משתמש בסיסי
npm run create-admin manager mypassword123

# משתמש עם אימייל
npm run create-admin manager mypassword123 manager@example.com

# משתמש קשור לעסק מסוים
npm run create-admin manager mypassword123 manager@example.com 1
```

---

## 🔒 אבטחה:

- כל הסיסמאות מוצפנות עם bcrypt
- JWT tokens עם תפוגה של 7 ימים
- Rate Limiting: 5 ניסיונות התחברות / 15 דקות

---

📅 **נוצר:** ${new Date().toLocaleDateString('he-IL')}

