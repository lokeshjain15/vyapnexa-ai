import { z } from 'zod';

export const PROMO_LANGUAGES = [
  'English',
  'Hindi',
  'Hinglish',
  'Marathi',
  'Gujarati',
] as const;
export type PromoLanguage = (typeof PROMO_LANGUAGES)[number];

export const PROMO_TONES = [
  'Friendly',
  'Professional',
  'Festive',
  'Urgent',
  'Premium',
] as const;
export type PromoTone = (typeof PROMO_TONES)[number];

export const RESTRICTED_MEDICINE_KEYWORDS = [
  'paracetamol',
  'amoxicillin',
  'azithromycin',
  'ibuprofen',
  'metformin',
  'insulin',
  'antibiotic',
  'prescription',
  'rx ',
] as const;

export function isRestrictedMedicineName(name: string): boolean {
  const lower = name.toLowerCase();
  return RESTRICTED_MEDICINE_KEYWORDS.some((kw) => lower.includes(kw));
}

export const promoProductInputSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().trim().min(1).max(120),
  category: z.string().trim().min(1).max(60),
  unit: z.string().trim().min(1).max(20),
  quantity: z.number().finite().positive('Zero-stock products cannot be promoted'),
  originalPrice: z.number().finite().positive(),
  discountPercent: z.number().finite().min(0).max(90),
  discountedPrice: z.number().finite().positive(),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  reasonTag: z.string().trim().min(1).max(60),
  isPrescription: z.boolean().optional().default(false),
});

export const generatePromoRequestSchema = z
  .object({
    storeName: z.string().trim().min(2).max(80),
    locality: z.string().trim().min(2).max(80),
    language: z.enum(PROMO_LANGUAGES),
    tone: z.enum(PROMO_TONES),
    offerValidUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    contactInfo: z.string().trim().max(80).optional().default(''),
    currencySymbol: z.string().trim().min(1).max(4).default('₹'),
    allowOtcPromo: z.boolean().optional().default(false),
    products: z.array(promoProductInputSchema).min(1).max(6),
  })
  .superRefine((data, ctx) => {
    for (let i = 0; i < data.products.length; i += 1) {
      const p = data.products[i]!;
      if (p.isPrescription) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['products', i, 'isPrescription'],
          message: `Prescription medicine "${p.name}" cannot be promoted.`,
        });
      }
      if (
        (p.category === 'Pharmacy & OTC' || isRestrictedMedicineName(p.name)) &&
        !data.allowOtcPromo
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['products', i, 'category'],
          message: `Medicine/OTC item "${p.name}" is blocked from promotions by safety policy.`,
        });
      }
      if (p.expiryDate && data.offerValidUntil > p.expiryDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['offerValidUntil'],
          message: `Offer validity (${data.offerValidUntil}) cannot exceed expiry date (${p.expiryDate}) of "${p.name}".`,
        });
      }
    }
  });

export type PromoProductInput = z.infer<typeof promoProductInputSchema>;
export type GeneratePromoRequest = z.infer<typeof generatePromoRequestSchema>;

export const generatedPromoContentSchema = z.object({
  headline: z.string().trim().min(4).max(120),
  whatsappMessage: z.string().trim().min(15).max(1400),
  whatsappStatus: z.string().trim().min(8).max(240),
  posterTitle: z.string().trim().min(4).max(90),
  posterBody: z.string().trim().min(10).max(500),
  callToAction: z.string().trim().min(4).max(120),
});

export type GeneratedPromoContent = z.infer<typeof generatedPromoContentSchema>;

export interface GeneratePromoResponse {
  source: 'gemini' | 'template-fallback';
  model?: string;
  notice?: string;
  content: GeneratedPromoContent;
}
