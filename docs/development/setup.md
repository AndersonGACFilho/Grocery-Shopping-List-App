# Development Environment & Setup Guide

## 1. Prerequisites
- **Node.js**: `v20.x` or higher (LTS recommended)
- **Package Manager**: `npm`
- **JDK**: Java Development Kit 17 (for Android builds)
- **Android Studio & SDK**: Android SDK Platform 34+, Android SDK Build-Tools

## 2. Quickstart Setup
```bash
# 1. Clone or open the repository
cd YurMarket

# 2. Install dependencies with exact compatibility
npm install --legacy-peer-deps

# 3. Run typecheck
npm run typecheck

# 4. Run automated test suite
npm test

# 5. Start React Native Metro bundler
npm start
```

To try the app with realistic data, turn on **Settings → Test database (debug)** in a debug build: it switches to a separate database filled with the sample backup. See [Sample Data for Manual Testing](../import-export/sample-data.md).
