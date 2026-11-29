import { z } from 'zod';
import { isValidISODate } from './dateUtils.js';
import {
  PRODUCT_CATEGORIES,
  PRODUCT_UNITS,
  type InventoryMovement,
  type Product,
  type ProductBatch,
  type StoreSettings,
  type TriageThresholds,
} from './types.js';

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format')
  .refine(isValidISODate, 'Must be a valid calendar date');

export const saleRecordSchema = z.object({
  id: z.string().min(1),
  date: isoDateSchema,
  quantity: z.number().finite().positive(),
  revenue: z.number().finite().nonnegative(),
  costOfGoods: z.number().finite().nonnegative().optional(),
  isClearance: z.boolean().optional(),
});

export const productBatchSchema: z.ZodType<ProductBatch> = z.object({
  id: z.string().min(1),
  productId: z.string().min(1),
  quantity: z.number().finite().min(0),
  purchaseDate: isoDateSchema,
  expiryDate: isoDateSchema.nullable(),
  costPrice: z.number().finite().positive(),
  sellingPrice: z.number().finite().positive(),
  supplier: z.string().trim().max(80).optional(),
  quarantined: z.boolean().optional(),
});

export const inventoryMovementSchema: z.ZodType<InventoryMovement> = z.object({
  id: z.string().min(1),
  timestamp: z.string().min(1),
  date: isoDateSchema,
  productId: z.string().min(1),
  productName: z.string().min(1).max(120),
  batchId: z.string().optional(),
  movementType: z.enum([
    'STOCK_RECEIVED',
    'SALE',
    'CLEARANCE_SALE',
    'ADJUSTMENT',
    'DAMAGED',
    'EXPIRED_WRITEOFF',
  ]),
  quantityDelta: z.number().finite(),
  unit: z.enum(PRODUCT_UNITS),
  reason: z.string().max(160).optional(),
  revenue: z.number().finite().nonnegative().optional(),
  costImpact: z.number().finite().optional(),
});

export const productFormSchema = z
  .object({
    name: z.string().trim().min(2, 'Product name must be at least 2 characters').max(120),
    sku: z
      .string()
      .trim()
      .min(2, 'SKU must be at least 2 characters')
      .max(40)
      .regex(/^[A-Za-z0-9_-]+$/, 'SKU may only contain letters, numbers, hyphens, and underscores'),
    category: z.enum(PRODUCT_CATEGORIES),
    quantity: z.number().finite().min(0, 'Quantity cannot be negative').max(1_000_000),
    unit: z.enum(PRODUCT_UNITS),
    costPrice: z.number().finite().positive('Cost price must be greater than 0').max(1_000_000),
    sellingPrice: z.number().finite().positive('Selling price must be greater than 0').max(1_000_000),
    minStockThreshold: z.number().finite().min(0, 'Threshold cannot be negative').max(100_000),
    isPerishable: z.boolean(),
    isPrescription: z.boolean().optional().default(false),
    expiryDate: z.string().nullable(),
    supplier: z.string().trim().max(80).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.isPerishable) {
      if (!data.expiryDate || data.expiryDate.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['expiryDate'],
          message: 'Expiry date is required for perishable items',
        });
      } else if (!isValidISODate(data.expiryDate)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['expiryDate'],
          message: 'Expiry date must be a valid YYYY-MM-DD date',
        });
      }
    }
    if (data.sellingPrice < data.costPrice) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['sellingPrice'],
        message: 'Selling price should not be lower than cost price',
      });
    }
  });

export const productSchema: z.ZodType<Product> = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(120),
  sku: z.string().trim().min(1).max(40),
  category: z.enum(PRODUCT_CATEGORIES),
  quantity: z.number().finite().min(0),
  unit: z.enum(PRODUCT_UNITS),
  costPrice: z.number().finite().positive(),
  sellingPrice: z.number().finite().positive(),
  minStockThreshold: z.number().finite().min(0),
  isPerishable: z.boolean(),
  isPrescription: z.boolean().optional(),
  expiryDate: isoDateSchema.nullable(),
  lastSaleDate: isoDateSchema.nullable(),
  salesHistory: z.array(saleRecordSchema),
  batches: z.array(productBatchSchema),
  createdAt: isoDateSchema,
  isDemo: z.boolean().optional(),
});

export const storeSettingsSchema: z.ZodType<StoreSettings> = z.object({
  storeName: z.string().trim().min(2).max(80),
  locality: z.string().trim().min(2).max(80),
  contactInfo: z.string().trim().max(80),
  currencySymbol: z.string().trim().min(1).max(4),
  supplierLeadTimeDays: z.number().int().min(1).max(60),
  safetyStockDays: z.number().int().min(0).max(30),
  minProfitMarginPct: z.number().finite().min(0).max(60),
  allowBelowCostOverride: z.boolean(),
  enablePharmacyPromos: z.boolean(),
});

export const triageThresholdsSchema: z.ZodType<TriageThresholds> = z.object({
  nearExpiryDays: z.number().int().min(1).max(60),
  deadStockDays: z.number().int().min(7).max(180),
  minHistoryDaysForDeadStock: z.number().int().min(3).max(90),
  excessStockDaysCover: z.number().int().min(14).max(180),
});

export const DEFAULT_THRESHOLDS: TriageThresholds = {
  nearExpiryDays: 7,
  deadStockDays: 30,
  minHistoryDaysForDeadStock: 14,
  excessStockDaysCover: 45,
};

export const DEFAULT_SETTINGS: StoreSettings = {
  storeName: 'GreenBasket Neighborhood Mart',
  locality: 'Indiranagar 12th Main',
  contactInfo: 'Order on WhatsApp or visit 7 AM - 10 PM',
  currencySymbol: '₹',
  supplierLeadTimeDays: 3,
  safetyStockDays: 2,
  minProfitMarginPct: 5,
  allowBelowCostOverride: false,
  enablePharmacyPromos: false,
};

export function hasDuplicateSku(
  products: Product[],
  candidateSku: string,
  excludeProductId?: string,
): boolean {
  const normalized = candidateSku.trim().toLowerCase();
  return products.some(
    (p) => p.id !== excludeProductId && p.sku.trim().toLowerCase() === normalized,
  );
}
