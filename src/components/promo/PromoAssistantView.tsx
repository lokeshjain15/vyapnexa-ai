import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  History,
  Info,
  Save,
  Sparkles,
} from 'lucide-react';
import { addCalendarDays, getTodayISO, minISODate } from '../../domain/dateUtils';
import { buildClearanceRecommendation } from '../../domain/discountEngine';
import type {
  CampaignRecord,
  Product,
  StoreSettings,
  TriageResult,
} from '../../domain/types';
import { buildWhatsAppShareUrl } from '../../services/posterGenerator';
import { requestPromotionCopy } from '../../services/promoApi';
import {
  PROMO_LANGUAGES,
  PROMO_TONES,
  type GeneratedPromoContent,
  type PromoLanguage,
  type PromoTone,
} from '../../shared/promoSchema';
import { PosterPreview } from './PosterPreview';

interface PromoAssistantViewProps {
  products: Product[];
  triageMap: Map<string, TriageResult>;
  settings: StoreSettings;
  customDiscounts: Record<string, number>;
  initialSelectedIds: string[];
  campaigns: CampaignRecord[];
  onSaveCampaign: (campaign: CampaignRecord) => void;
  onAnnounce: (message: string) => void;
}

export function PromoAssistantView({
  products,
  triageMap,
  settings,
  customDiscounts,
  initialSelectedIds,
  campaigns,
  onSaveCampaign,
  onAnnounce,
}: PromoAssistantViewProps) {
  const eligibleItems = useMemo(
    () =>
      products
        .map((product) => {
          const triage = triageMap.get(product.id)!;
          return buildClearanceRecommendation(product, triage, {
            customDiscountPct: customDiscounts[product.id],
            settings,
          });
        })
        .filter((rec) => rec.promoEligible),
    [products, triageMap, customDiscounts, settings],
  );

  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    if (initialSelectedIds.length > 0) return initialSelectedIds;
    return eligibleItems
      .filter(
        (r) =>
          r.triage.flags.includes('NEAR_EXPIRY') ||
          r.triage.flags.includes('DEAD_STOCK') ||
          r.triage.flags.includes('EXCESS_STOCK'),
      )
      .slice(0, 3)
      .map((r) => r.product.id);
  });

  useEffect(() => {
    if (initialSelectedIds.length > 0) {
      setSelectedIds(initialSelectedIds);
    }
  }, [initialSelectedIds]);

  const [storeName, setStoreName] = useState(settings.storeName);
  const [locality, setLocality] = useState(settings.locality);
  const [contactInfo, setContactInfo] = useState(settings.contactInfo);
  const [language, setLanguage] = useState<PromoLanguage>('English');
  const [tone, setTone] = useState<PromoTone>('Friendly');

  const today = getTodayISO();
  const maxAllowedValidUntil = useMemo(() => {
    const selected = eligibleItems.filter((item) => selectedIds.includes(item.product.id));
    let cap = addCalendarDays(today, 14);
    for (const item of selected) {
      if (item.product.isPerishable && item.product.expiryDate) {
        cap = minISODate(cap, item.product.expiryDate);
      }
    }
    return cap < today ? today : cap;
  }, [eligibleItems, selectedIds, today]);

  const [offerValidUntil, setOfferValidUntil] = useState(maxAllowedValidUntil);

  useEffect(() => {
    if (offerValidUntil > maxAllowedValidUntil) {
      setOfferValidUntil(maxAllowedValidUntil);
    }
  }, [maxAllowedValidUntil, offerValidUntil]);

  const [loading, setLoading] = useState(false);
  const [source, setSource] = useState<'gemini' | 'template-fallback' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [draft, setDraft] = useState<GeneratedPromoContent | null>(null);
  const [approved, setApproved] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [copiedStatus, setCopiedStatus] = useState(false);

  const selectedRecommendations = eligibleItems.filter((r) =>
    selectedIds.includes(r.product.id),
  );

  const toggleProduct = (id: string) => {
    setApproved(false);
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 6) {
        onAnnounce('Select up to 6 products per promotion.');
        return prev;
      }
      return [...prev, id];
    });
  };

  const updateDraftField = <K extends keyof GeneratedPromoContent>(
    key: K,
    value: GeneratedPromoContent[K],
  ) => {
    setApproved(false); // Invalidate prior approval when copy changes
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedRecommendations.length === 0 || loading) return;

    setLoading(true);
    setApproved(false);
    setNotice(null);
    setErrorMsg(null);

    try {
      const payload = {
        storeName: storeName.trim() || settings.storeName,
        locality: locality.trim() || settings.locality,
        language,
        tone,
        offerValidUntil:
          offerValidUntil > maxAllowedValidUntil ? maxAllowedValidUntil : offerValidUntil,
        contactInfo: contactInfo.trim(),
        currencySymbol: settings.currencySymbol,
        allowOtcPromo: settings.enablePharmacyPromos,
        products: selectedRecommendations.map((rec) => ({
          id: rec.product.id,
          name: rec.product.name,
          category: rec.product.category,
          unit: rec.product.unit,
          quantity: rec.targetClearanceQty,
          originalPrice: rec.product.sellingPrice,
          discountPercent: rec.appliedDiscountPct,
          discountedPrice: rec.discountedPrice,
          expiryDate: rec.product.expiryDate,
          reasonTag: rec.triage.primaryFlag,
          isPrescription: Boolean(rec.product.isPrescription),
        })),
      };

      const result = await requestPromotionCopy(payload);
      setSource(result.source);
      setNotice(result.notice ?? null);
      setDraft(result.content);
      onAnnounce(
        result.source === 'gemini'
          ? 'Generated promotional copy with Gemini AI.'
          : 'Generated verified template fallback promotional copy.',
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate promotion.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (text: string, kind: 'message' | 'status') => {
    try {
      await navigator.clipboard.writeText(text);
      if (kind === 'message') {
        setCopiedMsg(true);
        setTimeout(() => setCopiedMsg(false), 2000);
      } else {
        setCopiedStatus(true);
        setTimeout(() => setCopiedStatus(false), 2000);
      }
      onAnnounce(`Copied ${kind === 'message' ? 'WhatsApp message' : 'WhatsApp status'} to clipboard.`);
    } catch {
      onAnnounce('Clipboard permission blocked. Select and copy manually.');
    }
  };

  const handleSaveCampaign = () => {
    if (!draft || !source) return;
    const record: CampaignRecord = {
      id: `cmp-${Date.now()}`,
      createdAt: new Date().toISOString(),
      storeName,
      locality,
      language,
      tone,
      offerValidUntil,
      source,
      productNames: selectedRecommendations.map((r) => r.product.name),
      ...draft,
    };
    onSaveCampaign(record);
    onAnnounce('Saved campaign to local campaign history.');
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="no-print">
        <h1 className="text-xl font-bold tracking-tight text-emerald-950 sm:text-2xl">
          Hyperlocal AI Promo Assistant
        </h1>
        <p className="mt-1 text-xs text-slate-600 sm:text-sm">
          Verified prices, discounts, and expiry limits come strictly from the deterministic inventory engine. Review and approve copy before sharing via WhatsApp or printing posters.
        </p>
      </div>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-12">
        {/* Left Config Form */}
        <form
          onSubmit={handleGenerate}
          className="no-print min-w-0 space-y-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5 lg:col-span-5"
        >
          <h2 className="text-base font-semibold text-emerald-950">1. Campaign Details</h2>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="promo-store" className="block text-xs font-medium text-slate-700">
                Store Name
              </label>
              <input
                id="promo-store"
                type="text"
                required
                value={storeName}
                onChange={(e) => {
                  setStoreName(e.target.value);
                  setApproved(false);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="promo-locality" className="block text-xs font-medium text-slate-700">
                Neighborhood / Locality
              </label>
              <input
                id="promo-locality"
                type="text"
                required
                value={locality}
                onChange={(e) => {
                  setLocality(e.target.value);
                  setApproved(false);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="promo-lang" className="block text-xs font-medium text-slate-700">
                Language
              </label>
              <select
                id="promo-lang"
                value={language}
                onChange={(e) => {
                  setLanguage(e.target.value as PromoLanguage);
                  setApproved(false);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {PROMO_LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="promo-tone" className="block text-xs font-medium text-slate-700">
                Tone
              </label>
              <select
                id="promo-tone"
                value={tone}
                onChange={(e) => {
                  setTone(e.target.value as PromoTone);
                  setApproved(false);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {PROMO_TONES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="promo-valid" className="block text-xs font-medium text-slate-700">
                Offer Valid Until (Max: {maxAllowedValidUntil})
              </label>
              <input
                id="promo-valid"
                type="date"
                min={today}
                max={maxAllowedValidUntil}
                value={offerValidUntil}
                onChange={(e) => {
                  setOfferValidUntil(e.target.value);
                  setApproved(false);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="promo-contact" className="block text-xs font-medium text-slate-700">
                Store Contact (Optional)
              </label>
              <input
                id="promo-contact"
                type="text"
                value={contactInfo}
                onChange={(e) => {
                  setContactInfo(e.target.value);
                  setApproved(false);
                }}
                placeholder="Visit or reply on WhatsApp"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700">
              2. Select Verified Eligible Products (max 6)
            </span>
            <div className="mt-2 max-h-60 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2">
              {eligibleItems.length === 0 ? (
                <p className="p-3 text-xs text-slate-500">
                  No eligible in-stock products available for promotion.
                </p>
              ) : (
                eligibleItems.map((item) => {
                  const checked = selectedIds.includes(item.product.id);
                  return (
                    <label
                      key={item.product.id}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg p-2 text-xs ${
                        checked ? 'bg-emerald-50 font-semibold text-emerald-950' : 'hover:bg-slate-50'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleProduct(item.product.id)}
                          className="h-4 w-4 rounded border-slate-300 text-emerald-800"
                        />
                        <span>{item.product.name}</span>
                      </span>
                      <span className="shrink-0 text-slate-600">
                        {settings.currencySymbol}{item.discountedPrice} ({item.appliedDiscountPct}% off)
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          {errorMsg && (
            <p role="alert" className="rounded-lg bg-rose-50 p-2.5 text-xs font-semibold text-rose-800">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={loading || selectedRecommendations.length === 0}
            aria-busy={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            {loading ? 'Generating Promotion...' : 'Generate Promotion Content'}
          </button>
        </form>

        {/* Right Preview & Poster */}
        <div className="min-w-0 space-y-6 lg:col-span-7">
          {!draft ? (
            <div className="no-print flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-emerald-900/20 bg-white p-6 text-center sm:min-h-[320px] sm:p-8">
              <Sparkles className="h-8 w-8 text-emerald-700" aria-hidden="true" />
              <h2 className="mt-3 text-base font-semibold text-emerald-950">
                Ready to draft your neighborhood offer
              </h2>
              <p className="mt-1 max-w-md text-xs text-slate-600">
                Select eligible products and click Generate Promotion Content to create editable WhatsApp messages, WhatsApp Status copy, and a printable counter poster in 5 languages.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="no-print space-y-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-emerald-950">
                    3. Review &amp; Edit Before Sharing
                  </h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      source === 'gemini'
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-amber-100 text-amber-950'
                    }`}
                  >
                    {source === 'gemini' ? 'Generated via Gemini AI' : 'Verified Template Fallback'}
                  </span>
                </div>

                {notice && (
                  <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{notice}</span>
                  </p>
                )}

                <div className="space-y-3">
                  <div>
                    <label htmlFor="edit-headline" className="block text-xs font-medium text-slate-700">
                      Headline
                    </label>
                    <input
                      id="edit-headline"
                      type="text"
                      value={draft.headline}
                      onChange={(e) => updateDraftField('headline', e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium"
                    />
                  </div>

                  <div>
                    <label htmlFor="edit-status" className="block text-xs font-medium text-slate-700">
                      Short WhatsApp Status Copy
                    </label>
                    <div className="mt-1 flex flex-col gap-2 sm:flex-row">
                      <input
                        id="edit-status"
                        type="text"
                        value={draft.whatsappStatus}
                        onChange={(e) => updateDraftField('whatsappStatus', e.target.value)}
                        className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                      <button
                        type="button"
                        disabled={!approved}
                        onClick={() => handleCopy(draft.whatsappStatus, 'status')}
                        className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                      >
                        {copiedStatus ? 'Copied' : 'Copy Status'}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="edit-wa" className="block text-xs font-medium text-slate-700">
                      WhatsApp Promotional Message
                    </label>
                    <textarea
                      id="edit-wa"
                      rows={6}
                      value={draft.whatsappMessage}
                      onChange={(e) => updateDraftField('whatsappMessage', e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm"
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="edit-ptitle" className="block text-xs font-medium text-slate-700">
                        Poster Headline
                      </label>
                      <input
                        id="edit-ptitle"
                        type="text"
                        value={draft.posterTitle}
                        onChange={(e) => updateDraftField('posterTitle', e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>

                    <div>
                      <label htmlFor="edit-cta" className="block text-xs font-medium text-slate-700">
                        Call to Action
                      </label>
                      <input
                        id="edit-cta"
                        type="text"
                        value={draft.callToAction}
                        onChange={(e) => updateDraftField('callToAction', e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="edit-pbody" className="block text-xs font-medium text-slate-700">
                      Poster Offer Details
                    </label>
                    <textarea
                      id="edit-pbody"
                      rows={4}
                      value={draft.posterBody}
                      onChange={(e) => updateDraftField('posterBody', e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 rounded-xl bg-[#f5f2eb] p-3 text-xs font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={approved}
                    onChange={(e) => setApproved(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-emerald-800"
                  />
                  I have reviewed all prices, discounts, and expiry dates and approve this message for sharing.
                </label>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!approved}
                    onClick={() => handleCopy(draft.whatsappMessage, 'message')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {copiedMsg ? <Check className="h-4 w-4 text-emerald-700" /> : <Copy className="h-4 w-4" />}
                    {copiedMsg ? 'Copied' : 'Copy Message'}
                  </button>

                  {approved ? (
                    <a
                      href={buildWhatsAppShareUrl(draft.whatsappMessage)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
                    >
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                      Share on WhatsApp
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-xl bg-emerald-800/40 px-3.5 py-2 text-xs font-semibold text-white"
                    >
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                      Approve to Share on WhatsApp
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleSaveCampaign}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-800/30 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                  >
                    <Save className="h-4 w-4" aria-hidden="true" />
                    Save to History
                  </button>
                </div>
              </div>

              <PosterPreview
                storeName={storeName}
                locality={locality}
                posterTitle={draft.posterTitle}
                posterBody={draft.posterBody}
                callToAction={draft.callToAction}
                offerValidUntil={offerValidUntil}
                contactInfo={contactInfo}
                onAnnounce={onAnnounce}
              />
            </div>
          )}

          {campaigns.length > 0 && (
            <section
              aria-labelledby="history-heading"
              className="no-print rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs"
            >
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                <h3 id="history-heading" className="text-sm font-semibold text-emerald-950">
                  Saved Campaign History ({campaigns.length})
                </h3>
              </div>
                <ul className="mt-3 divide-y divide-slate-100">
                {campaigns.slice(0, 5).map((cmp) => (
                  <li key={cmp.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-900">{cmp.headline}</p>
                      <p className="text-slate-500">
                        {cmp.language} • Valid until {cmp.offerValidUntil} • {cmp.productNames.join(', ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDraft({
                          headline: cmp.headline,
                          whatsappMessage: cmp.whatsappMessage,
                          whatsappStatus: cmp.whatsappStatus || cmp.headline,
                          posterTitle: cmp.posterTitle,
                          posterBody: cmp.posterBody,
                          callToAction: cmp.callToAction,
                        });
                        setSource(cmp.source);
                        setOfferValidUntil(cmp.offerValidUntil);
                        setApproved(false);
                      }}
                      className="shrink-0 rounded-lg border border-slate-300 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Load
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
