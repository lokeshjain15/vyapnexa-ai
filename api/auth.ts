import type { VercelRequest, VercelResponse } from '@vercel/node';
import crypto from 'node:crypto';
import type { Db } from 'mongodb';
import { z } from 'zod';
import {
  onboardingSchema,
  updateProfileSchema,
  type BusinessStore,
  type UserProfile,
} from '../src/domain/saasTypes.js';
import { DEFAULT_SETTINGS, DEFAULT_THRESHOLDS } from '../src/domain/validation.js';
import { authenticateSaasRequest } from '../server/authMiddleware.js';
import { writeAuditLog } from '../server/db.js';
import type { TokenVerifier } from '../server/firebaseAdmin.js';

const deleteAccountSchema = z.object({
  action: z.literal('delete-account'),
  confirmText: z.literal('DELETE MY ACCOUNT'),
});

export interface AuthRouteDeps {
  verifyToken?: TokenVerifier;
  db?: Db;
}

export async function handleAuthRoute(
  req: VercelRequest,
  res: VercelResponse,
  deps: AuthRouteDeps = {},
): Promise<void> {
  const ctx = await authenticateSaasRequest(req, res, {
    requireVerifiedEmail: false,
    rateLimit: { bucket: 'auth', limit: 60, windowMs: 60_000 },
    verifyToken: deps.verifyToken,
    db: deps.db,
  });
  if (!ctx) return;

  const { user, db } = ctx;
  const usersCol = db.collection('users');
  const storesCol = db.collection('stores');

  if (req.method === 'GET') {
    const now = new Date().toISOString();
    let profile = (await usersCol.findOne({ _id: user.uid as never })) as unknown as
      | (UserProfile & { _id?: string })
      | null;

    if (!profile) {
      const newProfile: UserProfile & { _id: string } = {
        _id: user.uid,
        uid: user.uid,
        email: user.email,
        emailVerified: user.emailVerified,
        displayName: user.name || user.email.split('@')[0] || 'Merchant',
        phoneNumber: '',
        photoURL: user.picture,
        preferredLanguage: 'English',
        authProvider: user.provider,
        onboardingCompleted: false,
        activeStoreId: null,
        createdAt: now,
        updatedAt: now,
      };
      await usersCol.insertOne(newProfile as never);
      profile = newProfile;
    } else if (profile.emailVerified !== user.emailVerified || (user.picture && !profile.photoURL)) {
      await usersCol.updateOne(
        { _id: user.uid as never },
        {
          $set: {
            emailVerified: user.emailVerified,
            photoURL: profile.photoURL || user.picture,
            updatedAt: now,
          },
        },
      );
      profile.emailVerified = user.emailVerified;
    }

    const stores = await storesCol
      .find({ ownerUid: user.uid })
      .project({ tokenHash: 0 })
      .toArray();

    // If a store already exists for this ownerUid, ensure onboardingCompleted is synced.
    // This self-heal handles cases where the user document was updated but the flag wasn't
    // persisted (e.g. a previous failed onboarding transaction).
    if (stores.length > 0 && (!profile.onboardingCompleted || !profile.activeStoreId)) {
      const primaryStoreId = String(stores[0]!.storeId ?? stores[0]!._id);
      await usersCol.updateOne(
        { _id: user.uid as never },
        {
          $set: {
            onboardingCompleted: true,
            activeStoreId: primaryStoreId,
            updatedAt: now,
          },
        },
      );
      profile.onboardingCompleted = true;
      profile.activeStoreId = primaryStoreId;
    }

    // Strip _id from stores before sending to client
    const sanitizedStores = stores.map(({ _id: _ignored, ...rest }) => rest);

    res.status(200).json({
      profile: { ...profile, _id: undefined },
      stores: sanitizedStores,
    });
    return;
  }

  if (req.method === 'PUT') {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile data.' });
      return;
    }

    const now = new Date().toISOString();
    await usersCol.updateOne(
      { _id: user.uid as never },
      {
        $set: {
          displayName: parsed.data.displayName,
          phoneNumber: parsed.data.phoneNumber,
          preferredLanguage: parsed.data.preferredLanguage,
          updatedAt: now,
        },
      },
    );

    const updated = await usersCol.findOne({ _id: user.uid as never });
    res.status(200).json({ profile: updated ? { ...updated, _id: undefined } : null });
    return;
  }

  if (req.method === 'POST') {
    const body = (req.body ?? {}) as Record<string, unknown>;

    if (body.action === 'export') {
      if (!user.emailVerified) {
        res.status(403).json({ error: 'Verify your email before exporting business data.' });
        return;
      }
      const profile = await usersCol.findOne({ _id: user.uid as never });
      const stores = await storesCol.find({ ownerUid: user.uid }).project({ tokenHash: 0 }).toArray();
      const [products, suppliers, customers, purchaseOrders, salesOrders, expenses, movements, campaigns, auditLogs] =
        await Promise.all([
          db.collection('products').find({ ownerUid: user.uid }).toArray(),
          db.collection('suppliers').find({ ownerUid: user.uid }).toArray(),
          db.collection('customers').find({ ownerUid: user.uid }).toArray(),
          db.collection('purchaseOrders').find({ ownerUid: user.uid }).toArray(),
          db.collection('salesOrders').find({ ownerUid: user.uid }).toArray(),
          db.collection('expenses').find({ ownerUid: user.uid }).toArray(),
          db.collection('inventoryMovements').find({ ownerUid: user.uid }).toArray(),
          db.collection('campaigns').find({ ownerUid: user.uid }).toArray(),
          db.collection('auditLogs').find({ ownerUid: user.uid }).sort({ timestamp: -1 }).limit(200).toArray(),
        ]);

      res.status(200).json({
        exportedAt: new Date().toISOString(),
        profile,
        stores,
        products,
        suppliers,
        customers,
        purchaseOrders,
        salesOrders,
        expenses,
        movements,
        campaigns,
        auditLogs,
      });
      return;
    }

    if (body.action === 'delete-account') {
      const parsedDel = deleteAccountSchema.safeParse(body);
      if (!parsedDel.success) {
        res.status(400).json({ error: 'Explicit confirmation text "DELETE MY ACCOUNT" is required.' });
        return;
      }

      await Promise.all([
        db.collection('products').deleteMany({ ownerUid: user.uid }),
        db.collection('suppliers').deleteMany({ ownerUid: user.uid }),
        db.collection('customers').deleteMany({ ownerUid: user.uid }),
        db.collection('purchaseOrders').deleteMany({ ownerUid: user.uid }),
        db.collection('salesOrders').deleteMany({ ownerUid: user.uid }),
        db.collection('expenses').deleteMany({ ownerUid: user.uid }),
        db.collection('inventoryMovements').deleteMany({ ownerUid: user.uid }),
        db.collection('campaigns').deleteMany({ ownerUid: user.uid }),
        db.collection('auditLogs').deleteMany({ ownerUid: user.uid }),
        storesCol.deleteMany({ ownerUid: user.uid }),
        usersCol.deleteOne({ _id: user.uid as never }),
      ]);

      res.status(200).json({ ok: true, deleted: true });
      return;
    }

    // Default POST action: complete merchant onboarding
    if (!user.emailVerified) {
      res.status(403).json({
        error: 'Please verify your email address before setting up your merchant store.',
        code: 'EMAIL_NOT_VERIFIED',
      });
      return;
    }

    const parsed = onboardingSchema.safeParse(body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid onboarding details.' });
      return;
    }

    const d = parsed.data;
    const now = new Date().toISOString();

    // Prevent duplicate store creation if this merchant already has a store
    const existingStore = await storesCol.findOne(
      { ownerUid: user.uid },
      { projection: { tokenHash: 0 } },
    );
    if (existingStore) {
      const existingStoreId = String(existingStore.storeId ?? existingStore._id);
      await usersCol.updateOne(
        { _id: user.uid as never },
        {
          $set: {
            onboardingCompleted: true,
            activeStoreId: existingStoreId,
            updatedAt: now,
          },
        },
      );
      const updatedProfile = await usersCol.findOne({ _id: user.uid as never });
      res.status(200).json({
        profile: updatedProfile ? { ...updatedProfile, _id: undefined } : null,
        store: { ...existingStore, _id: undefined },
        storeId: existingStoreId,
        alreadyOnboarded: true,
      });
      return;
    }

    const storeId = `store-${crypto.randomBytes(8).toString('hex')}`;

    const newStore: BusinessStore & { _id: string } = {
      _id: storeId,
      storeId,
      ownerUid: user.uid,
      shopName: d.shopName,
      businessCategory: d.businessCategory,
      address: d.address,
      neighborhood: d.neighborhood,
      city: d.city,
      state: d.state,
      pinCode: d.pinCode,
      contactNumber: d.contactNumber || d.phoneNumber,
      gstin: d.gstin,
      description: d.description,
      currency: d.currency,
      timeZone: d.timeZone,
      preferredPromoLanguage: d.preferredPromoLanguage,
      invoicePrefix: 'INV',
      taxEnabled: false,
      taxRatePct: 0,
      settings: {
        ...DEFAULT_SETTINGS,
        storeName: d.shopName,
        locality: `${d.neighborhood}, ${d.city}`,
        contactInfo: d.contactNumber || d.phoneNumber || 'Visit store or order on WhatsApp',
        currencySymbol: d.currency,
        supplierLeadTimeDays: d.supplierLeadTimeDays,
      },
      thresholds: {
        ...DEFAULT_THRESHOLDS,
        nearExpiryDays: d.nearExpiryDays,
      },
      rev: 0,
      createdAt: now,
      updatedAt: now,
    };

    await storesCol.insertOne(newStore as never);
    await usersCol.updateOne(
      { _id: user.uid as never },
      {
        $set: {
          uid: user.uid,
          email: user.email,
          emailVerified: user.emailVerified,
          displayName: d.fullName,
          phoneNumber: d.phoneNumber,
          preferredLanguage: d.preferredLanguage,
          authProvider: user.provider,
          onboardingCompleted: true,
          activeStoreId: storeId,
          updatedAt: now,
        },
        $setOnInsert: {
          photoURL: user.picture,
          createdAt: now,
        },
      },
      { upsert: true },
    );

    await writeAuditLog(db, {
      storeId,
      ownerUid: user.uid,
      action: 'STORE_ONBOARDED',
      resourceType: 'store',
      resourceId: storeId,
      details: `Created store ${d.shopName}`,
    });

    const updatedProfile = await usersCol.findOne({ _id: user.uid as never });
    res.status(201).json({
      profile: updatedProfile ? { ...updatedProfile, _id: undefined } : null,
      store: { ...newStore, _id: undefined },
      storeId: storeId,
    });
    return;
  }

  res.status(405).json({ error: 'Method not allowed.' });
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  try {
    await handleAuthRoute(req, res);
  } catch (err) {
    console.error('[api/auth] Unhandled error:', err instanceof Error ? err.message : 'Unknown error');
    if (!res.headersSent) {
      res.status(500).json({ error: 'Authentication service encountered a database error. Please retry.' });
    }
  }
}
