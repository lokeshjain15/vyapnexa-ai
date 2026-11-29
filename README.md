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
- **Batch-Aware Stock Triage & FEFO Engine** (`src/domain/batchEngine.ts`, `src/domain/triageEngine.ts`) tracks batches, enforces First-Expired-First-Out (FEFO) sales, separates expired from near-expiry units, blocks zero-stock/expired/pharmacy promotions, and computes velocity-based reorder points.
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

- **Frontend**: React 19, Vite, TypeScript (strict), Tailwind CSS v4, Lucide React, Zod
- **Backend / Serverless**: Vercel Serverless Function (`api/generate-promo.ts`) calling Google Gemini REST API (`gemini-3.1-flash-lite`)
- **Persistence**: Versioned browser LocalStorage (`shopsense_ai_state_v2`, with automatic `v1 -> v2` migration) + JSON backup/restore + CSV import/export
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
- `GEMINI_API_KEY`: Server-side Google Gemini API key (never prefixed with `VITE_`). If omitted, the app seamlessly uses the verified template fallback.
- `GEMINI_MODEL`: Optional model name (defaults to `gemini-3.1-flash-lite`).

### Run Locally
```bash
npm run dev
```

## 7. Inventory Intelligence & Clearance Formulas

- **FEFO (First Expired, First Out)**: Active unexpired batches are sorted by `expiryDate` ascending; sales deduct from the earliest-expiring eligible batch first and never touch expired or quarantined batches.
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

## 8. Security Safeguards

- **Server-Side Credentials**: `GEMINI_API_KEY` is read only inside `api/generate-promo.ts` (and dev middleware), never bundled into client JS.
- **Zero-Stock, Expired & Pharmacy Protection**: Enforced across domain logic, UI eligibility, and server-side Zod validation (`promoSchema.ts`). Prescription medicines are permanently blocked; Pharmacy & OTC is disabled by default.
- **Prompt-Injection & Fact Verification**: Inventory text is stripped of control characters and isolated as untrusted JSON data; AI outputs are validated against `generatedPromoContentSchema` and checked by `verifyGeneratedFacts()` to reject medical claims or invented discounts.
- **CSV Formula Injection Prevention**: Exported cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` are prefixed with `'` (`sanitizeCsvCell`).
- **HTTP Security Headers**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, strict `Content-Security-Policy`, `Referrer-Policy`, and `Permissions-Policy` in `vercel.json`.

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

## 11. Known Limitations & Future Improvements

- **LocalStorage Persistence**: Data is stored locally in the user's browser and is not a multi-device cloud database. Merchants can use JSON Backup/Restore or CSV Export/Import to transfer data.
- **Client-Supplied Facts**: Without a central POS backend, inventory quantities and prices originate from merchant input.
- **Future Improvements**: Optional cloud sync (PostgreSQL/Supabase), barcode/camera scanning for fast batch intake, and automated POS receipt parsing.

## 12. Competition Evaluation Criteria Mapping

| Criterion | Implementation Highlights |
|---|---|
| **Code Quality** | Modular domain/data/service/UI architecture, strict TypeScript, zero dead code |
| **Security** | Server-only `GEMINI_API_KEY`, Zod API & backup validation, CSV formula sanitization, CSP headers, prompt-injection isolation |
| **Efficiency** | Deterministic local triage (zero wasted AI calls), compact prompts, lightweight SVG/Canvas visuals, ~120 KB gzipped bundle |
| **Testing** | Automated Vitest + RTL suite covering FEFO batches, triage boundaries, clearance/pharmacy safety, API fallback, and storage migration |
| **Accessibility** | Native `<dialog>`, keyboard navigation, `aria-live` announcements, reduced-motion & contrast compliance |
| **Problem Alignment** | End-to-end kirana/bakery/pharmacy workflow: Batch/FEFO stock → Triage → Clearance Simulator → Multilingual WhatsApp & Printable Poster |
