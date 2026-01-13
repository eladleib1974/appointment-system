# 🔧 איך לשנות שם ב-Render

## 🎯 הבעיה:

לא יכול לעדכן את השם של ה-Web Service ב-Render.

---

## ✅ פתרונות:

### אופציה 1: דרך Settings (מומלץ)

1. **ב-Render Dashboard:**
   - לך ל-Web Service שלך
   - לחץ על "Settings" (בתפריט השמאלי)

2. **שנה את השם:**
   - בחלק העליון יש שדה "Name"
   - שנה את השם
   - לחץ "Save Changes"

**⚠️ הערה:** השם משפיע על ה-URL:
- שם: `appointment-system` → URL: `https://appointment-system.onrender.com`
- שם: `my-booking-app` → URL: `https://my-booking-app.onrender.com`

---

### אופציה 2: יצירת שירות חדש (אם אופציה 1 לא עובדת)

אם לא יכול לשנות את השם:

1. **צור Web Service חדש:**
   - Dashboard → "New +" → "Web Service"
   - בחר את אותו repository
   - תן שם חדש
   - העתק את כל ההגדרות מהישן

2. **מחק את הישן:**
   - Settings → "Delete Service"

**⚠️ אזהרה:** זה ישנה את ה-URL!

---

### אופציה 3: שם ה-URL לא משתנה

**חשוב להבין:**

אם כבר יצרת את השירות, ה-URL לא משתנה גם אם תשנה את השם!

**דוגמה:**
- יצרת: `appointment-system` → URL: `https://appointment-system-q3wr.onrender.com`
- שינית שם ל: `my-app` → URL נשאר: `https://appointment-system-q3wr.onrender.com`

**למה?**
- Render נותן URL ייחודי בהתחלה
- השם משפיע רק על ה-Dashboard, לא על ה-URL

---

## 🔍 מה בדיוק אתה רוצה לשנות?

### אם אתה רוצה לשנות את השם ב-Dashboard:

1. Settings → Name → שנה → Save

### אם אתה רוצה URL חדש:

1. צריך ליצור שירות חדש (אופציה 2)

---

## 💡 המלצה:

**אם השם רק ב-Dashboard:**
- זה לא כל כך חשוב
- ה-URL נשאר אותו דבר
- אפשר להשאיר כמו שזה

**אם אתה רוצה URL חדש:**
- צריך ליצור שירות חדש
- או להשתמש ב-Custom Domain (בתשלום)

---

## 📝 צעדים מפורטים:

### לשנות שם ב-Dashboard:

1. **לך ל-Dashboard:**
   ```
   https://dashboard.render.com
   ```

2. **בחר את השירות:**
   - לחץ על `appointment-system`

3. **לך ל-Settings:**
   - בתפריט השמאלי → "Settings"

4. **שנה את השם:**
   - בחלק העליון יש "Name"
   - שנה → "Save Changes"

---

## ⚠️ בעיות נפוצות:

### בעיה: "Save Changes" לא עובד

**פתרון:**
- רענן את הדף
- נסה שוב
- בדוק שיש שינוי (אם לא שינית כלום, כפתור לא יעבוד)

### בעיה: לא רואה את שדה השם

**פתרון:**
- ודא שאתה ב-"Settings"
- לא ב-"Environment" או "Logs"
- צריך להיות בחלק העליון של Settings

### בעיה: רוצה URL חדש

**פתרון:**
- צריך ליצור שירות חדש
- או להשתמש ב-Custom Domain

---

## 🎯 סיכום:

**לשנות שם ב-Dashboard:**
- Settings → Name → שנה → Save

**לשנות URL:**
- צריך ליצור שירות חדש

**האם זה עובד עכשיו?** או שיש בעיה ספציפית?

---

📅 **נוצר:** ${new Date().toLocaleDateString('he-IL')}

