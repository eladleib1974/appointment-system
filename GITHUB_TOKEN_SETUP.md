# 🔐 הגדרת GitHub Token

## 📝 צעדים מהירים:

### 1. צור Token ב-GitHub

1. **לך ל:** https://github.com/settings/tokens
2. **לחץ:** "Generate new token" → "Generate new token (classic)"
3. **שם:** `appointment-system`
4. **תפוגה:** 90 days (או No expiration)
5. **בחר permissions:**
   - ✅ `repo` (גישה ל-repositories)
6. **לחץ:** "Generate token"
7. **⚠️ חשוב:** העתק את הקוד מיד! (תראה אותו רק פעם אחת!)

---

### 2. הוסף את ה-Token

**אחרי שיצרת את ה-Token, הרץ:**

```bash
cd appointment-management

# החלף YOUR_TOKEN עם הקוד שיצרת:
git remote set-url origin https://YOUR_TOKEN@github.com/eladleib1974/appointment-system.git
```

**דוגמה:**
```bash
git remote set-url origin https://ghp_xxxxxxxxxxxxxxxxxxxx@github.com/eladleib1974/appointment-system.git
```

---

### 3. נסה שוב

```bash
git push origin main
```

עכשיו זה אמור לעבוד! ✅

---

## 🔒 שמירה מאובטחת

אם אתה רוצה לשמור את ה-Token בצורה מאובטחת יותר:

```bash
# שמור ב-Git Credential Helper
git config --global credential.helper osxkeychain
```

---

📅 **נוצר:** ${new Date().toLocaleDateString('he-IL')}

