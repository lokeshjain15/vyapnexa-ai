import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { User } from 'firebase/auth';
import type { BusinessStore, UserProfile } from '../src/domain/saasTypes';
import { DEFAULT_SETTINGS, DEFAULT_THRESHOLDS } from '../src/domain/validation';

const mockGetSession = vi.fn();
const mockCompleteOnboarding = vi.fn();
const mockGetBusiness = vi.fn();
const mockGetInventory = vi.fn();
const mockGetCommerce = vi.fn();
const mockSubscribeToAuthState = vi.fn();

vi.mock('../src/services/firebaseClient', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/services/firebaseClient')>();
  return {
    ...actual,
    checkGoogleRedirectResult: vi.fn().mockResolvedValue(null),
    subscribeToAuthState: (cb: (user: User | null) => void) => mockSubscribeToAuthState(cb),
    logoutFirebaseAuth: vi.fn().mockResolvedValue(undefined),
  };
});

vi.mock('../src/services/saasApi', () => ({
  saasApi: {
    getSession: () => mockGetSession(),
    completeOnboarding: (payload: Record<string, unknown>) => mockCompleteOnboarding(payload),
    getBusiness: (storeId: string) => mockGetBusiness(storeId),
    getInventory: (storeId: string) => mockGetInventory(storeId),
    getCommerce: (storeId: string) => mockGetCommerce(storeId),
  },
}));

import { App } from '../src/App';

const MOCK_USER = {
  uid: 'uid-google-123',
  email: 'merchant@vyapnexa.test',
  emailVerified: true,
  displayName: 'Lokesh Merchant',
  getIdToken: vi.fn().mockResolvedValue('mock-id-token'),
} as unknown as User;

const MOCK_PROFILE_ONBOARDED: UserProfile = {
  uid: 'uid-google-123',
  email: 'merchant@vyapnexa.test',
  emailVerified: true,
  displayName: 'Lokesh Merchant',
  phoneNumber: '+91 9876543210',
  photoURL: '',
  preferredLanguage: 'English',
  authProvider: 'google',
  onboardingCompleted: true,
  activeStoreId: 'store-abc123',
  createdAt: '2026-11-29T08:00:00.000Z',
  updatedAt: '2026-11-29T08:00:00.000Z',
};

const MOCK_STORE: BusinessStore = {
  storeId: 'store-abc123',
  ownerUid: 'uid-google-123',
  shopName: 'Ganesh Kirana Mart',
  businessCategory: 'Kirana & Grocery',
  address: '12 Main Road',
  neighborhood: 'MG Road',
  city: 'Pune',
  state: 'Maharashtra',
  pinCode: '411001',
  contactNumber: '+91 9876543210',
  gstin: '',
  description: '',
  currency: '₹',
  timeZone: 'Asia/Kolkata',
  preferredPromoLanguage: 'Hinglish',
  invoicePrefix: 'INV',
  taxEnabled: false,
  taxRatePct: 0,
  settings: { ...DEFAULT_SETTINGS, storeName: 'Ganesh Kirana Mart', locality: 'MG Road, Pune' },
  thresholds: { ...DEFAULT_THRESHOLDS },
  rev: 0,
  createdAt: '2026-11-29T08:00:00.000Z',
  updatedAt: '2026-11-29T08:00:00.000Z',
};

describe('Merchant Onboarding Persistence & Session Restoration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetBusiness.mockResolvedValue({ store: MOCK_STORE, auditLogs: [] });
    mockGetInventory.mockResolvedValue({ products: [], movements: [], campaigns: [] });
    mockGetCommerce.mockResolvedValue({
      suppliers: [],
      customers: [],
      purchaseOrders: [],
      salesOrders: [],
      expenses: [],
    });
  });

  it('restores existing onboarded merchant directly to dashboard on refresh/login without showing onboarding', async () => {
    mockGetSession.mockResolvedValue({
      profile: MOCK_PROFILE_ONBOARDED,
      stores: [MOCK_STORE],
    });
    mockSubscribeToAuthState.mockImplementation((cb: (u: User | null) => void) => {
      cb(MOCK_USER);
      return () => {};
    });

    render(<App />);

    expect(
      await screen.findByRole('heading', { name: /Smart Inventory Dashboard/i }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Set Up Your Merchant Store/i })).not.toBeInTheDocument();
    expect(mockGetSession).toHaveBeenCalledTimes(1);
    expect(mockGetBusiness).toHaveBeenCalledWith('store-abc123');
  });

  it('shows database error and Retry Connection instead of onboarding when session API fails', async () => {
    const user = userEvent.setup();
    mockGetSession
      .mockRejectedValueOnce(new Error('Database connection failed.'))
      .mockResolvedValueOnce({
        profile: MOCK_PROFILE_ONBOARDED,
        stores: [MOCK_STORE],
      });
    mockSubscribeToAuthState.mockImplementation((cb: (u: User | null) => void) => {
      cb(MOCK_USER);
      return () => {};
    });

    render(<App />);

    expect(
      await screen.findByRole('heading', { name: /Unable to Load Merchant Store/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Database connection failed\./i)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Set Up Your Merchant Store/i })).not.toBeInTheDocument();

    // Clicking Retry Connection recovers and opens the dashboard directly
    await user.click(screen.getByRole('button', { name: /Retry Connection/i }));
    expect(
      await screen.findByRole('heading', { name: /Smart Inventory Dashboard/i }),
    ).toBeInTheDocument();
  });

  it('completes 4-step onboarding for a new user and transitions to dashboard', async () => {
    const user = userEvent.setup();
    const newProfile: UserProfile = {
      ...MOCK_PROFILE_ONBOARDED,
      onboardingCompleted: false,
      activeStoreId: null,
    };

    mockGetSession
      .mockResolvedValueOnce({ profile: newProfile, stores: [] })
      .mockResolvedValueOnce({ profile: MOCK_PROFILE_ONBOARDED, stores: [MOCK_STORE] });

    mockCompleteOnboarding.mockResolvedValueOnce({
      profile: MOCK_PROFILE_ONBOARDED,
      store: MOCK_STORE,
      storeId: MOCK_STORE.storeId,
    });

    mockSubscribeToAuthState.mockImplementation((cb: (u: User | null) => void) => {
      cb(MOCK_USER);
      return () => {};
    });

    render(<App />);

    expect(
      await screen.findByRole('heading', { name: /Set Up Your Merchant Store/i }),
    ).toBeInTheDocument();

    // Step 1 -> Step 2
    await user.click(screen.getByRole('button', { name: /Continue/i }));
    // Step 2: fill required shop details
    await user.type(screen.getByPlaceholderText(/Shree Ganesh Kirana Mart/i), 'Ganesh Kirana Mart');
    await user.type(screen.getByPlaceholderText(/Indiranagar 12th Main/i), 'MG Road');
    await user.type(screen.getByPlaceholderText(/Bengaluru/i), 'Pune');
    await user.click(screen.getByRole('button', { name: /Continue/i }));
    // Step 3 -> Step 4
    await user.click(screen.getByRole('button', { name: /Continue/i }));
    // Step 4 -> Submit
    await user.click(screen.getByRole('button', { name: /Launch My Store/i }));

    await waitFor(() => {
      expect(mockCompleteOnboarding).toHaveBeenCalledTimes(1);
    });

    expect(
      await screen.findByRole('heading', { name: /Smart Inventory Dashboard/i }),
    ).toBeInTheDocument();
  });
});
