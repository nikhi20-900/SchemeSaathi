import React from 'react';
import { CheckCircle, XCircle, AlertTriangle } from 'lucide-react';
import type { CriterionVerdict, OverallStatus } from '../types';

const VERDICT_CONFIG: Record<CriterionVerdict, { icon: React.ReactNode; classes: string; label: string }> = {
  PASS: {
    icon: <CheckCircle className="w-3.5 h-3.5" />,
    classes: 'bg-green-50 text-green-900 border-green-200',
    label: 'Meets requirement',
  },
  FAIL: {
    icon: <XCircle className="w-3.5 h-3.5" />,
    classes: 'bg-red-50 text-red-800 border-red-200',
    label: 'Does not meet',
  },
  NEEDS_VERIFICATION: {
    icon: <AlertTriangle className="w-3.5 h-3.5" />,
    classes: 'bg-amber-50 text-amber-900 border-amber-200',
    label: 'Check needed',
  },
};

const STATUS_CONFIG: Record<OverallStatus | 'ERROR', { classes: string; label: string; dot: string }> = {
  ELIGIBLE: {
    classes: 'bg-green-50 text-green-900 border-green-200',
    label: 'Possible match',
    dot: 'bg-green-700',
  },
  INELIGIBLE: {
    classes: 'bg-red-50 text-red-800 border-red-200',
    label: 'Does not match',
    dot: 'bg-red-600',
  },
  PARTIALLY_ELIGIBLE: {
    classes: 'bg-amber-50 text-amber-900 border-amber-200',
    label: 'More information needed',
    dot: 'bg-amber-600',
  },
  ERROR: {
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
    label: 'Could not evaluate',
    dot: 'bg-slate-500',
  },
};

interface EligibilityBadgeProps {
  status: CriterionVerdict | OverallStatus | 'ERROR';
  size?: 'sm' | 'md';
}

export const EligibilityBadge: React.FC<EligibilityBadgeProps> = ({ status, size = 'sm' }) => {
  const verdictCfg = VERDICT_CONFIG[status as CriterionVerdict];
  const statusCfg = STATUS_CONFIG[status as OverallStatus | 'ERROR'];

  if (verdictCfg) {
    return (
      <span className={`civic-badge ${verdictCfg.classes} ${size === 'md' ? 'px-3 py-1.5 text-sm' : ''}`}>
        {verdictCfg.icon}
        {verdictCfg.label}
      </span>
    );
  }

  if (statusCfg) {
    return (
      <span className={`civic-badge ${statusCfg.classes} ${size === 'md' ? 'px-3 py-1.5 text-sm' : ''}`}>
        <span className={`w-2 h-2 rounded-full ${statusCfg.dot}`} />
        {statusCfg.label}
      </span>
    );
  }

  return <span className="civic-badge bg-gray-100 text-gray-600 border-gray-200">{status}</span>;
};
