import { Download, Printer } from 'lucide-react';
import { generatePosterPngDataUrl } from '../../services/posterGenerator';

interface PosterPreviewProps {
  storeName: string;
  locality: string;
  posterTitle: string;
  posterBody: string;
  callToAction: string;
  offerValidUntil: string;
  contactInfo: string;
  onAnnounce: (message: string) => void;
}

export function PosterPreview({
  storeName,
  locality,
  posterTitle,
  posterBody,
  callToAction,
  offerValidUntil,
  contactInfo,
  onAnnounce,
}: PosterPreviewProps) {
  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPng = () => {
    const dataUrl = generatePosterPngDataUrl({
      storeName,
      locality,
      posterTitle,
      posterBody,
      callToAction,
      offerValidUntil,
      contactInfo,
    });
    if (!dataUrl) {
      onAnnounce('Unable to generate PNG image in this browser environment.');
      return;
    }
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `vyapnexa-poster-${offerValidUntil}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onAnnounce('Downloaded promotional poster as PNG.');
  };

  return (
    <div className="space-y-3">
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-emerald-950">In-Store & Status Poster Preview</h3>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download PNG
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-900"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Print Poster
          </button>
        </div>
      </div>

      <article className="print-only-poster max-w-full rounded-2xl border-4 border-[#064e3b] bg-[#faf8f4] shadow-sm">
        <div className="rounded-t-[12px] bg-[#064e3b] px-4 py-4 text-white sm:px-6 sm:py-5">
          <p className="break-words text-xs font-semibold uppercase tracking-widest text-emerald-200">
            {locality}
          </p>
          <h4 className="mt-1 break-words text-xl font-bold tracking-tight sm:text-2xl">{storeName}</h4>
        </div>
        <div className="min-w-0 space-y-4 p-4 sm:p-6">
          <h5 className="break-words text-xl font-bold text-emerald-950">{posterTitle}</h5>
          <div className="whitespace-pre-line break-words border-t border-emerald-900/15 pt-4 text-sm font-medium leading-relaxed text-slate-800">
            {posterBody}
          </div>
          <div className="rounded-xl border border-emerald-700/30 bg-emerald-50 p-4">
            <p className="break-words text-sm font-bold text-emerald-950">{callToAction}</p>
            <p className="mt-1 break-words text-xs font-medium text-emerald-800">
              Valid until {offerValidUntil}
              {contactInfo ? ` • ${contactInfo}` : ''}
            </p>
          </div>
        </div>
      </article>
    </div>
  );
}
