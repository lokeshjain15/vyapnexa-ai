<div align="center">
  <img src="public/logo.svg" alt="VyapNexa AI Logo" width="84" height="84" />
  <h1>VyapNexa AI</h1>
  <p><strong>Intelligence for Every Local Store. Turn Every Stock Into Opportunity.</strong></p>
  <p>
    Full-stack AI-powered inventory intelligence, FEFO batch triage, clearance profit simulation,
    and multilingual hyperlocal promo assistant built for independent neighborhood retailers.
  </p>

  <p>
    <a href="https://vyapnexa-ai.vercel.app"><strong>Live Application</strong></a> ·
    <a href="https://github.com/lokeshjain15/vyapnexa-ai"><strong>GitHub Repository</strong></a> ·
    <a href="#21-demo-instructions-for-judges"><strong>Judge Demo Guide</strong></a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/React-19.1-61DAFB?logo=react&logoColor=white" alt="React 19.1" />
    <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white" alt="TypeScript 5.8" />
    <img src="https://img.shields.io/badge/Vite-6.3-646CFF?logo=vite&logoColor=white" alt="Vite 6.3" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-4.1-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4.1" />
    <img src="https://img.shields.io/badge/MongoDB-7.9-47A248?logo=mongodb&logoColor=white" alt="MongoDB" />
    <img src="https://img.shields.io/badge/Firebase-13.4-FFCA28?logo=firebase&logoColor=black" alt="Firebase" />
    <img src="https://img.shields.io/badge/Gemini_API-3.1_Flash_Lite-4285F4?logo=google&logoColor=white" alt="Gemini API" />
    <img src="https://img.shields.io/badge/Tests-71%2F71_Passing-10B981" alt="71/71 Tests Passing" />
    <img src="https://img.shields.io/badge/TypeScript_%26_ESLint-0_Errors-10B981" alt="0 TypeScript and ESLint Errors" />
    <a href="https://github.com/lokeshjain15/vyapnexa-ai/actions/workflows/ci.yml"><img src="https://github.com/lokeshjain15/vyapnexa-ai/actions/workflows/ci.yml/badge.svg" alt="CI Quality Gate" /></a>
  </p>
</div>

---

> **Competition Submission:** Built for **QUASTECH PromptWars × TECHVANZA 2026**  
> **Official Problem Statement:** *ShopSense — AI-Powered Inventory & Hyperlocal Promo Assistant*  
> **Developer:** Lokesh Ashok Dugar (Solo Participant)

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Official Problem Statement](#2-official-problem-statement)
3. [Problem-to-Solution Mapping](#3-problem-to-solution-mapping)
4. [Application Features](#4-application-features)
5. [Product Workflow](#5-product-workflow)
6. [System Architecture](#6-system-architecture)
7. [Technology Stack](#7-technology-stack)
8. [AI Integration](#8-ai-integration)
9. [Inventory Intelligence Algorithms](#9-inventory-intelligence-algorithms)
10. [Database Architecture](#10-database-architecture)
11. [API Documentation](#11-api-documentation)
12. [Security Architecture](#12-security-architecture)
13. [Responsive Design and Accessibility](#13-responsive-design-and-accessibility)
14. [Quick Start Guide](#14-quick-start-guide)
15. [Environment Variables](#15-environment-variables)
16. [Testing and Quality Assurance](#16-testing-and-quality-assurance)
17. [Deployment](#17-deployment)
18. [Official Hackathon Evaluation Mapping](#18-official-hackathon-evaluation-mapping)
19. [Repository Structure](#19-repository-structure)
20. [Known Limitations and Future Scope](#20-known-limitations-and-future-scope)
21. [Demo Instructions for Judges](#21-demo-instructions-for-judges)
22. [Developer and Acknowledgements](#22-developer-and-acknowledgements)

---

## 1. Executive Summary

**VyapNexa AI** is a full-stack, multi-tenant inventory intelligence and hyperlocal promotion platform built for independent local retailers—including kirana/grocery stores, bakeries, pharmacies, and boutiques.

It converts daily stock, batch, and transaction tracking into actionable retail decisions:
- **Reduce inventory waste** by flagging near-expiry batches before spoilage occurs and enforcing First Expiry, First Out (FEFO) deduction.
- **Identify near-expiry and dead stock** deterministically using batch dates, stock thresholds, and sales velocity.
- **Prevent avoidable stockouts** with lead-time and safety-stock-aware reorder points.
- **Improve stock and commerce management** across suppliers, purchase orders, sales orders, customer records, and store expenses.
- **Generate localized promotional content** in five Indian retail languages (English, Hindi, Hinglish, Marathi, Gujarati) with WhatsApp sharing and downloadable promotional posters.
- **Support data-driven business decisions** through clearance profit simulation and store-level analytics.

---

## 2. Official Problem Statement

**ShopSense — AI-Powered Inventory & Hyperlocal Promo Assistant**

Independent neighborhood stores (kirana stores, bakeries, pharmacies, and boutiques) still rely heavily on manual paper registers or basic spreadsheets. This creates recurring operational losses:
- **Expiry write-offs:** Perishable items expire unnoticed on shelves because batches are not tracked by expiry date.
- **Dead & excess stock:** Slow-moving inventory locks up working capital without visibility into daily sales velocity.
- **Sudden stockouts:** Fast-moving essentials run out unexpectedly when reorder points are not tied to lead time and demand.
- **Missed hyperlocal demand:** Store owners lack time, copywriting tools, or design skills to turn slow/near-expiry inventory into neighborhood WhatsApp campaigns and in-store posters.

VyapNexa AI addresses this challenge by pairing a **deterministic retail intelligence engine** (FEFO batches, risk triage, reorder points, and margin-safe clearance math) with a **server-side Gemini AI promo assistant** and an **instant login-free demo mode** alongside **Firebase + MongoDB Atlas multi-tenant cloud persistence**.

---

## 3. Problem-to-Solution Mapping

| Problem | VyapNexa AI Solution | Expected Business Benefit |
|---|---|---|
| **Manual inventory tracking** | Structured product & batch CRUD, CSV bulk import/export, and JSON backup/restore | Replaces error-prone paper registers with searchable, auditable stock records |
| **Dead stock** | Velocity-based `DEAD_STOCK` / `SLOW_MOVING` triage (`INSUFFICIENT_HISTORY` guard for new SKUs) | Surfaces stagnant capital early without misclassifying newly added products |
| **Missed expiry dates** | Batch-level expiry tracking, `EXPIRING_SOON` alerts, and `EXPIRED` quarantine | Reduces spoilage write-offs and prevents accidental sale or promotion of expired stock |
| **Unexpected stockouts** | `calculateReorderRecommendation()` using daily velocity, supplier lead time, and safety stock | Triggers timely restock alerts before high-velocity essentials hit zero |
| **Excess inventory** | Overstock detection (`EXCESS_STOCK`) linked directly to the Smart Clearance Engine | Converts overstocked shelves back into working capital |
| **Unprofitable discounts** | Profit Simulator with `minProfitMarginPct` cap and explicit below-cost confirmation guard | Prevents margin erosion while maximizing recovery value on at-risk stock |
| **Limited marketing expertise** | Server-side Gemini AI Promo Assistant across 5 languages and 5 tones with template fallback | Produces ready-to-send retail copy in seconds without marketing expertise |
| **WhatsApp promotions** | One-click WhatsApp message + WhatsApp Status formatting with copy and `wa.me` share | Reaches neighborhood customers directly on their primary messaging channel |
| **In-store promotional posters** | HTML5 Canvas poster generator (`posterGenerator.ts`) & live `PosterPreview` PNG download | Enables printable counter displays with store name, locality, pricing, and CTA |
| **Lack of actionable business insights** | Dashboard KPIs, Analytics charts, Sales/PO/Expense ledgers, and gross profit tracking | Replaces guesswork with clear visibility into revenue, margin, expenses, and risk |

---

## 4. Application Features

### Access, Authentication & Account Management
- **Public Landing Page** (`LandingPage.tsx`): Presents VyapNexa AI capabilities, problem alignment, and direct entry into **Explore Live Demo**, **Sign In**, or **Get Started**.
- **Public Interactive Demo Without Login**: Isolated browser `localStorage` mode seeded with 20 realistic Indian retail SKUs and sample commerce records—no account required.
- **Google Sign-In & Email/Password Auth** (`AuthView.tsx`, `firebaseClient.ts`): Firebase Authentication supporting Google OAuth popup/redirect, email/password registration, email verification checks, and password reset.
- **4-Step Merchant Onboarding** (`OnboardingWizard.tsx`): Collects owner profile, store identity, locality/currency, and operational thresholds to provision an isolated cloud store.
- **Personal & Business Profiles** (`ProfileView.tsx`, `BusinessView.tsx`): Update merchant contact details, preferred promo language, GSTIN, invoice prefix, tax rate, and store settings with optimistic concurrency (`rev`) and audit logs.

### Inventory, Batch & Risk Intelligence
- **Smart Inventory Dashboard** (`DashboardView.tsx`): Real-time KPIs for inventory value, urgent expiry/stockout risks, revenue, and quick navigation.
- **Inventory & Batch Management** (`InventoryView.tsx`, `ProductFormModal.tsx`, `StockActionModal.tsx`): Add, edit, archive/delete products, receive stock batches with expiry dates & suppliers, and record damaged/expired write-offs.
- **FEFO Stock Deduction** (`batchEngine.ts`): Automatically deducts sales from the earliest-expiring unexpired batch first and blocks sales from expired batches.
- **Automated Stock Triage** (`triageEngine.ts`): Classifies every product into `OUT_OF_STOCK`, `EXPIRED`, `EXPIRING_SOON`, `LOW_STOCK`, `DEAD_STOCK`, `SLOW_MOVING`, `EXCESS_STOCK`, or `HEALTHY`.
- **Expiry Monitoring & Stockout Prevention**: Separates expired units from sellable stock (`sellableQuantity`) and computes `estimatedDaysUntilStockout`.
- **Reorder Recommendations**: Calculates `safetyStockUnits` and `reorderPoint` from sales velocity, supplier lead time, and safety stock days.
- **CSV Import/Export & Backup/Restore** (`CsvImportModal.tsx`, `csvUtils.ts`, `storage.ts`): Bulk product import, formula-injection-safe CSV export, and Zod-validated JSON backup/restore.

### Clearance & Hyperlocal AI Marketing
- **Smart Clearance Engine & Profit Simulator** (`ClearanceView.tsx`, `discountEngine.ts`): Recommends margin-safe markdowns and simulates discounted price, estimated revenue, gross margin, recovery value, and avoided write-offs.
- **Gemini AI Promo Assistant** (`PromoAssistantView.tsx`, `api/generate-promo.ts`): Generates structured headlines, WhatsApp messages, WhatsApp Status copy, poster text, and CTAs.
- **Five-Language Promotional Generation**: Supports **English, Hindi, Hinglish, Marathi, and Gujarati** across 5 store-friendly tones.
- **WhatsApp Sharing & Downloadable Posters** (`PosterPreview.tsx`, `posterGenerator.ts`): Copy formatted WhatsApp text, open WhatsApp share links, and export PNG promotional posters.
- **Campaign History**: Persists approved campaigns in MongoDB (`campaigns` collection) or demo state.

### Commerce, Financials & UX
- **Suppliers & Customers** (`SuppliersView.tsx`, `CustomersView.tsx`): Manage vendor lead times, payment terms, GSTIN, and regular customer directories.
- **Purchase Orders** (`PurchaseOrdersView.tsx`): Create POs (`Draft`/`Ordered`) and receive partial or full deliveries idempotently directly into product batches.
- **Sales Orders & Printable Invoices** (`SalesOrdersView.tsx`): Create FEFO-deducted sales orders, process refunds (restoring stock), preview receipts/tax invoices, print/save PDF, and download JSON records.
- **Expenses & Business Analytics** (`ExpensesView.tsx`, `AnalyticsView.tsx`): Track store operating expenses, category distributions, stock health breakdowns, and sales trends.
- **Notifications, Cloud Sync & Responsive Navigation** (`AppShell.tsx`): Collapsible desktop sidebar, mobile drawer, sync status indicator, and in-app notifications.

---

## 5. Product Workflow

```mermaid
flowchart TD
    Start([Visitor Opens VyapNexa AI]) --> Choice{Access Mode}
    Choice -->|Explore Live Demo| Demo[Isolated LocalStorage Demo Store]
    Choice -->|Sign Up / Sign In| Auth[Firebase Auth + 4-Step Merchant Onboarding]
    Auth --> Biz[Business Profile & Store Provisioned in MongoDB]
    Biz --> Inv[Inventory & Batch Input / CSV Import]
    Demo --> Inv
    Inv --> Triage[Deterministic Stock Risk Analysis & FEFO Engine]
    Triage --> Actions[Recommended Actions: Reorder, Write-off, or Clearance]
    Actions --> Clearance[Clearance Pricing & Margin Profit Simulator]
    Clearance --> Promo[Gemini AI Promotion / Verified Template Fallback]
    Promo --> Approve[Merchant Review & Human Approval]
    Approve --> Share[WhatsApp Share & Printable Counter Poster]
    Share --> Sales[Recorded FEFO Sales & Orders]
    Sales --> Analytics[Updated Inventory, Batches & Business Analytics]
```

---

## 6. System Architecture

```mermaid
flowchart LR
    subgraph Client ["Browser Client (React 19 + TypeScript + Vite)"]
        UI["UI Views & Modals"]
        Domain["Deterministic Domain Engine (FEFO, Triage, Clearance, Analytics)"]
        DemoLS["Isolated Demo Mode (localStorage)"]
        FBClient["Firebase Web Auth SDK"]
    end

    subgraph Vercel ["Vercel Serverless Functions (/api/*)"]
        AuthMW["Auth Middleware (Firebase Admin ID Token + Store Ownership)"]
        Zod["Zod Request & Schema Validation"]
        AuthAPI["/api/auth & /api/business"]
        InvAPI["/api/inventory & /api/commerce"]
        PromoAPI["/api/generate-promo (Fact Verifier + Fallback)"]
        LegacyAPI["/api/store (Token-Hashed Sync)"]
    end

    subgraph Cloud ["External Services & Persistence"]
        FBAuth["Firebase Authentication"]
        Mongo["MongoDB Atlas (12 Collections + Rate Limits)"]
        Gemini["Google Gemini API (gemini-3.1-flash-lite)"]
    end

    UI --> Domain
    UI --> DemoLS
    UI --> FBClient
    FBClient <--> FBAuth
    UI -->|"Authorization: Bearer ID_Token"| AuthMW
    AuthMW --> Zod
    Zod --> AuthAPI
    Zod --> InvAPI
    Zod --> LegacyAPI
    AuthAPI --> Mongo
    InvAPI --> Mongo
    LegacyAPI --> Mongo
    UI --> PromoAPI
    PromoAPI --> Gemini
    PromoAPI -.->|"Rate Limit / Fallback"| Mongo
```

- **Authenticated Merchant Data:** Stored per-tenant in **MongoDB Atlas**, keyed by `ownerUid` and `storeId`, accessed exclusively through Firebase ID token verification.
- **Public Demo Data:** Runs 100% locally in the browser (`localStorage`), completely isolated from MongoDB and real merchant stores.

---

## 7. Technology Stack

Verified against `package.json`:

| Layer | Technology | Version | Purpose |
|---|---|---|---|
| **Frontend UI** | React | `^19.1.0` | Component-based SPA interface |
| **Language** | TypeScript | `^5.8.3` | Strict static typing (`noEmit`, strict checks) |
| **Build Tool** | Vite | `^6.3.5` | Dev server, local API middleware, code-split production build |
| **Styling** | Tailwind CSS | `^4.1.7` | Utility-first responsive UI (`@tailwindcss/vite`) |
| **Icons** | Lucide React | `^0.511.0` | Accessible vector iconography |
| **Validation** | Zod | `^3.25.0` | Runtime schema validation for APIs, forms, AI output, backups |
| **Authentication (Client)** | Firebase Web SDK | `^13.4.0` | Google OAuth, Email/Password, ID tokens |
| **Authentication (Server)** | Firebase Admin SDK | `^13.10.0` | Server-side ID token verification (`firebase-admin/auth`) |
| **Database** | MongoDB Driver (Atlas) | `^7.9.1` | Multi-tenant persistence, transactions/updates, rate limiting |
| **Serverless Runtime** | Vercel Node Functions | `@vercel/node ^5.1.18` | Production API endpoints (`api/*.ts`) |
| **AI Generation** | Google Gemini REST API | `gemini-3.1-flash-lite` | Server-side multilingual promotional copy generation |
| **Testing** | Vitest + React Testing Library | `^3.1.4` / `^16.3.0` | Unit, integration, security, and UI workflow tests (`jsdom`) |
| **Code Quality** | ESLint + TypeScript ESLint | `^9.27.0` / `^8.33.0` | Zero-warning lint enforcement |
| **Tooling** | Git, GitHub, Antigravity | — | Version control, CI/CD trigger, and development workflow |

---

## 8. AI Integration

VyapNexa AI strictly separates **deterministic retail calculations** from **generative marketing copy**:
- **Deterministic Business Logic:** Stock quantities, expiry days, FEFO batch selection, reorder points, discounted prices, gross profit, and recovery projections are computed purely in TypeScript (`src/domain/*`)—never delegated to an LLM.
- **Server-Side Gemini Integration (`api/generate-promo.ts`):** `GEMINI_API_KEY` is read only on the server (default model: `gemini-3.1-flash-lite`, configurable via `GEMINI_MODEL`).
- **Prompt Injection Safeguards:** Merchant/product fields are stripped of control characters and serialized as untrusted JSON data with explicit system instructions.
- **Structured Validation & Fact Verification:** Gemini responses are parsed with `generatedPromoContentSchema` (Zod) and checked by `verifyGeneratedFacts()` to reject invented discount percentages or unverified claims.
- **Medical & Pharmacy Restrictions:** Prescription medicines (`prescription` category/flag) are permanently blocked from promotion; Pharmacy & OTC promotions are disabled by default unless explicitly enabled by store settings.
- **Human-in-the-Loop Approval:** Generated copy is previewed for merchant review and editing before sharing via WhatsApp or downloading a poster.
- **Rate Limiting & Verified Template Fallback:** Protected by MongoDB-backed rate limiting (20 requests/min per IP). If `GEMINI_API_KEY` is absent, rate-limited, or Gemini fails fact verification, the endpoint returns a clearly labeled `template-fallback` across all **5 supported languages**: **English, Hindi, Hinglish, Marathi, and Gujarati**.

---

## 9. Inventory Intelligence Algorithms

All formulas below are verified directly in `src/domain/batchEngine.ts`, `src/domain/triageEngine.ts`, and `src/domain/discountEngine.ts`:

- **First Expiry, First Out (FEFO):** Active batches with `quantity > 0` and `expiryDate >= referenceDate` (or non-perishable `null`) are sorted ascending by `expiryDate`. Sales deduct sequentially from the earliest-expiring eligible batch. Expired batches (`expiryDate < referenceDate`) are excluded from sellable stock and never sold.
- **Sellable Stock Calculation:**
  - `sellableQuantity = sum(unexpired active batch quantities)`
  - `expiredQuantity = sum(expired batch quantities)`
- **Stock Risk Classification:** Evaluates products across `OUT_OF_STOCK` (`sellableQuantity <= 0`), `EXPIRED` (`expiredQuantity > 0`), `EXPIRING_SOON` (`daysToNearestExpiry <= nearExpiryDays`), `LOW_STOCK` (`sellableQuantity <= reorderPoint`), `DEAD_STOCK` / `SLOW_MOVING` (low velocity when sufficient sales history exists), `EXCESS_STOCK` (high stock-to-velocity ratio), and `HEALTHY`. Products with insufficient history are flagged `INSUFFICIENT_HISTORY` rather than dead stock.
- **Average Daily Sales & Stockout Estimation:**
  - `averageDailySales = totalUnitsSold / max(7, observationDays)` (when `daysTracked >= 14` or `>= 2` sales records)
  - `estimatedDaysUntilStockout = sellableQuantity / averageDailySales`
- **Reorder Point (ROP):**
  - `safetyStockUnits = ceil(averageDailySales * safetyStockDays)`
  - `reorderPoint = max(minStockThreshold, ceil(averageDailySales * supplierLeadTimeDays + safetyStockUnits))`
- **Clearance Pricing & Financial Projections** *(hypothetical estimates, distinct from realized POS sales)*:
  - `discountedPrice = round2(sellingPrice * (1 - appliedDiscountPct / 100))`
  - `estimatedRevenue = round2(discountedPrice * targetClearanceQty)`
  - `estimatedGrossMargin = round2(estimatedRevenue - costPrice * targetClearanceQty)`
  - `grossMarginPct = estimatedRevenue > 0 ? round1((estimatedGrossMargin / estimatedRevenue) * 100) : 0`
  - `estimatedRecoveryValue = estimatedRevenue`
  - `estimatedAvoidedWriteOff`: `round2(costPrice * targetClearanceQty)` for near-expiry or dead-stock items (projected loss avoided if cleared).

---

## 10. Database Architecture

MongoDB database (`vyapnexa` by default) stores multi-tenant merchant data across **12 collections** initialized with indexes in `server/db.ts`:

| Collection | Purpose | Key Isolation / Indexes |
|---|---|---|
| `users` | Merchant profile, `onboardingCompleted`, `activeStoreId` | `_id` = Firebase UID; unique sparse `email` |
| `stores` | Store profile, settings, thresholds, monotonic `rev` | `_id` = `storeId`; indexed on `ownerUid` |
| `products` | SKU catalog, batch arrays, sales history | Unique `(storeId, sku)`; indexed on `(storeId, ownerUid)` |
| `suppliers` | Vendor directory, lead times, payment terms | Indexed on `(storeId, ownerUid)` |
| `customers` | Store customer directory | Indexed on `(storeId, ownerUid)` |
| `purchaseOrders` | POs with `receiptKeys` for idempotent batch receiving | Indexed on `(storeId, createdAt)` |
| `salesOrders` | FEFO sales orders with `completionIdempotencyKey` | Indexed on `(storeId, createdAt)` |
| `expenses` | Store operating expense records | Indexed on `(storeId, date)` |
| `inventoryMovements` | Immutable stock movement ledger (`SALE`, `STOCK_RECEIVED`, write-offs) | Indexed on `(storeId, timestamp)` |
| `campaigns` | Saved promotional campaigns | Indexed on `(storeId, createdAt)` |
| `auditLogs` | Security & business configuration audit trail | Indexed on `(storeId, timestamp)` |
| `rate_limits` | Sliding-window API rate limit counters | TTL index on `expiresAt` (`expireAfterSeconds: 0`) |

```mermaid
erDiagram
    USERS ||--o{ STORES : "owns (ownerUid)"
    STORES ||--o{ PRODUCTS : "contains (storeId)"
    STORES ||--o{ SUPPLIERS : "has (storeId)"
    STORES ||--o{ CUSTOMERS : "has (storeId)"
    STORES ||--o{ PURCHASE_ORDERS : "places (storeId)"
    STORES ||--o{ SALES_ORDERS : "records (storeId)"
    STORES ||--o{ EXPENSES : "tracks (storeId)"
    STORES ||--o{ INVENTORY_MOVEMENTS : "logs (storeId)"
    STORES ||--o{ CAMPAIGNS : "saves (storeId)"
    STORES ||--o{ AUDIT_LOGS : "audits (storeId)"
```

- **Revision-Based Concurrency:** `stores.rev` increments atomically on every business profile update (`PUT /api/business`), rejecting stale writes with `409 Conflict`.
- **Merchant Data Isolation:** Every query and mutation filters by both `storeId` and authenticated `ownerUid`.

---

## 11. API Documentation

All endpoints are implemented as Vercel Serverless Functions in `api/*.ts` and mirrored in `vite.config.ts` for local development.

| Endpoint | Methods | Auth Required | Purpose & Validation |
|---|---|---|---|
| `/api/auth` | `GET`, `PUT`, `POST` | Firebase ID Token (`Bearer`) | Session hydration (`GET`), profile update (`PUT`), 4-step onboarding / data export / account deletion (`POST`). Zod-validated. |
| `/api/business` | `GET`, `PUT` | Firebase ID Token + Store Ownership | Fetch store & audit logs (`GET`); update store profile/settings/thresholds with `expectedRev` check (`PUT`). |
| `/api/inventory` | `GET`, `POST` | Firebase ID Token + Store Ownership | Fetch products, movements, campaigns (`GET`); create/update/delete product, FEFO stock action, CSV import, save campaign (`POST`). |
| `/api/commerce` | `GET`, `POST` | Firebase ID Token + Store Ownership | Fetch suppliers, customers, POs, SOs, expenses (`GET`); upsert/archive records, create/receive POs, create/refund SOs (`POST`). |
| `/api/generate-promo` | `POST` | Public (Rate-limited 20/min/IP) | Validates promo payload via `promoSchema`, strips injection chars, calls Gemini or returns verified template fallback. |
| `/api/store` | `GET`, `PUT`, `POST` | Store Bearer Token (`SHA-256` hashed) | Legacy token-authenticated store sync endpoint with `expectedRev` concurrency (`409` on conflict). |

### Standard HTTP Response Codes
- `200` / `201`: Request succeeded.
- `400 Bad Request`: Zod validation failure, invalid `storeId`, or malformed JSON.
- `401 Unauthorized`: Missing, expired, or invalid Firebase ID token (or store bearer token).
- `403 Forbidden`: Authenticated user does not own the requested `storeId` (`ownerUid !== user.uid`) or unverified email on protected action.
- `409 Conflict`: Optimistic concurrency `expectedRev` mismatch or duplicate SKU/key.
- `429 Too Many Requests`: MongoDB-backed rate limit exceeded (includes `Retry-After` header).
- `500 Internal Server Error`: Safe JSON error response without leaking stack traces or credentials.

**Safe Example Request (`POST /api/generate-promo`):**
```json
{
  "storeName": "Annapurna Kirana",
  "locality": "Indiranagar, Bengaluru",
  "language": "Hinglish",
  "tone": "Urgent",
  "offerValidUntil": "2026-12-01",
  "products": [
    {
      "name": "A2 Gir Cow Fresh Milk (500 ml)",
      "originalPrice": 45,
      "discountedPrice": 36,
      "discountPct": 20,
      "quantity": 6,
      "unit": "packs",
      "reason": "Near expiry"
    }
  ]
}
```

---

## 12. Security Architecture

- **Firebase ID Token Verification:** Verified server-side using `firebase-admin` (`server/firebaseAdmin.ts`, `server/authMiddleware.ts`).
- **Merchant Ownership & Cross-User Isolation:** `requireStoreOwnership()` verifies `store.ownerUid === user.uid` on every store, inventory, and commerce call; cross-user attempts return `403`.
- **Zod Input Validation:** All API inputs, forms, CSV rows, backup files, and Gemini outputs are validated with strict Zod schemas.
- **Server-Side Secret Management:** `MONGODB_URI`, `GEMINI_API_KEY`, and `FIREBASE_PRIVATE_KEY` are never prefixed with `VITE_` and never bundled into client assets.
- **MongoDB-Backed Rate Limiting:** Sliding-window counters in `rate_limits` protect `/api/auth` (60/min), `/api/business` (60/min), `/api/inventory` (120/min), `/api/commerce` (120/min), `/api/store` (5–60/window), and `/api/generate-promo` (20/min).
- **Request Size Limits:** Body parsing enforces a `24 KB` limit on `/api/generate-promo` and `2 MB` on store/API routes (`413 Payload Too Large`).
- **CSV Formula Injection Protection:** `sanitizeCsvCell()` prefixes leading `=`, `+`, `-`, `@`, `\t`, `\r` with `'`.
- **Optimistic Concurrency & Idempotency:** `expectedRev` prevents lost updates on store settings; `idempotencyKey` prevents duplicate PO receipts and SO deductions.
- **Secure HTTP Headers & CSP (`vercel.json`):** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Cache-Control: no-store` on `/api/*`, and strict `Content-Security-Policy` (no `unsafe-eval`).
- **Public Demo Isolation:** Demo mode uses browser `localStorage` only and never writes to MongoDB.

**Honest Security Trade-Offs:**
- **MongoDB Atlas Network Access:** Because Vercel serverless functions use dynamic outbound IPs on standard plans, Atlas network access must allow Vercel's IP range or `0.0.0.0/0` paired with strong, least-privilege `readWrite` database credentials on the `vyapnexa` database only.
- **Client-Supplied Inventory Facts:** Without hardware POS integration, stock quantities and cost/selling prices rely on merchant input.

---

## 13. Responsive Design and Accessibility

- **Semantic HTML & Landmarks:** Proper `<header>`, `<nav>`, `<main>`, and heading hierarchy across landing and dashboard views.
- **Skip-to-Content Link:** Keyboard-accessible skip link in `AppShell.tsx` (`Skip to main content`).
- **Native `<dialog>` Focus Management:** `Modal.tsx` uses HTML `<dialog>` (`showModal()`) for top-layer focus containment, `Esc` dismissal, and `overscroll-behavior: contain`.
- **ARIA Live Announcements:** `App.tsx` maintains an `aria-live` announcement region (`announce()`) for inventory, commerce, and sync feedback.
- **Keyboard Navigation & Reduced Motion:** Full keyboard tabbing support, visible focus styles, non-color-only status badges (`StatusBadge.tsx`), and `@media (prefers-reduced-motion: reduce)` support.
- **Responsive Layout & Multilingual Rendering:** Adaptive dashboard grids, responsive tables/cards, mobile slide-over navigation drawer, and UTF-8 rendering for English, Hindi, Hinglish, Marathi, and Gujarati.

*Note on verification:* Accessibility behaviors (keyboard navigation, `aria-live` updates, `<dialog>` handling) are covered by automated React Testing Library tests (`tests/app.test.tsx`, `tests/onboardingPersistence.test.tsx`) and code inspection; no formal third-party WCAG certification is claimed.

---

## 14. Quick Start Guide

### Prerequisites
- Node.js 20+ and npm
- Optional for cloud features: MongoDB (local or Atlas), Firebase project, and Google Gemini API key (Demo Mode and template promo fallback work out of the box without any keys).

### Installation & Local Development
```bash
git clone https://github.com/lokeshjain15/vyapnexa-ai.git
cd vyapnexa-ai
npm ci
cp .env.example .env.local
npm run dev
```

Open the local URL printed by Vite (typically `http://localhost:5173`).

### Available Scripts (`package.json`)
```bash
npm run dev            # Start Vite dev server + local /api/* middleware
npm run typecheck      # Run TypeScript compiler check (tsc --noEmit)
npm run lint           # Run ESLint across the repository
npm run test           # Run Vitest suite
npm run test:coverage  # Run Vitest with V8 coverage report
npm run build          # Typecheck + production Vite bundle
npm run preview        # Preview production build locally
```

---

## 15. Environment Variables

Copy `.env.example` to `.env.local` (never commit `.env.local`).

| Variable | Scope | Required | Description |
|---|---|---|---|
| `MONGODB_URI` | Server-only | Cloud mode | MongoDB connection string (`mongodb+srv://...` for Atlas) |
| `MONGODB_DB` | Server-only | No | Database name (defaults to `vyapnexa`) |
| `MONGODB_DNS_SERVERS` | Server-only | Optional | Local dev troubleshooting DNS override (e.g. `8.8.8.8,1.1.1.1`) if local Node SRV lookup fails |
| `GEMINI_API_KEY` | Server-only | Optional | Google Gemini API key; if omitted, verified template fallback is used |
| `GEMINI_MODEL` | Server-only | No | Defaults to `gemini-3.1-flash-lite` |
| `FIREBASE_PROJECT_ID` | Server-only | Cloud mode | Firebase Admin project ID |
| `FIREBASE_CLIENT_EMAIL` | Server-only | Cloud mode | Firebase Admin service account email |
| `FIREBASE_PRIVATE_KEY` | Server-only | Cloud mode | Firebase Admin private key (escaped `\n` supported) |
| `VITE_FIREBASE_API_KEY` | Client (Public) | Cloud auth | Firebase Web SDK API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | Client (Public) | Cloud auth | Firebase Auth domain |
| `VITE_FIREBASE_PROJECT_ID` | Client (Public) | Cloud auth | Firebase Web project ID |
| `VITE_FIREBASE_STORAGE_BUCKET` | Client (Public) | Cloud auth | Firebase storage bucket |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Client (Public) | Cloud auth | Firebase messaging sender ID |
| `VITE_FIREBASE_APP_ID` | Client (Public) | Cloud auth | Firebase Web app ID |

---

## 16. Testing and Quality Assurance

Measured verification results on commit `96fe1fa`:

| Check | Command | Result |
|---|---|---|
| **TypeScript** | `npx tsc --noEmit` | **0 errors** |
| **ESLint** | `npx eslint . --max-warnings 0` | **0 errors, 0 warnings** |
| **Automated Tests** | `npx vitest run --coverage` | **11/11 test files, 47/47 tests passing** |
| **Statement Coverage (Overall)** | `vitest --coverage` | **74.56%** (`68.85%` branches, `70.79%` functions) |
| **Statement Coverage (`src/domain`)** | `vitest --coverage` | **93.63%** (`82.47%` branches, `100%` functions) |
| **Statement Coverage (`src/data`)** | `vitest --coverage` | **96.80%** (`100%` functions) |
| **Production Build** | `npm run build` | **PASS** (`7.45s`) — Main JS chunk: `493.12 kB` (`129.90 kB` gzipped); `firebase-auth`: `176.10 kB` (`35.63 kB` gzipped); `vendor`: `93.56 kB` (`22.18 kB` gzipped); CSS: `47.93 kB` (`8.96 kB` gzipped) |

### Test Scope Breakdown
- **Unit & Domain Tests:** `batchEngine.test.ts`, `triageEngine.test.ts`, `discountEngine.test.ts`, `validation.test.ts`, `csvUtils.test.ts`, `storage.test.ts`.
- **API & Security Integration Tests:** `saasSecurity.test.ts` (mocked Firebase token verifier + live MongoDB test flow for onboarding, cross-user `403` isolation, PO partial receipt idempotency, FEFO sales, refunds, expenses), `storeApi.test.ts`, `promoApi.test.ts`.
- **UI & Persistence Tests:** `app.test.tsx`, `onboardingPersistence.test.tsx` (React Testing Library + `jsdom`).
- **Live Production Probes (`https://vyapnexa-ai.vercel.app`):** Verified `GET /` (`200`) and unauthenticated `GET /api/auth`, `/api/business`, `/api/inventory`, `/api/commerce` (`401`). Interactive Google OAuth popup sign-in requires manual browser interaction.

---

## 17. Deployment

VyapNexa AI is deployed on **Vercel** from the public GitHub repository (`main` branch) connected to **MongoDB Atlas**, **Firebase Authentication**, and the **Google Gemini API**:
1. **GitHub:** Push verified code to `main` (`https://github.com/lokeshjain15/vyapnexa-ai`).
2. **Vercel Environment Variables:** Configure `MONGODB_URI`, `MONGODB_DB`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, and all `VITE_FIREBASE_*` keys in Vercel Project Settings.
3. **Firebase Authorized Domains:** Add `vyapnexa-ai.vercel.app` (and `localhost` for dev) under **Firebase Console → Authentication → Settings → Authorized domains**.
4. **MongoDB Atlas:** Configure a restricted `readWrite` database user on `vyapnexa` and allow Vercel serverless network access.

Live Production URL: **https://vyapnexa-ai.vercel.app**

---

## 18. Official Hackathon Evaluation Mapping

| Criterion | Concrete Implementation Evidence |
|---|---|
| **Code Quality** | Clean separation across `src/domain/`, `src/data/`, `src/services/`, `src/components/`, `server/`, and `api/`; strict TypeScript (`0` errors) and ESLint (`0` warnings). |
| **Security** | Server-side Firebase ID token verification, `ownerUid` store isolation (`403`), Zod validation, server-only secrets, MongoDB rate limiting (`429`), CSV formula sanitization, CSP & security headers. |
| **Efficiency** | Zero wasted AI calls for deterministic triage/math; code-split production build (`129.90 kB` gzipped main chunk); MongoDB indexes across all 12 collections. |
| **Testing** | 47/47 automated Vitest + RTL tests passing across 11 suites; 93.63% domain coverage and multi-tenant SaaS security integration coverage. |
| **Accessibility** | Native `<dialog>` modals, skip-to-content link, `aria-live` feedback, keyboard navigation, non-color-only badges, and reduced-motion CSS support. |
| **Problem Statement Alignment** | Complete *ShopSense* workflow for local stores: Batch/FEFO stock → Triage → Clearance Profit Simulator → Multilingual WhatsApp & Printable Poster + Full Commerce Ledger. |

---

## 19. Repository Structure

```text
vyapnexa-ai/
├── api/                         # Vercel Serverless Functions (auth, business, inventory, commerce, store, generate-promo)
├── public/                      # Static SVG brand assets (logo.svg, favicon.svg)
├── server/                      # Server-side authMiddleware, MongoDB pool & indexes (db.ts), Firebase Admin
├── src/
│   ├── components/
│   │   ├── account/             # ProfileView, BusinessView
│   │   ├── analytics/           # AnalyticsView
│   │   ├── auth/                # AuthView, OnboardingWizard
│   │   ├── clearance/           # ClearanceView
│   │   ├── commerce/            # Customers, Expenses, PurchaseOrders, SalesOrders, Suppliers
│   │   ├── dashboard/           # DashboardView
│   │   ├── inventory/           # InventoryView, ProductFormModal, StockActionModal, CsvImportModal
│   │   ├── layout/              # AppShell, OnboardingTour, SettingsModal
│   │   ├── promo/               # PromoAssistantView, PosterPreview
│   │   ├── public/              # LandingPage
│   │   └── ui/                  # Modal, ConfirmDialog, StatusBadge
│   ├── data/                    # Demo datasets (demoData.ts, demoCommerceData.ts) & LocalStorage v2
│   ├── domain/                  # Deterministic engines (batch, triage, discount, analytics, csv, validation)
│   ├── services/                # API clients, Firebase client SDK, Canvas posterGenerator
│   ├── shared/                  # Shared Zod schemas (promoSchema.ts)
│   ├── App.tsx                  # Application shell & state orchestration
│   └── main.tsx                 # React entrypoint
├── tests/                       # 11 Vitest + React Testing Library test suites
├── .env.example                 # Safe environment variable template
├── .gitignore                   # Excludes secrets, node_modules, dist, coverage
├── package.json                 # Dependencies & scripts
├── tsconfig.json                # Strict TypeScript configuration
├── vercel.json                  # Security headers & CSP configuration
└── vite.config.ts               # Vite build, manualChunks & local API middleware
```

---

## 20. Known Limitations and Future Scope

- **Hardware / POS Integration:** Stock counts and prices currently rely on merchant entry or CSV import rather than live barcode scanners or POS webhooks.
- **Future Enhancements:**
  - Mobile camera / USB barcode scanning for rapid batch intake.
  - Automated demand forecasting across seasonal retail cycles.
  - Direct POS receipt OCR and billing terminal integration.
  - Multi-store switching and granular staff role-based access control (RBAC).
  - Official WhatsApp Business API integration for automated broadcast scheduling.

---

## 21. Demo Instructions for Judges

Evaluators can test the complete workflow immediately **without signing up or logging in** (sample demo data runs in isolated browser `localStorage` and never touches live merchant records):

1. Open **https://vyapnexa-ai.vercel.app**.
2. Click **Explore Live Demo**.
3. Inspect the **Dashboard** KPIs, urgent expiry alerts, and inventory health classifications.
4. Open **Smart Clearance** from the navigation menu.
5. Select an eligible near-expiry or overstocked product (e.g., *A2 Gir Cow Fresh Milk*).
6. Adjust the discount percentage in the Profit Simulator to verify margin-safe recovery metrics.
7. Click to generate a promotional campaign in **AI Promo Assistant** (try switching between English, Hindi, Hinglish, Marathi, or Gujarati).
8. Review and approve the generated WhatsApp copy and campaign.
9. Preview or download the printable **Promotional Poster** PNG.
10. Open **Sales Orders** and **Analytics** to inspect FEFO invoicing, printable receipts, and store performance trends.

---

## 22. Developer and Acknowledgements

- **Developer:** **Lokesh Ashok Dugar** — Solo Participant, **QUASTECH PromptWars × TECHVANZA 2026**
- **Built With:** React, TypeScript, Vite, Tailwind CSS, Firebase Authentication & Admin SDK, MongoDB Atlas, Google Gemini API, Vercel, Vitest, and Antigravity.
