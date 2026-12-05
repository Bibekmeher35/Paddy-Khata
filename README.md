# Paddy Khata — Raw Rice (Paddy) Collector & Procurement App

Cross-platform **Android, iOS, and Web** application built from a single codebase with **React Native (Expo SDK 53)**, **Expo Router**, **React Native Web**, **NativeWind (Tailwind CSS)**, **TypeScript**, and **Supabase (PostgreSQL + Realtime + Auth)** with **offline-first queueing**.

---

## 1. Key Features

- **Role-Based Access:**
  - **Collector (Admin):** Full CRUD for farmers, packet-by-packet rice weigh-ins, pre-harvest advances, physical cash settlements, WhatsApp/SMS notifications, and Excel/PDF reports.
  - **Farmer Portal (Read-Only):** Farmers log in with their **Phone Number** (or optional **Email**). **Joint Accounts** allow *any* registered joint holder's phone number to log in and view the shared ledger, pending advances with reasons, and download PDF/Excel statements.
- **Strict Date & Time Tracking (`TIMESTAMPTZ` / ISO 8601):** Every procurement weigh-in, advance, and cash settlement records and displays exact Date & Time (e.g., `05 Dec 2026, 04:30 PM`).
- **Offline Resilience:** Writes made during rural network drops are persisted to `AsyncStorage` and queued for automatic replay as soon as `@react-native-community/netinfo` detects connectivity, indicated by a live **Synced / Offline - Pending Sync / Local Mode** badge.
- **Cross-Platform Exports:**
  - **Excel (`.xlsx`):** 3-sheet workbook (*Procurement & Weights*, *Pending Advances*, *Summary*) via `xlsx` (SheetJS), using `expo-file-system` + `expo-sharing` on mobile and Blob download on web.
  - **PDF (`.pdf`):** Printable A4 summary reports, individual farmer statements, and weigh-in settlement slips with bag grids and signature lines via `expo-print` + `expo-sharing` on mobile and browser print/PDF dialog on web.
- **No Online Payment Gateway:** Pure physical cash & paddy delivery ledger.

---

## 2. Project Setup

### Option A: Using this Repository Directly
```bash
npm install
cp .env.example .env
```

### Option B: Starting Fresh with `create-expo-app`
If scaffolding from scratch:
```bash
npx create-expo-app@latest paddy-khata --template blank-typescript
cd paddy-khata
npx expo install expo-router expo-constants expo-linking expo-status-bar expo-file-system expo-print expo-sharing react-native-safe-area-context react-native-screens react-native-reanimated react-native-web react-dom @expo/metro-runtime react-native-svg @react-native-async-storage/async-storage @react-native-community/netinfo @react-native-community/datetimepicker
npm install @supabase/supabase-js lucide-react-native xlsx nativewind
npm install -D tailwindcss@^3.4.17
```

---

## 3. Supabase Database Setup

1. Create a new project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** and run the full script in [`supabase/schema.sql`](./supabase/schema.sql).
   - Creates `farmers` (with `joint_holders` JSONB & auto-maintained `total_pending_advance` via trigger), `advances`, `procurements`, `business_settings`, and `user_roles`.
   - Creates atomic RPC `record_procurement_atomic` and joint-account-aware `farmer_portal_login`.
   - Enables Row-Level Security (RLS) and Supabase Realtime.
3. Create your Collector user in **Authentication → Users** (e.g., `collector@yourdomain.com`), copy its UUID, and run:
   ```sql
   INSERT INTO public.user_roles (user_id, role, full_name)
   VALUES ('<COLLECTOR_USER_UUID>', 'collector', 'Rajesh Verma');
   ```
4. Copy your Project URL and Anon Key into `.env`:
   ```env
   EXPO_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
   ```

> **Note:** If `.env` is left unconfigured, you can still tap **"Open Offline / Local Ledger Mode"** on the login screen to test all Collector and Farmer Portal features immediately with local persistence and pre-loaded sample data.

---

## 4. Running the App

```bash
# Start Expo Dev Server
npx expo start

# Run directly on platforms
npm run android
npm run ios
npm run web

# TypeScript check
npm run typecheck
```
