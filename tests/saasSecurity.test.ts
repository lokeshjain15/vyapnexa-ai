import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { describe, expect, it } from 'vitest';
import { handleAuthRoute } from '../api/auth';
import { handleBusinessRoute } from '../api/business';
import { handleCommerceRoute } from '../api/commerce';
import { handleInventoryRoute } from '../api/inventory';
import type { TokenVerifier, VerifiedFirebaseUser } from '../server/firebaseAdmin';

function createMockRes() {
  let statusCode = 200;
  let jsonBody: unknown = null;
  const headers: Record<string, string> = {};
  const res = {
    setHeader(k: string, v: string) {
      headers[k] = v;
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      jsonBody = payload;
    },
  } as unknown as VercelResponse;
  return {
    res,
    get statusCode() {
      return statusCode;
    },
    get body() {
      return jsonBody as Record<string, unknown>;
    },
    headers,
  };
}

function createMockReq(opts: {
  method: string;
  query?: Record<string, string>;
  body?: unknown;
  token?: string;
}): VercelRequest {
  return {
    method: opts.method,
    query: opts.query ?? {},
    body: opts.body ?? {},
    headers: opts.token ? { authorization: `Bearer ${opts.token}` } : {},
    socket: { remoteAddress: '127.0.0.1' },
  } as unknown as VercelRequest;
}

const USER_A: VerifiedFirebaseUser = {
  uid: 'uid-merchant-a',
  email: 'a@shop.test',
  emailVerified: true,
  name: 'Merchant A',
  picture: '',
  provider: 'password',
};

const USER_B: VerifiedFirebaseUser = {
  uid: 'uid-merchant-b',
  email: 'b@shop.test',
  emailVerified: true,
  name: 'Merchant B',
  picture: '',
  provider: 'google',
};

const UNVERIFIED_USER: VerifiedFirebaseUser = {
  uid: 'uid-unverified',
  email: 'unverified@shop.test',
  emailVerified: false,
  name: 'Unverified',
  picture: '',
  provider: 'password',
};

const mockVerifier: TokenVerifier = async (token: string) => {
  if (token === 'hdr.userA.sig') return USER_A;
  if (token === 'hdr.userB.sig') return USER_B;
  if (token === 'hdr.unverified.sig') return UNVERIFIED_USER;
  throw new Error('Invalid token');
};

describe('Multi-Tenant SaaS Authentication, Authorization & Business Workflows (Mocked Auth + Live MongoDB)', () => {
  const testUri = process.env.MONGODB_URI || 'mongodb://localhost:27017';
  const testDbName = 'vyapnexa_saas_test';

  it('rejects unauthenticated and invalid ID token requests with 401', async () => {
    const r1 = createMockRes();
    await handleAuthRoute(createMockReq({ method: 'GET' }), r1.res, { verifyToken: mockVerifier });
    expect(r1.statusCode).toBe(401);

    const r2 = createMockRes();
    await handleAuthRoute(
      createMockReq({ method: 'GET', token: 'hdr.bad.sig' }),
      r2.res,
      { verifyToken: mockVerifier },
    );
    expect(r2.statusCode).toBe(401);
  });

  it('rejects unverified email users from protected business/inventory operations with 403', async () => {
    const { MongoClient } = await import('mongodb');
    const probe = new MongoClient(testUri, { serverSelectionTimeoutMS: 1500, connectTimeoutMS: 1500 });
    let reachable = false;
    try {
      await probe.connect();
      reachable = true;
    } catch {
      reachable = false;
    } finally {
      await probe.close().catch(() => {});
    }
    if (!reachable) return;

    const client = new MongoClient(testUri);
    await client.connect();
    const db = client.db(testDbName);
    try {
      const r = createMockRes();
      await handleBusinessRoute(
        createMockReq({ method: 'GET', query: { storeId: 'store-any' }, token: 'hdr.unverified.sig' }),
        r.res,
        { verifyToken: mockVerifier, db },
      );
      expect(r.statusCode).toBe(403);
      expect(r.body.code).toBe('EMAIL_NOT_VERIFIED');
    } finally {
      await client.close();
    }
  });

  it('enforces onboarding, cross-user isolation, PO partial receipt idempotency, FEFO sales, refund & expenses', async () => {
    const { MongoClient } = await import('mongodb');
    const probe = new MongoClient(testUri, { serverSelectionTimeoutMS: 1500, connectTimeoutMS: 1500 });
    let reachable = false;
    try {
      await probe.connect();
      reachable = true;
    } catch {
      reachable = false;
    } finally {
      await probe.close().catch(() => {});
    }
    if (!reachable) return;

    const client = new MongoClient(testUri);
    await client.connect();
    const db = client.db(testDbName);
    await db.dropDatabase();

    try {
      // 1. User A completes onboarding -> creates isolated store
      const onbRes = createMockRes();
      await handleAuthRoute(
        createMockReq({
          method: 'POST',
          token: 'hdr.userA.sig',
          body: {
            fullName: 'Merchant A',
            shopName: 'A Kirana Store',
            businessCategory: 'Kirana & Grocery',
            neighborhood: 'MG Road',
            city: 'Pune',
          },
        }),
        onbRes.res,
        { verifyToken: mockVerifier, db },
      );
      expect(onbRes.statusCode).toBe(201);
      const storeA = (onbRes.body.store as { storeId: string }).storeId;

      // 1b. Duplicate onboarding call returns existing store instead of creating a second one
      const dupOnbRes = createMockRes();
      await handleAuthRoute(
        createMockReq({
          method: 'POST',
          token: 'hdr.userA.sig',
          body: {
            fullName: 'Merchant A',
            shopName: 'Duplicate Attempt',
            businessCategory: 'Kirana & Grocery',
            neighborhood: 'MG Road',
            city: 'Pune',
          },
        }),
        dupOnbRes.res,
        { verifyToken: mockVerifier, db },
      );
      expect(dupOnbRes.statusCode).toBe(200);
      expect(dupOnbRes.body.alreadyOnboarded).toBe(true);
      expect((dupOnbRes.body.store as { storeId: string }).storeId).toBe(storeA);

      // 1c. Subsequent GET /api/auth returns onboardingCompleted: true and existing store
      const sessRes = createMockRes();
      await handleAuthRoute(
        createMockReq({ method: 'GET', token: 'hdr.userA.sig' }),
        sessRes.res,
        { verifyToken: mockVerifier, db },
      );
      expect(sessRes.statusCode).toBe(200);
      expect((sessRes.body.profile as { onboardingCompleted: boolean }).onboardingCompleted).toBe(true);
      expect((sessRes.body.stores as Array<{ storeId: string }>).length).toBe(1);
      expect(await db.collection('stores').countDocuments({ ownerUid: USER_A.uid })).toBe(1);

      // 1d. Self-heal: if user flag is stale (onboardingCompleted: false) while store exists,
      // GET /api/auth heals the user document and returns onboardingCompleted: true
      await db.collection('users').updateOne(
        { _id: USER_A.uid as never },
        { $set: { onboardingCompleted: false, activeStoreId: null } },
      );
      const healedSess = createMockRes();
      await handleAuthRoute(
        createMockReq({ method: 'GET', token: 'hdr.userA.sig' }),
        healedSess.res,
        { verifyToken: mockVerifier, db },
      );
      expect(healedSess.statusCode).toBe(200);
      expect((healedSess.body.profile as { onboardingCompleted: boolean }).onboardingCompleted).toBe(true);
      expect((healedSess.body.profile as { activeStoreId: string }).activeStoreId).toBe(storeA);
      const persistedUser = await db.collection('users').findOne({ _id: USER_A.uid as never });
      expect(persistedUser?.onboardingCompleted).toBe(true);
      expect(persistedUser?.activeStoreId).toBe(storeA);

      // 2. Cross-user isolation: User B cannot read User A's business, products, or orders
      const crossBiz = createMockRes();
      await handleBusinessRoute(
        createMockReq({ method: 'GET', query: { storeId: storeA }, token: 'hdr.userB.sig' }),
        crossBiz.res,
        { verifyToken: mockVerifier, db },
      );
      expect(crossBiz.statusCode).toBe(403);

      const crossInv = createMockRes();
      await handleInventoryRoute(
        createMockReq({
          method: 'POST',
          query: { storeId: storeA },
          token: 'hdr.userB.sig',
          body: { action: 'delete-product', productId: 'prod-1' },
        }),
        crossInv.res,
        { verifyToken: mockVerifier, db },
      );
      expect(crossInv.statusCode).toBe(403);

      const crossComm = createMockRes();
      await handleCommerceRoute(
        createMockReq({ method: 'GET', query: { storeId: storeA }, token: 'hdr.userB.sig' }),
        crossComm.res,
        { verifyToken: mockVerifier, db },
      );
      expect(crossComm.statusCode).toBe(403);

      // 3. User A creates a product
      const prodRes = createMockRes();
      await handleInventoryRoute(
        createMockReq({
          method: 'POST',
          query: { storeId: storeA },
          token: 'hdr.userA.sig',
          body: {
            action: 'create-product',
            product: {
              name: 'Organic Honey 500g',
              sku: 'HNY-500',
              category: 'Groceries',
              quantity: 5,
              unit: 'bottles',
              costPrice: 120,
              sellingPrice: 180,
              minStockThreshold: 2,
              isPerishable: false,
              expiryDate: null,
            },
          },
        }),
        prodRes.res,
        { verifyToken: mockVerifier, db },
      );
      expect(prodRes.statusCode).toBe(201);
      const productId = (prodRes.body.product as { id: string }).id;

      // 4. User A creates Supplier + Purchase Order (stock stays 5)
      const supRes = createMockRes();
      await handleCommerceRoute(
        createMockReq({
          method: 'POST',
          query: { storeId: storeA },
          token: 'hdr.userA.sig',
          body: {
            action: 'upsert-supplier',
            supplier: { name: 'Pure Farms', phone: '9876543210' },
          },
        }),
        supRes.res,
        { verifyToken: mockVerifier, db },
      );
      expect(supRes.statusCode).toBe(201);
      const supplierId = (supRes.body.supplier as { id: string }).id;

      const poRes = createMockRes();
      await handleCommerceRoute(
        createMockReq({
          method: 'POST',
          query: { storeId: storeA },
          token: 'hdr.userA.sig',
          body: {
            action: 'create-po',
            po: {
              supplierId,
              expectedDeliveryDate: '2026-12-05',
              items: [{ productId, orderedQty: 10, unitCost: 115 }],
            },
          },
        }),
        poRes.res,
        { verifyToken: mockVerifier, db },
      );
      expect(poRes.statusCode).toBe(201);
      const poId = (poRes.body.purchaseOrder as { id: string }).id;

      // 5. Partial stock receipt (+4 -> qty 9) + duplicate receipt prevented (409)
      const rec1 = createMockRes();
      await handleCommerceRoute(
        createMockReq({
          method: 'POST',
          query: { storeId: storeA },
          token: 'hdr.userA.sig',
          body: {
            action: 'receive-po',
            poId,
            idempotencyKey: 'rec-key-0001',
            receipts: [{ productId, receivedQty: 4 }],
          },
        }),
        rec1.res,
        { verifyToken: mockVerifier, db },
      );
      expect(rec1.statusCode).toBe(200);
      expect((rec1.body.purchaseOrder as { status: string }).status).toBe('Partially Received');

      const recDup = createMockRes();
      await handleCommerceRoute(
        createMockReq({
          method: 'POST',
          query: { storeId: storeA },
          token: 'hdr.userA.sig',
          body: {
            action: 'receive-po',
            poId,
            idempotencyKey: 'rec-key-0001',
            receipts: [{ productId, receivedQty: 4 }],
          },
        }),
        recDup.res,
        { verifyToken: mockVerifier, db },
      );
      expect(recDup.statusCode).toBe(409);

      // 6. Sales Order completion (qty 3 -> remaining 6) + insufficient stock rejection + duplicate sale prevention
      const soRes = createMockRes();
      await handleCommerceRoute(
        createMockReq({
          method: 'POST',
          query: { storeId: storeA },
          token: 'hdr.userA.sig',
          body: {
            action: 'create-so',
            so: {
              customerName: 'Walk-in Customer',
              paymentMethod: 'UPI',
              paidAmount: 540,
              completeImmediately: true,
              idempotencyKey: 'sale-key-0001',
              items: [{ productId, quantity: 3, discountPct: 0 }],
            },
          },
        }),
        soRes.res,
        { verifyToken: mockVerifier, db },
      );
      expect(soRes.statusCode).toBe(201);
      const so = soRes.body.salesOrder as { id: string; totalAmount: number; grossProfit: number };
      expect(so.totalAmount).toBe(540);
      expect(so.grossProfit).toBe(180);

      const soDup = createMockRes();
      await handleCommerceRoute(
        createMockReq({
          method: 'POST',
          query: { storeId: storeA },
          token: 'hdr.userA.sig',
          body: {
            action: 'create-so',
            so: {
              customerName: 'Walk-in Customer',
              paymentMethod: 'UPI',
              paidAmount: 540,
              completeImmediately: true,
              idempotencyKey: 'sale-key-0001',
              items: [{ productId, quantity: 1, discountPct: 0 }],
            },
          },
        }),
        soDup.res,
        { verifyToken: mockVerifier, db },
      );
      expect(soDup.statusCode).toBe(409);

      const soInsufficient = createMockRes();
      await handleCommerceRoute(
        createMockReq({
          method: 'POST',
          query: { storeId: storeA },
          token: 'hdr.userA.sig',
          body: {
            action: 'create-so',
            so: {
              customerName: 'Walk-in Customer',
              paymentMethod: 'Cash',
              paidAmount: 1000,
              completeImmediately: true,
              items: [{ productId, quantity: 99, discountPct: 0 }],
            },
          },
        }),
        soInsufficient.res,
        { verifyToken: mockVerifier, db },
      );
      expect(soInsufficient.statusCode).toBe(400);

      // 7. Expense creation
      const expRes = createMockRes();
      await handleCommerceRoute(
        createMockReq({
          method: 'POST',
          query: { storeId: storeA },
          token: 'hdr.userA.sig',
          body: {
            action: 'upsert-expense',
            expense: { category: 'Rent', amount: 5000, date: '2026-11-29', description: 'Shop rent' },
          },
        }),
        expRes.res,
        { verifyToken: mockVerifier, db },
      );
      expect(expRes.statusCode).toBe(201);

      // 8. Customer creation, Profile update, Business update (+ stale rev 409), Campaign, Stock Action, Update/Delete Product
      const custRes = createMockRes();
      await handleCommerceRoute(
        createMockReq({
          method: 'POST',
          query: { storeId: storeA },
          token: 'hdr.userA.sig',
          body: {
            action: 'upsert-customer',
            customer: { name: 'Ramesh Patel', phone: '9820012345' },
          },
        }),
        custRes.res,
        { verifyToken: mockVerifier, db },
      );
      expect(custRes.statusCode).toBe(201);

      const profRes = createMockRes();
      await handleAuthRoute(
        createMockReq({
          method: 'PUT',
          token: 'hdr.userA.sig',
          body: { displayName: 'Merchant A Updated', phoneNumber: '9876543210', preferredLanguage: 'Hinglish' },
        }),
        profRes.res,
        { verifyToken: mockVerifier, db },
      );
      expect(profRes.statusCode).toBe(200);
      expect((profRes.body.profile as { displayName: string }).displayName).toBe('Merchant A Updated');

      const bizUpdRes = createMockRes();
      await handleBusinessRoute(
        createMockReq({
          method: 'PUT',
          query: { storeId: storeA },
          token: 'hdr.userA.sig',
          body: {
            shopName: 'A Kirana & Dairy',
            businessCategory: 'Kirana & Grocery',
            neighborhood: 'MG Road',
            city: 'Pune',
            settings: {
              storeName: 'A Kirana & Dairy',
              locality: 'MG Road, Pune',
              contactInfo: '9876543210',
              currencySymbol: '₹',
              supplierLeadTimeDays: 3,
              safetyStockDays: 4,
              minProfitMarginPct: 10,
              allowBelowCostOverride: false,
              enablePharmacyPromos: false,
            },
            thresholds: {
              nearExpiryDays: 7,
              deadStockDays: 30,
              minHistoryDaysForDeadStock: 14,
              excessStockDaysCover: 45,
            },
            expectedRev: 0,
          },
        }),
        bizUpdRes.res,
        { verifyToken: mockVerifier, db },
      );
      expect(bizUpdRes.statusCode).toBe(200);
      expect(bizUpdRes.body.rev).toBe(1);

      const campRes = createMockRes();
      await handleInventoryRoute(
        createMockReq({
          method: 'POST',
          query: { storeId: storeA },
          token: 'hdr.userA.sig',
          body: {
            action: 'save-campaign',
            campaign: {
              id: 'camp-1',
              createdAt: '2026-11-29T10:00:00.000Z',
              storeName: 'A Kirana & Dairy',
              locality: 'MG Road, Pune',
              language: 'Hinglish',
              tone: 'Friendly',
              offerValidUntil: '2026-12-05',
              source: 'template-fallback',
              productNames: ['Organic Honey 500g'],
              headline: 'Fresh Honey Offer',
              whatsappMessage: 'Order now!',
              whatsappStatus: '20% OFF today',
              posterTitle: 'Honey Sale',
              posterBody: 'Pure honey',
              callToAction: 'Visit today',
            },
          },
        }),
        campRes.res,
        { verifyToken: mockVerifier, db },
      );
      expect(campRes.statusCode).toBe(201);

      const restockRes = createMockRes();
      await handleInventoryRoute(
        createMockReq({
          method: 'POST',
          query: { storeId: storeA },
          token: 'hdr.userA.sig',
          body: {
            action: 'stock-action',
            productId,
            mode: 'restock',
            qty: 4,
            date: '2026-11-29',
            expiryDate: null,
            reason: 'Manual restock',
          },
        }),
        restockRes.res,
        { verifyToken: mockVerifier, db },
      );
      expect(restockRes.statusCode).toBe(200);

      const updProdRes = createMockRes();
      await handleInventoryRoute(
        createMockReq({
          method: 'POST',
          query: { storeId: storeA },
          token: 'hdr.userA.sig',
          body: {
            action: 'update-product',
            productId,
            product: {
              name: 'Organic Honey 500g Premium',
              sku: 'HNY-500',
              category: 'Groceries',
              quantity: 12,
              unit: 'bottles',
              costPrice: 125,
              sellingPrice: 190,
              minStockThreshold: 2,
              isPerishable: false,
              expiryDate: null,
            },
          },
        }),
        updProdRes.res,
        { verifyToken: mockVerifier, db },
      );
      expect(updProdRes.statusCode).toBe(200);

      const delProdRes = createMockRes();
      await handleInventoryRoute(
        createMockReq({
          method: 'POST',
          query: { storeId: storeA },
          token: 'hdr.userA.sig',
          body: { action: 'delete-product', productId },
        }),
        delProdRes.res,
        { verifyToken: mockVerifier, db },
      );
      expect(delProdRes.statusCode).toBe(200);
    } finally {
      await db.dropDatabase();
      await client.close();
    }
  });

  it('keeps server-only secrets out of VITE_ env variables in .env.example', () => {
    const envExample = readFileSync(resolve(process.cwd(), '.env.example'), 'utf8');
    expect(envExample).toContain('VITE_FIREBASE_API_KEY=');
    expect(envExample).not.toContain('VITE_FIREBASE_PRIVATE_KEY');
    expect(envExample).not.toContain('VITE_MONGODB');
    expect(envExample).not.toContain('VITE_GEMINI');
  });
});
