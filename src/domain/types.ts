export const PRODUCT_CATEGORIES = [
  'Groceries',
  'Dairy & Bakery',
  'Produce',
  'Beverages',
  'Snacks & Packaged',
  'Personal Care',
  'Pharmacy & OTC',
  'Household',
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export const PRODUCT_UNITS = [
  'pcs',
  'kg',
  'g',
  'L',
  'ml',
  'packs',
  'boxes',
  'bottles',
] as const;

export type ProductUnit = (typeof PRODUCT_UNITS)[number];

export interface SaleRecord {
  id: string;
  date: string; // YYYY-MM-DD
  quantity: number;
  revenue: number;
  costOfGoods?: number;
  isClearance?: boolean;
}

export interface ProductBatch {
  id: string;
  productId: string;
  quantity: number;
  purchaseDate: string; // YYYY-MM-DD
  expiryDate: string | null;
  costPrice: number;
  sellingPrice: number;
  supplier?: string;
  quarantined?: boolean;
}

export type MovementType =
  | 'STOCK_RECEIVED'
  | 'SALE'
  | 'CLEARANCE_SALE'
  | 'ADJUSTMENT'
  | 'DAMAGED'
  | 'EXPIRED_WRITEOFF';

export interface InventoryMovement {
  id: string;
  timestamp: string; // ISO timestamp
  date: string; // YYYY-MM-DD
  productId: string;
  productName: string;
  batchId?: string;
  movementType: MovementType;
  quantityDelta: number;
  unit: ProductUnit;
  reason?: string;
  revenue?: number;
  costImpact?: number;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  category: ProductCategory;
  quantity: number;
  unit: ProductUnit;
  costPrice: number;
  sellingPrice: number;
  minStockThreshold: number;
  isPerishable: boolean;
  isPrescription?: boolean;
  expiryDate: string | null;
  lastSaleDate: string | null;
  salesHistory: SaleRecord[];
  batches: ProductBatch[];
  createdAt: string; // YYYY-MM-DD
  isDemo?: boolean;
}

export type RiskFlag =
  | 'EXPIRED'
  | 'NEAR_EXPIRY'
  | 'OUT_OF_STOCK'
  | 'LOW_STOCK'
  | 'DEAD_STOCK'
  | 'EXCESS_STOCK'
  | 'HEALTHY';

export type PriorityLevel = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export type HistoryStatus = 'SUFFICIENT' | 'INSUFFICIENT_HISTORY';

export interface TriageThresholds {
  nearExpiryDays: number;
  deadStockDays: number;
  minHistoryDaysForDeadStock: number;
  excessStockDaysCover: number;
}

export interface StoreSettings {
  storeName: string;
  locality: string;
  contactInfo: string;
  currencySymbol: string;
  supplierLeadTimeDays: number;
  safetyStockDays: number;
  minProfitMarginPct: number;
  allowBelowCostOverride: boolean;
  enablePharmacyPromos: boolean;
}

export interface ReorderRecommendation {
  shouldReorder: boolean;
  recommendedQty: number;
  reorderPoint: number;
  estimatedDaysUntilStockout: number | null;
  basis: 'SALES_VELOCITY' | 'THRESHOLD_ESTIMATE' | 'NONE';
  explanation: string;
}

export interface TriageResult {
  productId: string;
  flags: RiskFlag[];
  primaryFlag: RiskFlag;
  priorityLevel: PriorityLevel;
  priorityScore: number;
  daysUntilExpiry: number | null;
  daysSinceLastSale: number | null;
  historyStatus: HistoryStatus;
  averageDailySales: number | null;
  daysOfStockCover: number | null;
  sellableQuantity: number;
  expiredQuantity: number;
  nearExpiryQuantity: number;
  stockCostValue: number;
  expiredStockValue: number;
  nearExpiryStockValue: number;
  deadStockValue: number;
  valueAtRisk: number;
  reasons: string[];
  recommendedAction: string;
  reorder: ReorderRecommendation;
  canPromote: boolean;
}

export interface ClearanceRecommendation {
  product: Product;
  triage: TriageResult;
  promoEligible: boolean;
  blockedReason: string | null;
  suggestedDiscountPct: number;
  appliedDiscountPct: number;
  maxSafeDiscountPct: number;
  maxMarginSafeDiscountPct: number;
  discountedPrice: number;
  targetClearanceQty: number;
  estimatedRevenue: number;
  estimatedCost: number;
  estimatedGrossMargin: number;
  estimatedMarginPct: number;
  estimatedRecoveryValue: number;
  estimatedAvoidedWriteOff: number;
  belowCostWarning: boolean;
  belowMinMarginWarning: boolean;
  isBelowCost: boolean;
  maxValidUntil: string;
}

export interface CampaignRecord {
  id: string;
  createdAt: string;
  storeName: string;
  locality: string;
  language: 'English' | 'Hindi' | 'Hinglish' | 'Marathi' | 'Gujarati';
  tone: string;
  offerValidUntil: string;
  source: 'gemini' | 'template-fallback';
  productNames: string[];
  headline: string;
  whatsappMessage: string;
  whatsappStatus: string;
  posterTitle: string;
  posterBody: string;
  callToAction: string;
}

export interface AppStateV2 {
  schemaVersion: 2;
  products: Product[];
  movements: InventoryMovement[];
  settings: StoreSettings;
  thresholds: TriageThresholds;
  campaigns: CampaignRecord[];
  onboardingDismissed: boolean;
}
