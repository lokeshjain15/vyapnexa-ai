# VyapNexa AI — AI-Powered Inventory & Hyperlocal Promo Assistant

**Intelligence for Every Local Store. Turn Every Stock Into Opportunity.**  
Built for **QUASTECH PromptWars × TECHVANZA 2026**.

> VyapNexa AI is a solution to the **ShopSense — AI-Powered Inventory & Hyperlocal Promo Assistant** problem statement for QUASTECH PromptWars × TECHVANZA 2026.

---

## 1. Project Overview

VyapNexa AI helps independent neighborhood retailers (kirana/grocery stores, bakeries, pharmacies, and boutiques) compete with quick-commerce platforms by converting daily stock tracking into automated batch-level risk triage, margin-safe clearance pricing, and ready-to-share hyperlocal promotions (WhatsApp messages, WhatsApp Status copy, and printable counter posters)—with zero login friction.

## 2. Problem Statement

Independent local shops still track stock manually on paper or basic spreadsheets, causing:
- Avoidable dead stock and capital lock-up
- Missed product expiry dates and spoilage write-offs
- Unexpected stockouts on fast-moving essentials
- Lack of time or tools to turn excess/near-expiry inventory into local neighborhood sales via WhatsApp and in-store displays

## 3. Solution

VyapNexa AI separates **deterministic retail intelligence** from **generative marketing copy**:
- **Batch-Aware Stock Triage & FEFO Engine** (`src/domain/batchEngine.ts`, `src/domain/triageEngine.ts`) tracks batches, enforces First Expiry, First Out (FEFO) sales, separates expired from near-expiry units, blocks zero-stock/expired/pharmacy promotions, and computes velocity-based reorder points.
- **Smart Clearance & Profit Simulator** (`src/domain/discountEngine.ts`) calculates suggested markdowns, hypothetical revenue, gross profit, recovery value, and avoided write-offs with configurable minimum profit margins and below-cost guardrails.
- **Server-Side Gemini AI Promo Assistant** (`api/generate-promo.ts`, default `gemini-3.1-flash-lite`) generates localized copy in **English, Hindi, Hinglish, Marathi, and Gujarati** across 5 tones, backed by factual verification and a clearly labeled template fallback.

## 4. Architecture Diagram

```mermaid
flowchart LR
  UI["React 19 + Tailwind CSS UI"] --> Domain["Deterministic Domain Layer (FEFO, Triage, Clearance, Analytics)"]
  Domain --> Storage["Versioned LocalStorage v2 + JSON Backup/Restore"]
  UI --> PromoAPI["POST /api/generate-promo (Vercel Serverless)"]
  PromoAPI --> ZodCheck["Zod Schema & Safety Guardrails"]
  ZodCheck --> Gemini["Google Gemini API (gemini-3.1-flash-lite)"]
  Gemini --> FactCheck["Post-Generation Fact Verifier"]
  PromoAPI -.->|"API Unavailable / Fallback"| Template["Verified Multilingual Template Fallback"]
```

## 5. Technology Stack

- **Frontend**: React 19, Vite, TypeScript (strict), Tailwind CSS v4, Lucide React, Zod, Firebase Auth Client SDK (`firebase/auth`)
- **Backend / Serverless**: 6 Vercel Serverless Functions (`api/auth.ts`, `api/business.ts`, `api/inventory.ts`, `api/commerce.ts`, `api/store.ts`, `api/generate-promo.ts`) backed by `firebase-admin` ID token verification + Google Gemini REST API (`gemini-3.1-flash-lite`)
- **Database**: MongoDB (`vyapnexa` — multi-tenant collections: `users`, `stores`, `products`, `suppliers`, `customers`, `purchaseOrders`, `salesOrders`, `expenses`, `inventoryMovements`, `campaigns`, `auditLogs`, `rate_limits`)
- **Public Demo Persistence**: Isolated browser LocalStorage (`shopsense_ai_state_v2`) + JSON backup/restore + CSV import/export
- **Testing & Quality**: Vitest, React Testing Library, jsdom, ESLint

> **Note on storage key:** The internal storage key `shopsense_ai_state_v2` is intentionally preserved from Phase 2 to avoid any user data migration risk. VyapNexa AI is the product brand; the internal storage identifier is a legacy implementation detail.

## 6. Local Setup & Environment Variables

### Prerequisites
- Node.js 20+ and npm

### Installation
```bash
npm install
cp .env.example .env.local
```

### Environment Variables (`.env.local` — never commit real keys)
- `MONGODB_URI`: Server-side MongoDB connection string (`mongodb://localhost:27017` for local dev; **MongoDB Atlas `mongodb+srv://...` required for Vercel production**).
- `MONGODB_DB`: Database name (defaults to `vyapnexa`).
- `GEMINI_API_KEY`: Server-side Google Gemini API key (never prefixed with `VITE_`). If omitted, the app seamlessly uses the verified template fallback.
- `GEMINI_MODEL`: Optional model name (defaults to `gemini-3.1-flash-lite`).
- `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`: Public Firebase Web SDK client configuration.
- `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` (or `FIREBASE_SERVICE_ACCOUNT_JSON`): Server-side Firebase Admin credentials (never prefix with `VITE_`).

### Firebase & MongoDB Atlas Setup (Production)
1. **Firebase Project**: Create/select a project in Firebase Console -> Register a Web App -> copy public `VITE_FIREBASE_*` keys to `.env.local` and Vercel.
2. **Authentication Providers**: Enable **Google** and **Email/Password** in Firebase Authentication -> Sign-in method. Add your localhost and Vercel domain under **Authorized domains**.
3. **Firebase Admin**: In Project Settings -> Service Accounts -> Generate New Private Key -> set `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY` in `.env.local` and Vercel Environment Variables.
4. **MongoDB Atlas**: Create an M0/dedicated cluster -> create a restricted database user with `readWrite` on `vyapnexa` -> allow Vercel network access -> set `MONGODB_URI` in Vercel Environment Variables.

### Run Locally
```bash
npm run dev
```

## 7. Inventory Intelligence & Clearance Formulas

- **FEFO (First Expiry, First Out)**: Active unexpired batches are sorted by `expiryDate` ascending; sales deduct from the earliest-expiring eligible batch first and never touch expired or quarantined batches.
- **Daily Sales Velocity**: `totalUnitsSold / max(7, observationDays)` when sufficient history exists (`daysTracked >= 14` or `>= 2` sales records). Missing history is explicitly marked `INSUFFICIENT_HISTORY` and never labeled dead stock.
- **Reorder Point (ROP)**:
  - `Safety Stock = ceil(Average Daily Sales × Safety Stock Days)`
  - `Reorder Point = max(Min Threshold, ceil(Average Daily Sales × Lead Time + Safety Stock))`
  - `Estimated Days Until Stockout = Sellable Quantity / Average Daily Sales`
- **Clearance Margin & Recovery**:
  - `Discounted Price = Selling Price × (1 - Discount% / 100)`
  - `Hypothetical Recovery Value = Discounted Price × Eligible Clearance Qty`
  - `Estimated Avoided Write-Off = Cost Price × Eligible Clearance Qty` (for near-expiry/dead stock)
  - Below-cost discounts are prevented by default and require explicit merchant confirmation.

## 8. Security Safeguards & Multi-Tenant Cloud Architecture

- **Server-Side Credentials**: `GEMINI_API_KEY`, `MONGODB_URI`, and Firebase Admin service account credentials (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`) are read only inside serverless functions (`api/*.ts`, `server/*.ts`) and Vite dev middleware, never bundled into client JS or prefixed with `VITE_`.
- **Firebase ID Token Authentication & Store Ownership**:
  - Authenticated merchants sign in via Firebase Auth (Google OAuth or Email/Password).
  - Every `/api/auth`, `/api/business`, `/api/inventory`, and `/api/commerce` request requires a valid `Authorization: Bearer <Firebase ID Token>` verified server-side via `firebase-admin` (`server/firebaseAdmin.ts`, `server/authMiddleware.ts`).
  - `requireStoreOwnership()` enforces `store.ownerUid === user.uid` on every store read and mutation, returning `403 Forbidden` for cross-user access.
- **Public Demo Isolation**: Visitors without signing in can click **Explore Live Demo** to run entirely in their browser's isolated `localStorage`. Demo data (`isDemo: true`) is never synced to MongoDB.
- **MongoDB-Backed Rate Limiting**: Atomic sliding-window counters in MongoDB (`rate_limits` collection) enforce per-UID/IP limits across `/api/auth`, `/api/business`, `/api/inventory`, `/api/commerce`, `/api/store`, and `/api/generate-promo`, returning HTTP `429` with `Retry-After`.
- **Optimistic Concurrency & Idempotency**: Store settings carry a monotonic `rev` counter (`PUT /api/business` requires `expectedRev` and returns `409 Conflict` on stale writes). Purchase Order receipts and Sales Orders use `idempotencyKey` guards to prevent duplicate stock mutations.
- **Zero-Stock, Expired & Pharmacy Protection**: Enforced across domain logic, UI eligibility, and server-side Zod validation (`promoSchema.ts`). Prescription medicines are permanently blocked; Pharmacy & OTC is disabled by default.
- **Prompt-Injection & Fact Verification**: Inventory text is stripped of control characters and isolated as untrusted JSON data; AI outputs are validated against `generatedPromoContentSchema` and checked by `verifyGeneratedFacts()` to reject medical claims or invented discounts.
- **CSV Formula Injection Prevention**: Exported cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` are prefixed with `'` (`sanitizeCsvCell`).
- **HTTP Security Headers**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`, `Cache-Control: no-store`, strict `Content-Security-Policy`, `Referrer-Policy`, and `Permissions-Policy`.

## 9. Accessibility Implementation (WCAG 2.2 AA)

- Semantic landmarks, skip-to-content link, and consistent heading hierarchy
- Native `<dialog>` modals (`showModal()`) with top-layer focus containment, `Esc` dismissal, and `overscroll-behavior: contain`
- Non-color-only status badges (icons + text), `aria-live="polite"` announcements, visible `:focus-visible` outlines, and `@media (prefers-reduced-motion: reduce)` support

## 10. Testing Commands

```bash
npm run lint
npm run typecheck
npm run test
npm run test:coverage
npm run build
```

## 11. Known Limitations & Production Requirements

- **MongoDB Atlas for Production**: Local `mongodb://localhost:27017` works only for local development. For Vercel production, configure a **MongoDB Atlas** cluster with `MONGODB_URI`, `MONGODB_DB`, `MONGODB_DNS_SERVERS` (if needed), `GEMINI_API_KEY`, and Firebase Admin credentials in Vercel Environment Variables.
- **Client-Supplied Facts**: Without a central POS hardware integration, inventory quantities and prices originate from merchant input or CSV import.
- **Future Improvements**: Barcode/camera scanning for fast batch intake, automated POS receipt OCR parsing, and multi-staff role-based access control (RBAC).

## 12. Competition Evaluation Criteria Mapping

| Criterion | Implementation Highlights |
|---|---|
| **Code Quality** | Modular domain/data/service/UI architecture, strict TypeScript (`tsc --noEmit` 0 errors), ESLint 0 warnings |
| **Security** | Firebase Admin ID token verification, per-user store ownership isolation, server-only `GEMINI_API_KEY` & `MONGODB_URI`, Zod validation, CSV formula sanitization, CSP headers, prompt-injection isolation |
| **Efficiency** | Deterministic local triage (zero wasted AI calls), compact prompts, code-split chunks (~130 KB gzipped main bundle) |
| **Testing** | 47 automated Vitest + RTL tests covering FEFO batches, triage boundaries, clearance/pharmacy safety, multi-tenant SaaS security, onboarding persistence, and UI workflows |
| **Accessibility** | Native `<dialog>`, keyboard navigation, skip-to-content link, `aria-live` announcements, reduced-motion & contrast compliance |
| **Problem Alignment** | End-to-end kirana/bakery/pharmacy workflow: Batch/FEFO stock → Triage → Clearance Simulator → Multilingual WhatsApp & Printable Poster + Suppliers/PO/Sales/Expenses |
