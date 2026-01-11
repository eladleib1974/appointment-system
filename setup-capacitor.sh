#!/bin/bash

# 🚀 סקריפט התקנת Capacitor - הפיכת המערכת לאפליקציה

echo "📱 מתקין Capacitor..."
echo ""

# בדוק אם npm מותקן
if ! command -v npm &> /dev/null; then
    echo "❌ npm לא מותקן. התקן Node.js תחילה."
    exit 1
fi

# התקן Capacitor
echo "📦 מתקין חבילות..."
npm install @capacitor/core @capacitor/cli --save-dev
npm install @capacitor/ios @capacitor/android --save-dev

# אתחל Capacitor
echo "🔧 מאתחל Capacitor..."
npx cap init "תורים" "com.torim.app" --web-dir=public

# הוסף פלטפורמות
echo "📱 מוסיף פלטפורמות..."
npx cap add ios
npx cap add android

# סנכרן קבצים
echo "🔄 מסנכרן קבצים..."
npx cap sync

echo ""
echo "✅ Capacitor הותקן בהצלחה!"
echo ""
echo "📋 השלבים הבאים:"
echo "1. iOS: npx cap open ios"
echo "2. Android: npx cap open android"
echo ""
echo "🎉 המערכת מוכנה להיות אפליקציה!"


