import { X } from 'lucide-react';
import type { ExhibitInfo } from '../forensics/timeline';

interface ExhibitDrawerProps {
  exhibit: ExhibitInfo | null;
  onClose: () => void;
}

export function ExhibitDrawer({ exhibit, onClose }: ExhibitDrawerProps) {
  if (!exhibit) return null;

  return (
    <aside
      aria-label={`Exhibit details: ${exhibit.title}`}
      className="fixed top-20 right-5 sm:right-8 z-30 w-[min(340px,calc(100vw-2.5rem))] bg-[#090b0e]/92 border border-white/10 p-5 text-[#e6e4de] shadow-2xl"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-telemetry text-[10px] tracking-[0.18em] text-[#a89878] uppercase">
            {exhibit.code}
          </p>
          <h2 className="mt-1 font-editorial text-xl font-medium leading-snug text-[#f2efe8]">
            {exhibit.title}
          </h2>
          <p className="mt-1 text-xs text-[#9198a3]">{exhibit.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close exhibit panel"
          className="shrink-0 p-1 text-[#8b929e] hover:text-white transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <p className="mt-3 font-telemetry text-[11px] text-[#7c8390] border-b border-white/8 pb-3">
        {exhibit.timestamp}
      </p>

      <p className="mt-3.5 text-[13px] leading-relaxed text-[#cfd2d8]">{exhibit.summary}</p>

      <dl className="mt-4 space-y-2 border-t border-white/8 pt-3.5">
        {exhibit.metrics.map((item) => (
          <div key={item.label} className="flex items-baseline justify-between gap-3 text-xs">
            <dt className="text-[#818894]">{item.label}</dt>
            <dd className="font-telemetry text-[#e8e5dd] text-right">{item.value}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}
