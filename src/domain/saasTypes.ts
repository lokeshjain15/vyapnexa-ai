import { z } from 'zod';
import { isoDateSchema, productSchema, storeSettingsSchema, triageThresholdsSchema } from './validation.js';
import type { Product, StoreSettings, TriageThresholds } from './types.js';

export const BUSINESS_CATEGORIES = [
  'Kirana & Grocery',
  'Bakery & Dairy',
  'Pharmacy & Wellness',
  'Boutique & Apparel',
  'General Store',
  'Electronics & Hardware',
  'Other',
] as const;

export type BusinessCategory = (typeof BUSINESS_CATEGORIES)[number];

export const LANGUAGES = ['English', 'Hindi', 'Hinglish', 'Marathi', 'Gujarati'] as const;
export type AppLanguage = (typeof LANGUAGES)[number];

export const PAYMENT_METHODS = ['Cash', 'UPI', 'Card', 'Credit', 'Other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PO_STATUSES = ['Draft', 'Ordered', 'Partially Received', 'Received', 'Cancelled'] as const;
export type PurchaseOrderStatus = (typeof PO_STATUSES)[number];

export const SO_STATUSES = ['Draft', 'Confirmed', 'Completed', 'Cancelled', 'Refunded'] as const;
export type SalesOrderStatus = (typeof SO_STATUSES)[number];

export const EXPENSE_CATEGORIES = [
  'Rent',
  'Electricity',
  'Transport',
  'Packaging',
  'Salaries',
  'Maintenance',
  'Marketing',
  'Other',
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export interface UserProfile {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  phoneNumber: string;
  photoURL: string;
  preferredLanguage: AppLanguage;
  authProvider: 'google' | 'password' | 'unknown';
  onboardingCompleted: boolean;
  activeStoreId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessStore {
  storeId: string;
  ownerUid: string;
  shopName: string;
  businessCategory: BusinessCategory;
  address: string;
  neighborhood: string;
  city: string;
  state: string;
  pinCode: string;
  contactNumber: string;
  gstin: string;
  description: string;
  currency: string;
  timeZone: string;
  preferredPromoLanguage: AppLanguage;
  invoicePrefix: string;
  taxEnabled: boolean;
  taxRatePct: number;
  settings: StoreSettings;
  thresholds: TriageThresholds;
  rev: number;
  createdAt: string;
  updatedAt: string;
}

export interface Supplier {
  id: string;
  storeId: string;
  ownerUid: string;
  name: string;
  businessName: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  gstin: string;
  leadTimeDays: number;
  paymentTerms: string;
  notes: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Customer {
  id: string;
  storeId: string;
  ownerUid: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseOrderItem {
  productId: string;
  productName: string;
  sku: string;
  orderedQty: number;
  receivedQty: number;
  unitCost: number;
  expiryDate: string | null;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  storeId: string;
  ownerUid: string;
  supplierId: string;
  supplierName: string;
  status: PurchaseOrderStatus;
  items: PurchaseOrderItem[];
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  expectedDeliveryDate: string;
  notes: string;
  receiptKeys: string[];
  createdAt: string;
  updatedAt: string;
}

export interface SalesOrderItem {
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  discountPct: number;
  costPrice: number;
  lineTotal: number;
}

export interface SalesOrder {
  id: string;
  invoiceNumber: string;
  storeId: string;
  ownerUid: string;
  customerId: string | null;
  customerName: string;
  status: SalesOrderStatus;
  paymentMethod: PaymentMethod;
  items: SalesOrderItem[];
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  totalCost: number;
  grossProfit: number;
  paidAmount: number;
  outstandingAmount: number;
  notes: string;
  completionIdempotencyKey: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseRecord {
  id: string;
  storeId: string;
  ownerUid: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  description: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogRecord {
  id: string;
  storeId: string;
  ownerUid: string;
  action: string;
  resourceType: string;
  resourceId: string;
  details: string;
  timestamp: string;
}

export interface AppNotification {
  id: string;
  type: 'warning' | 'critical' | 'info';
  title: string;
  message: string;
  category: 'stock' | 'expiry' | 'orders' | 'payments' | 'sync';
  createdAt: string;
  read: boolean;
}

// ── Zod Schemas ────────────────────────────────────────────────────

export const onboardingSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  phoneNumber: z.string().trim().max(20).optional().default(''),
  preferredLanguage: z.enum(LANGUAGES).default('English'),
  shopName: z.string().trim().min(2).max(100),
  businessCategory: z.enum(BUSINESS_CATEGORIES),
  address: z.string().trim().max(200).optional().default(''),
  neighborhood: z.string().trim().min(2).max(100),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().max(80).optional().default(''),
  pinCode: z.string().trim().max(12).optional().default(''),
  contactNumber: z.string().trim().max(20).optional().default(''),
  gstin: z.string().trim().max(20).optional().default(''),
  description: z.string().trim().max(400).optional().default(''),
  currency: z.string().trim().min(1).max(6).default('₹'),
  timeZone: z.string().trim().min(2).max(60).default('Asia/Kolkata'),
  nearExpiryDays: z.number().int().min(1).max(60).default(7),
  supplierLeadTimeDays: z.number().int().min(1).max(60).default(3),
  minStockThreshold: z.number().int().min(0).max(10000).default(5),
  preferredPromoLanguage: z.enum(LANGUAGES).default('Hinglish'),
});

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(100),
  phoneNumber: z.string().trim().max(20).optional().default(''),
  preferredLanguage: z.enum(LANGUAGES),
});

export const updateBusinessSchema = z.object({
  shopName: z.string().trim().min(2).max(100),
  businessCategory: z.enum(BUSINESS_CATEGORIES),
  address: z.string().trim().max(200).default(''),
  neighborhood: z.string().trim().min(2).max(100),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().max(80).default(''),
  pinCode: z.string().trim().max(12).default(''),
  contactNumber: z.string().trim().max(20).default(''),
  gstin: z.string().trim().max(20).default(''),
  description: z.string().trim().max(400).default(''),
  currency: z.string().trim().min(1).max(6).default('₹'),
  timeZone: z.string().trim().min(2).max(60).default('Asia/Kolkata'),
  preferredPromoLanguage: z.enum(LANGUAGES).default('Hinglish'),
  invoicePrefix: z.string().trim().min(1).max(12).default('INV'),
  taxEnabled: z.boolean().default(false),
  taxRatePct: z.number().finite().min(0).max(50).default(0),
  settings: storeSettingsSchema,
  thresholds: triageThresholdsSchema,
});

export const supplierInputSchema = z.object({
  name: z.string().trim().min(2).max(100),
  businessName: z.string().trim().max(120).default(''),
  contactPerson: z.string().trim().max(100).default(''),
  phone: z.string().trim().min(5).max(20),
  email: z.string().trim().max(120).default(''),
  address: z.string().trim().max(200).default(''),
  gstin: z.string().trim().max(20).default(''),
  leadTimeDays: z.number().int().min(1).max(60).default(3),
  paymentTerms: z.string().trim().max(80).default('Net 15'),
  notes: z.string().trim().max(300).default(''),
});

export const customerInputSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().max(20).default(''),
  email: z.string().trim().max(120).default(''),
  address: z.string().trim().max(200).default(''),
  notes: z.string().trim().max(300).default(''),
});

export const purchaseOrderInputSchema = z.object({
  supplierId: z.string().min(1),
  expectedDeliveryDate: isoDateSchema,
  discountAmount: z.number().finite().min(0).default(0),
  taxAmount: z.number().finite().min(0).default(0),
  paidAmount: z.number().finite().min(0).default(0),
  notes: z.string().trim().max(300).default(''),
  status: z.enum(['Draft', 'Ordered']).default('Ordered'),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        orderedQty: z.number().finite().positive().max(100000),
        unitCost: z.number().finite().positive().max(1000000),
        expiryDate: isoDateSchema.nullable().optional().default(null),
      }),
    )
    .min(1),
});

export const receivePoSchema = z.object({
  poId: z.string().min(1),
  idempotencyKey: z.string().min(8).max(80),
  receipts: z
    .array(
      z.object({
        productId: z.string().min(1),
        receivedQty: z.number().finite().positive().max(100000),
        expiryDate: isoDateSchema.nullable().optional().default(null),
      }),
    )
    .min(1),
});

export const salesOrderInputSchema = z.object({
  customerId: z.string().nullable().default(null),
  customerName: z.string().trim().min(1).max(100).default('Walk-in Customer'),
  paymentMethod: z.enum(PAYMENT_METHODS).default('Cash'),
  discountAmount: z.number().finite().min(0).default(0),
  taxAmount: z.number().finite().min(0).default(0),
  paidAmount: z.number().finite().min(0).default(0),
  notes: z.string().trim().max(300).default(''),
  completeImmediately: z.boolean().default(true),
  idempotencyKey: z.string().min(8).max(80).optional(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().finite().positive().max(100000),
        discountPct: z.number().finite().min(0).max(90).default(0),
      }),
    )
    .min(1),
});

export const expenseInputSchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES),
  amount: z.number().finite().positive().max(10000000),
  date: isoDateSchema,
  description: z.string().trim().min(2).max(200),
});

export type TenantProduct = Product & {
  storeId: string;
  ownerUid: string;
  archived?: boolean;
  updatedAt?: string;
};

export const tenantProductSchema = productSchema;
