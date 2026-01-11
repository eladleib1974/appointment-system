# 📱 Capacitor - הוראות מהירות

## ✅ מה הותקן?

- ✅ Capacitor Core & CLI
- ✅ iOS Platform
- ✅ Android Platform
- ✅ Splash Screen Plugin
- ✅ כל הקבצים מסונכרנים

---

## 🍎 בניית אפליקציה ל-iOS

### שלב 1: פתח את הפרויקט ב-Xcode

```bash
cd appointment-management
npx cap open ios
```

### שלב 2: ב-Xcode

1. **בחר את המכשיר:**
   - בחר iPhone Simulator או מכשיר אמיתי

2. **הרץ את האפליקציה:**
   - לחץ על ▶️ (Play) או `Cmd + R`

3. **בניית אפליקציה לפרסום:**
   - Product → Archive
   - Distribute App
   - בחר App Store Connect / Ad Hoc / Enterprise

---

## 🤖 בניית אפליקציה ל-Android

### שלב 1: פתח את הפרויקט ב-Android Studio

```bash
cd appointment-management
npx cap open android
```

### שלב 2: ב-Android Studio

1. **חכה לסינכרון:**
   - Android Studio יסתנכרן אוטומטית

2. **הרץ את האפליקציה:**
   - לחץ על ▶️ (Run) או `Shift + F10`
   - בחר Emulator או מכשיר אמיתי

3. **בניית APK/AAB:**
   - Build → Generate Signed Bundle / APK
   - בחר APK או Android App Bundle
   - העלה ל-Google Play Console

---

## 🔄 עדכון קבצים

**אחרי כל שינוי בקוד:**

```bash
npx cap sync
```

זה מעתיק את הקבצים מ-`public/` לתיקיות iOS ו-Android.

---

## 📝 שינויים שנעשו

### `capacitor.config.json`
- ✅ הוגדר `appId`: `com.torim.app`
- ✅ הוגדר `appName`: `תורים`
- ✅ הוגדר `webDir`: `public`
- ✅ הוגדר `server.url`: `http://192.168.1.130:8001`
- ✅ הוגדר `cleartext`: `true` (לפיתוח)
- ✅ הוגדר Splash Screen

---

## 🚀 השלבים הבאים

### 1. בדיקה על מכשיר אמיתי

**iOS:**
- חבר iPhone למחשב
- בחר את המכשיר ב-Xcode
- הרץ את האפליקציה

**Android:**
- הפעל Developer Options בטלפון
- הפעל USB Debugging
- חבר למחשב
- בחר את המכשיר ב-Android Studio
- הרץ את האפליקציה

### 2. שינוי כתובת השרת

**לפיתוח:**
- כבר מוגדר: `http://192.168.1.130:8001`

**לפרודקשן:**
עדכן ב-`capacitor.config.json`:
```json
{
  "server": {
    "url": "https://your-domain.com",
    "cleartext": false
  }
}
```

### 3. הוספת אייקונים

**iOS:**
- `ios/App/App/Assets.xcassets/AppIcon.appiconset/`
- הוסף תמונות בגדלים שונים

**Android:**
- `android/app/src/main/res/mipmap-*/`
- הוסף `ic_launcher.png` בגדלים שונים

### 4. פרסום בחנויות

**App Store (iOS):**
1. צור Apple Developer Account ($99/שנה)
2. ב-Xcode: Product → Archive
3. העלה ל-App Store Connect
4. שלח לבדיקה

**Google Play (Android):**
1. צור Google Play Developer Account ($25 חד פעמי)
2. ב-Android Studio: Build → Generate Signed Bundle
3. העלה ל-Google Play Console
4. שלח לבדיקה

---

## 🐛 פתרון בעיות

### השרת לא נגיש מהאפליקציה

**בדוק:**
1. השרת רץ על `http://192.168.1.130:8001`
2. הטלפון והמחשב באותו רשת WiFi
3. ב-`capacitor.config.json` הוגדר `cleartext: true`

### האפליקציה לא נפתחת

**iOS:**
- בדוק ש-Xcode מותקן
- בדוק ש-CocoaPods מותקן: `sudo gem install cocoapods`

**Android:**
- בדוק ש-Android Studio מותקן
- בדוק ש-JDK מותקן

### שגיאות build

**iOS:**
```bash
cd ios/App
pod install
```

**Android:**
- ב-Android Studio: File → Sync Project with Gradle Files

---

## 📞 עזרה

- תיעוד Capacitor: https://capacitorjs.com/docs
- קהילה: https://forum.ionicframework.com

---

**בהצלחה! 🎉**


