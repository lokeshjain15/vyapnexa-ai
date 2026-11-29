export interface PosterExportOptions {
  storeName: string;
  locality: string;
  posterTitle: string;
  posterBody: string;
  callToAction: string;
  offerValidUntil: string;
  contactInfo: string;
}

export function buildWhatsAppShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0]!;
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i]!;
      }
    }
    lines.push(current);
  }

  return lines;
}

/**
 * Generates a crisp, zero-dependency PNG poster using HTML5 Canvas
 * for lightweight download and WhatsApp status / counter display printing.
 */
export function generatePosterPngDataUrl(options: PosterExportOptions): string | null {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1120;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Warm neutral background
  ctx.fillStyle = '#faf8f4';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Outer emerald frame
  ctx.strokeStyle = '#065f46';
  ctx.lineWidth = 14;
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);

  // Header band
  ctx.fillStyle = '#064e3b';
  ctx.fillRect(31, 31, canvas.width - 62, 190);

  ctx.fillStyle = '#a7f3d0';
  ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
  ctx.fillText(options.locality.toUpperCase(), 70, 90);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px system-ui, -apple-system, sans-serif';
  ctx.fillText(options.storeName.slice(0, 32), 70, 152);

  // Offer title
  ctx.fillStyle = '#065f46';
  ctx.font = 'bold 38px system-ui, -apple-system, sans-serif';
  const titleLines = wrapLines(ctx, options.posterTitle, 760);
  let y = 295;
  for (const line of titleLines.slice(0, 3)) {
    ctx.fillText(line, 70, y);
    y += 48;
  }

  // Divider
  ctx.strokeStyle = '#d1fae5';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(70, y + 10);
  ctx.lineTo(830, y + 10);
  ctx.stroke();

  // Body lines
  y += 65;
  ctx.fillStyle = '#1f2937';
  ctx.font = '600 27px system-ui, -apple-system, sans-serif';
  const bodyLines = wrapLines(ctx, options.posterBody, 760);
  for (const line of bodyLines.slice(0, 13)) {
    ctx.fillText(line, 70, y);
    y += 42;
  }

  // CTA footer box
  ctx.fillStyle = '#ecfdf5';
  ctx.fillRect(64, 875, 772, 155);
  ctx.strokeStyle = '#059669';
  ctx.lineWidth = 3;
  ctx.strokeRect(64, 875, 772, 155);

  ctx.fillStyle = '#064e3b';
  ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
  const ctaLines = wrapLines(ctx, options.callToAction, 720);
  ctx.fillText(ctaLines[0] ?? '', 90, 930);
  if (ctaLines[1]) {
    ctx.fillText(ctaLines[1], 90, 966);
  }

  ctx.fillStyle = '#047857';
  ctx.font = '600 21px system-ui, -apple-system, sans-serif';
  const meta = `Valid until: ${options.offerValidUntil}${options.contactInfo ? `  •  ${options.contactInfo}` : ''}`;
  ctx.fillText(meta.slice(0, 68), 90, 1006);

  return canvas.toDataURL('image/png');
}
