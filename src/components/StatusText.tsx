import { VESSEL_STATUS_META, VesselStatus } from '../types';

/**
 * Semantic status readout pairing color + explicit text label (no static pill capsules).
 */
export function StatusText({ status }: { status: VesselStatus }) {
  const meta = VESSEL_STATUS_META[status] ?? VESSEL_STATUS_META.normal;
  return (
    <span className={`inline-flex items-center gap-2 text-xs font-medium whitespace-nowrap ${meta.textClass}`}>
      <span className={`h-2 w-2 rounded-xs shrink-0 ${meta.dotClass}`} aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}

export function SeverityText({ severity }: { severity: 'low' | 'medium' | 'high' | 'critical' }) {
  const map = {
    low: { label: 'Low', cls: 'text-slate-400', dot: 'bg-slate-400' },
    medium: { label: 'Medium', cls: 'text-amber-400', dot: 'bg-amber-400' },
    high: { label: 'High', cls: 'text-red-400', dot: 'bg-red-400' },
    critical: { label: 'Critical', cls: 'text-blue-400', dot: 'bg-blue-400' },
  };
  const item = map[severity] ?? map.medium;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${item.cls}`}>
      <span className={`h-1.5 w-1.5 rounded-xs shrink-0 ${item.dot}`} aria-hidden="true" />
      <span>{item.label}</span>
    </span>
  );
}
