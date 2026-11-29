import {
  generatedPromoContentSchema,
  generatePromoRequestSchema,
  type GeneratePromoRequest,
  type GeneratePromoResponse,
} from '../shared/promoSchema';

const CLIENT_TIMEOUT_MS = 24_000;

/**
 * Generates deterministic, verified template copy in English, Hindi, Hinglish, Marathi, or Gujarati
 * when the Gemini API is unavailable or unconfigured. Never labeled as AI-generated.
 */
export function buildTemplateFallbackPromo(
  input: GeneratePromoRequest,
  notice: string,
): GeneratePromoResponse {
  const c = input.currencySymbol;
  const first = input.products[0]!;
  const contactLine = input.contactInfo ? `\n${input.contactInfo}` : '';

  const itemLinesEn = input.products
    .map(
      (p) =>
        `• ${p.name}: ${c}${p.discountedPrice} (was ${c}${p.originalPrice}, ${p.discountPercent}% OFF) — ${p.quantity} ${p.unit} left`,
    )
    .join('\n');

  const itemLinesHi = input.products
    .map(
      (p) =>
        `• ${p.name}: ${c}${p.discountedPrice} (पहले ${c}${p.originalPrice}, ${p.discountPercent}% छूट) — ${p.quantity} ${p.unit} उपलब्ध`,
    )
    .join('\n');

  const itemLinesMr = input.products
    .map(
      (p) =>
        `• ${p.name}: ${c}${p.discountedPrice} (पूर्वी ${c}${p.originalPrice}, ${p.discountPercent}% सवलत) — ${p.quantity} ${p.unit} शिल्लक`,
    )
    .join('\n');

  const itemLinesGu = input.products
    .map(
      (p) =>
        `• ${p.name}: ${c}${p.discountedPrice} (પહેલા ${c}${p.originalPrice}, ${p.discountPercent}% બચત) — ${p.quantity} ${p.unit} ઉપલબ્ધ`,
    )
    .join('\n');

  if (input.language === 'Hindi') {
    return {
      source: 'template-fallback',
      notice,
      content: {
        headline: `${input.storeName} (${input.locality}) — ताज़ा स्थानीय बचत ऑफर`,
        whatsappMessage: `नमस्ते ${input.locality} के ग्राहकों!\n${input.storeName} में आज के चुनिंदा ऑफर:\n${itemLinesHi}\n\nऑफर मान्य: ${input.offerValidUntil} तक${contactLine}\nकृपया दुकान पर आएं या मैसेज द्वारा ऑर्डर बुक करें।`,
        whatsappStatus: `${input.storeName}: ${first.name} अब ${c}${first.discountedPrice} (${first.discountPercent}% छूट)! ${input.offerValidUntil} तक मान्य।`,
        posterTitle: `${input.storeName} — विशेष बचत`,
        posterBody: `${input.locality} में सीमित समय के ताज़ा दाम:\n${itemLinesHi}\nमान्य तिथि: ${input.offerValidUntil}`,
        callToAction: `आज ही ${input.storeName} पर पधारें (${input.offerValidUntil} तक)।`,
      },
    };
  }

  if (input.language === 'Hinglish') {
    return {
      source: 'template-fallback',
      notice,
      content: {
        headline: `${input.storeName} (${input.locality}) — Aaj Ki Fresh Local Bachat`,
        whatsappMessage: `Namaste ${input.locality} neighbors!\n${input.storeName} par aaj ke verified offers:\n${itemLinesEn}\n\nOffer valid till ${input.offerValidUntil}.${contactLine}\nStore par visit karein ya WhatsApp par apna order reserve karein!`,
        whatsappStatus: `${input.storeName} Special: ${first.name} sirf ${c}${first.discountedPrice} mein (${first.discountPercent}% OFF) — ${input.offerValidUntil} tak!`,
        posterTitle: `${input.storeName} — Local Saver Deal`,
        posterBody: `${input.locality} ke liye fresh offers:\n${itemLinesEn}\nValid till: ${input.offerValidUntil}`,
        callToAction: `Aaj hi ${input.storeName} visit karein (${input.offerValidUntil} tak)!`,
      },
    };
  }

  if (input.language === 'Marathi') {
    return {
      source: 'template-fallback',
      notice,
      content: {
        headline: `${input.storeName} (${input.locality}) — स्थानिक बचत ऑफर`,
        whatsappMessage: `नमस्कार ${input.locality} मधील ग्राहकांनो!\n${input.storeName} येथे आजचे खास दर:\n${itemLinesMr}\n\nऑफर वैध: ${input.offerValidUntil} पर्यंत${contactLine}\nआजच दुकानाला भेट द्या किंवा संदेश पाठवून ऑर्डर नोंदवा.`,
        whatsappStatus: `${input.storeName}: ${first.name} फक्त ${c}${first.discountedPrice} (${first.discountPercent}% सवलत)! ${input.offerValidUntil} पर्यंत.`,
        posterTitle: `${input.storeName} — खास सवलत`,
        posterBody: `${input.locality} मधील ग्राहकांसाठी निवडक वस्तूंवर सवलत:\n${itemLinesMr}\nवैधता: ${input.offerValidUntil}`,
        callToAction: `आजच ${input.storeName} ला भेट द्या (${input.offerValidUntil} पर्यंत).`,
      },
    };
  }

  if (input.language === 'Gujarati') {
    return {
      source: 'template-fallback',
      notice,
      content: {
        headline: `${input.storeName} (${input.locality}) — સ્થાનિક બચત ઓફર`,
        whatsappMessage: `નમસ્તે ${input.locality} ના ગ્રાહકો!\n${input.storeName} માં આજના ખાસ ભાવ:\n${itemLinesGu}\n\nઓફર માન્ય: ${input.offerValidUntil} સુધી${contactLine}\nઆજે જ દુકાનની મુલાકાત લો અથવા મેસેજથી ઓર્ડર બુક કરો.`,
        whatsappStatus: `${input.storeName}: ${first.name} માત્ર ${c}${first.discountedPrice} (${first.discountPercent}% બચત)! ${input.offerValidUntil} સુધી.`,
        posterTitle: `${input.storeName} — ખાસ બચત ઓફર`,
        posterBody: `${input.locality} માટે મર્યાદિત સમયની ઓફર:\n${itemLinesGu}\nમાન્ય તારીખ: ${input.offerValidUntil}`,
        callToAction: `આજે જ ${input.storeName} ની મુલાકાત લો (${input.offerValidUntil} સુધી).`,
      },
    };
  }

  return {
    source: 'template-fallback',
    notice,
    content: {
      headline: `${input.storeName} (${input.locality}) — Neighborhood Savings`,
      whatsappMessage: `Hello ${input.locality} neighbors!\nFresh local savings at ${input.storeName}:\n${itemLinesEn}\n\nOffer valid until ${input.offerValidUntil}.${contactLine}\nReply to reserve your items or visit us in-store today!`,
      whatsappStatus: `${input.storeName}: ${first.name} now ${c}${first.discountedPrice} (${first.discountPercent}% OFF) until ${input.offerValidUntil}!`,
      posterTitle: `${input.storeName} — Neighborhood Special`,
      posterBody: `Verified in-store offers for ${input.locality}:\n${itemLinesEn}\nValid until ${input.offerValidUntil}`,
      callToAction: `Visit ${input.storeName} before ${input.offerValidUntil} to claim this offer.`,
    },
  };
}

export async function requestPromotionCopy(
  rawInput: GeneratePromoRequest,
  fetcher: typeof fetch = fetch,
): Promise<GeneratePromoResponse> {
  const parsed = generatePromoRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? 'Invalid promotion input');
  }
  const validatedInput = parsed.data;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);

  try {
    const response = await fetcher('/api/generate-promo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify(validatedInput),
    });

    if (!response.ok) {
      let reason = `Server returned ${response.status}`;
      try {
        const errBody = (await response.json()) as { error?: string };
        if (errBody.error) reason = errBody.error;
      } catch {
        // ignore JSON parse errors
      }
      return buildTemplateFallbackPromo(
        validatedInput,
        `Template fallback active (${reason}). Using verified inventory facts.`,
      );
    }

    const data = (await response.json()) as {
      source?: string;
      model?: string;
      content?: unknown;
    };

    const parsedContent = generatedPromoContentSchema.safeParse(data.content);
    if (data.source !== 'gemini' || !parsedContent.success) {
      return buildTemplateFallbackPromo(
        validatedInput,
        'Template fallback active (AI response failed schema validation). Using verified inventory facts.',
      );
    }

    return {
      source: 'gemini',
      model: data.model,
      content: parsedContent.data,
    };
  } catch (err) {
    const reason =
      err instanceof Error && err.name === 'AbortError'
        ? 'Request timed out'
        : 'API unavailable';
    return buildTemplateFallbackPromo(
      validatedInput,
      `Template fallback active (${reason}). Using verified inventory facts.`,
    );
  } finally {
    clearTimeout(timeoutId);
  }
}
