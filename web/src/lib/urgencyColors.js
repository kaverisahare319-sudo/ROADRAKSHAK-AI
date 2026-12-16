export const NAGPUR_CENTER = [21.1458, 79.0882];

export const DEFECT_TYPES = [
  'Pothole',
  'Longitudinal Crack',
  'Alligator/Transverse Crack',
  'Surface Deterioration',
];

export const SEVERITIES = ['Low', 'Medium', 'High'];

export const TRAFFIC_FLOWS = [
  {
    value: 'Low',
    label: 'Low',
    hint: 'Residential lane or light intermittent traffic',
  },
  {
    value: 'Medium',
    label: 'Medium',
    hint: 'Neighborhood connector or steady daytime flow',
  },
  {
    value: 'High',
    label: 'High',
    hint: 'Major arterial road, school zone, or junction',
  },
];

export const STATUSES = ['Reported', 'Verified', 'Scheduled', 'Fixed'];

export function getUrgencyMeta(score) {
  const s = Number(score || 0);
  if (s >= 75) {
    return {
      band: 'Critical',
      hex: '#dc2626',
      badgeClass: 'bg-red-600 text-white dark:bg-red-500',
      softClass:
        'border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200',
      barClass: 'bg-red-600 dark:bg-red-500',
    };
  }
  if (s >= 50) {
    return {
      band: 'Moderate',
      hex: '#d97706',
      badgeClass: 'bg-amber-600 text-white dark:bg-amber-500 dark:text-slate-950',
      softClass:
        'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200',
      barClass: 'bg-amber-500',
    };
  }
  return {
    band: 'Low',
    hex: '#16a34a',
    badgeClass: 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950',
    softClass:
      'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200',
    barClass: 'bg-emerald-600 dark:bg-emerald-500',
  };
}

export function severityBadgeClass(severity) {
  if (severity === 'High') {
    return 'border-red-300 bg-red-100 text-red-900 dark:border-red-800 dark:bg-red-950/70 dark:text-red-200';
  }
  if (severity === 'Medium') {
    return 'border-amber-300 bg-amber-100 text-amber-900 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-200';
  }
  return 'border-emerald-300 bg-emerald-100 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200';
}

export function statusBadgeClass(status) {
  switch (status) {
    case 'Fixed':
      return 'border-emerald-300 bg-emerald-100 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200';
    case 'Scheduled':
      return 'border-blue-300 bg-blue-100 text-blue-900 dark:border-blue-800 dark:bg-blue-950/70 dark:text-blue-200';
    case 'Verified':
      return 'border-purple-300 bg-purple-100 text-purple-900 dark:border-purple-800 dark:bg-purple-950/70 dark:text-purple-200';
    default:
      return 'border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200';
  }
}
