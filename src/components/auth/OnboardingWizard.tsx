import { useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Store } from 'lucide-react';
import {
  BUSINESS_CATEGORIES,
  LANGUAGES,
  type AppLanguage,
  type BusinessCategory,
  type UserProfile,
} from '../../domain/saasTypes';
import { saasApi } from '../../services/saasApi';

interface OnboardingWizardProps {
  profile: UserProfile;
  onCompleted: (profile: UserProfile, storeId: string) => void;
  onExploreDemo: () => void;
}

export function OnboardingWizard({
  profile,
  onCompleted,
  onExploreDemo,
}: OnboardingWizardProps) {
  const [step, setStep] = useState(1);
  const [fullName, setFullName] = useState(profile.displayName || '');
  const [phoneNumber, setPhoneNumber] = useState(profile.phoneNumber || '');
  const [preferredLanguage, setPreferredLanguage] = useState<AppLanguage>(
    profile.preferredLanguage || 'English',
  );

  const [shopName, setShopName] = useState('');
  const [businessCategory, setBusinessCategory] = useState<BusinessCategory>('Kirana & Grocery');
  const [address, setAddress] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [gstin, setGstin] = useState('');
  const [description, setDescription] = useState('');

  const [currency, setCurrency] = useState('₹');
  const [timeZone, setTimeZone] = useState('Asia/Kolkata');
  const [nearExpiryDays, setNearExpiryDays] = useState(7);
  const [supplierLeadTimeDays, setSupplierLeadTimeDays] = useState(3);
  const [minStockThreshold, setMinStockThreshold] = useState(5);
  const [preferredPromoLanguage, setPreferredPromoLanguage] = useState<AppLanguage>('Hinglish');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFinish = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const result = await saasApi.completeOnboarding({
        fullName,
        phoneNumber,
        preferredLanguage,
        shopName,
        businessCategory,
        address,
        neighborhood,
        city,
        state: stateName,
        pinCode,
        contactNumber,
        gstin,
        description,
        currency,
        timeZone,
        nearExpiryDays,
        supplierLeadTimeDays,
        minStockThreshold,
        preferredPromoLanguage,
      });
      // Pass back the confirmed profile and storeId so the parent can skip a second GET roundtrip
      const confirmedProfile = result.profile ?? profile;
      const confirmedStoreId = result.store?.storeId ?? result.storeId ?? '';
      onCompleted(confirmedProfile, confirmedStoreId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete setup. Please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#faf8f4] px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-800 text-white">
              <Store className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Set Up Your Merchant Store</h1>
              <p className="text-xs text-slate-500">Step {step} of 4</p>
            </div>
          </div>
          <div className="flex gap-1.5">
            {[1, 2, 3, 4].map((s) => (
              <span
                key={s}
                className={`h-2 w-8 rounded-full ${s <= step ? 'bg-emerald-800' : 'bg-slate-200'}`}
              />
            ))}
          </div>
        </div>

        {error && (
          <p role="alert" className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {error}
          </p>
        )}

        {step === 1 && (
          <div className="mt-5 space-y-4">
            <h2 className="text-base font-bold text-slate-900">1. Personal Profile</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">Full Name *</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Email</label>
                <input
                  type="email"
                  disabled
                  value={profile.email}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Mobile Number</label>
                <input
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="+91 98XXXXXXXX"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Preferred Language</label>
                <select
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value as AppLanguage)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="mt-5 space-y-4">
            <h2 className="text-base font-bold text-slate-900">2. Business Profile</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">Shop Name *</label>
                <input
                  type="text"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="Shree Ganesh Kirana Mart"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Business Category</label>
                <select
                  value={businessCategory}
                  onChange={(e) => setBusinessCategory(e.target.value as BusinessCategory)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {BUSINESS_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Neighborhood *</label>
                <input
                  type="text"
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  placeholder="Indiranagar 12th Main"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">City *</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Bengaluru"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700">Shop Address</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">State</label>
                <input
                  type="text"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">PIN Code</label>
                <input
                  type="text"
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Shop Contact Number</label>
                <input
                  type="text"
                  value={contactNumber}
                  onChange={(e) => setContactNumber(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">GSTIN (Optional)</label>
                <input
                  type="text"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700">Business Description</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="mt-5 space-y-4">
            <h2 className="text-base font-bold text-slate-900">3. Business Preferences</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">Currency</label>
                <input
                  type="text"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Time Zone</label>
                <input
                  type="text"
                  value={timeZone}
                  onChange={(e) => setTimeZone(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Near-Expiry Warning (days)</label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={nearExpiryDays}
                  onChange={(e) => setNearExpiryDays(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Supplier Lead Time (days)</label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={supplierLeadTimeDays}
                  onChange={(e) => setSupplierLeadTimeDays(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Default Min Stock Threshold</label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={minStockThreshold}
                  onChange={(e) => setMinStockThreshold(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Promo Language</label>
                <select
                  value={preferredPromoLanguage}
                  onChange={(e) => setPreferredPromoLanguage(e.target.value as AppLanguage)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="mt-5 space-y-4">
            <h2 className="text-base font-bold text-slate-900">4. Ready to Launch Your Store</h2>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900 space-y-1.5">
              <p className="font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                {shopName || 'Your Store'} ({businessCategory})
              </p>
              <p>Location: {neighborhood}, {city}</p>
              <p>Your store starts with clean, empty real inventory—never mixed with demo data.</p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs text-slate-600">
              <span>Want to preview sample data first?</span>
              <button
                type="button"
                onClick={onExploreDemo}
                className="font-semibold text-emerald-800 hover:underline"
              >
                Open Isolated Demo Mode
              </button>
            </div>
          </div>
        )}

        <div className="mt-6 flex items-center justify-between border-t border-slate-200 pt-4">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => { setError(null); setStep((s) => s - 1); }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back
            </button>
          ) : (
            <div />
          )}

          {step < 4 ? (
            <button
              type="button"
              onClick={() => {
                setError(null);
                if (step === 1 && fullName.trim().length < 2) {
                  setError('Please enter your full name.');
                  return;
                }
                if (step === 2 && (shopName.trim().length < 2 || neighborhood.trim().length < 2 || city.trim().length < 2)) {
                  setError('Shop name, neighborhood, and city are required.');
                  return;
                }
                setStep((s) => s + 1);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-900"
            >
              Continue
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleFinish()}
              className="rounded-lg bg-emerald-800 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
            >
              {submitting ? 'Creating Store...' : 'Launch My Store'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
