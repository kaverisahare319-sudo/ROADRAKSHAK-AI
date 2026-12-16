// Seeded Nagpur demo dataset & stateful offline fallback store.
// Used when VITE_USE_MOCK=true or when the backend API server (port 5000) is offline.

const DAY_MS = 86400000;
const SEVERITY_WEIGHT = { Low: 1, Medium: 2, High: 3 };
const TRAFFIC_WEIGHT = { Low: 1, Medium: 2, High: 3 };
const DEFECT_TYPES = [
  'Pothole',
  'Longitudinal Crack',
  'Alligator/Transverse Crack',
  'Surface Deterioration',
];
const STATUSES = ['Reported', 'Verified', 'Scheduled', 'Fixed'];

function makeRoadSvgDataUrl(reportId, defectType, severity, area) {
  const accent = severity === 'High' ? '#ef4444' : severity === 'Medium' ? '#f59e0b' : '#22c55e';
  const shape =
    defectType === 'Pothole'
      ? `<ellipse cx="320" cy="270" rx="115" ry="62" fill="#1e293b" stroke="${accent}" stroke-width="5"/><ellipse cx="315" cy="268" rx="82" ry="40" fill="#0f172a"/>`
      : defectType === 'Longitudinal Crack'
      ? `<path d="M315 110 L305 180 L328 245 L310 330 L325 415" stroke="#0f172a" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M315 110 L305 180 L328 245 L310 330 L325 415" stroke="${accent}" stroke-width="3" stroke-dasharray="10 6" fill="none"/>`
      : defectType === 'Alligator/Transverse Crack'
      ? `<path d="M180 250 L260 235 L330 265 L440 245 M250 185 L275 290 L240 360 M335 190 L315 280 L365 350" stroke="#0f172a" stroke-width="7" fill="none"/><path d="M180 250 L260 235 L330 265 L440 245" stroke="${accent}" stroke-width="2.5" fill="none"/>`
      : `<rect x="175" y="195" width="290" height="145" rx="18" fill="#1e293b" opacity="0.75" stroke="${accent}" stroke-width="4" stroke-dasharray="12 6"/><circle cx="240" cy="255" r="14" fill="#0f172a"/><circle cx="310" cy="285" r="18" fill="#0f172a"/><circle cx="385" cy="245" r="12" fill="#0f172a"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480"><rect width="640" height="120" fill="#1e293b"/><rect y="120" width="640" height="360" fill="#475569"/><polygon points="110,120 530,120 640,480 0,480" fill="#334155"/><line x1="320" y1="135" x2="320" y2="465" stroke="#e2e8f0" stroke-width="6" stroke-dasharray="28 22" opacity="0.65"/>${shape}<rect x="18" y="18" width="604" height="54" rx="10" fill="#0f172a" fill-opacity="0.82"/><text x="34" y="42" fill="#f8fafc" font-family="Arial, sans-serif" font-size="16" font-weight="bold">${reportId} · ${defectType} (${severity})</text><text x="34" y="61" fill="#94a3b8" font-family="Arial, sans-serif" font-size="12">Nagpur Sample · ${area}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function buildBreakdown(defectType, confidence) {
  const remaining = Math.max(0.04, 1 - confidence);
  const others = DEFECT_TYPES.filter((d) => d !== defectType);
  const share = Number((remaining / others.length).toFixed(3));
  const out = {};
  DEFECT_TYPES.forEach((d) => {
    out[d] = d === defectType ? Number(confidence.toFixed(3)) : share;
  });
  return out;
}

export function computeDemoUrgency({ severity, trafficFlow, reportCount, createdAt, rainFlag, now = Date.now() }) {
  const sevW = SEVERITY_WEIGHT[severity] || 2;
  const trafW = TRAFFIC_WEIGHT[trafficFlow] || 2;
  const base = Math.round(((sevW * 0.6 + trafW * 0.4) / 3) * 100);
  const cluster = Math.max(0, (reportCount || 1) - 1) * 5;
  const daysOpen = Math.max(0, Math.floor((now - new Date(createdAt).getTime()) / DAY_MS));
  const rainBonus = rainFlag ? 10 : 0;
  const score = Math.min(100, base + cluster + daysOpen + rainBonus);
  const breakdown = `Base ${base} + ${cluster} (${reportCount || 1} ${(reportCount || 1) === 1 ? 'report' : 'reports'}) + ${daysOpen} (${daysOpen} ${daysOpen === 1 ? 'day' : 'days'} open) + ${rainBonus} (${rainFlag ? 'rain' : 'no rain'}) = ${score}`;
  return { score, breakdown, components: { base, cluster, daysOpen, rainBonus }, rainFlag: Boolean(rainFlag) };
}

const SEED_ITEMS = [
  {
    reportId: 'RR-NGP-1001',
    clusterId: 'CL-NGP-1001',
    area: 'Sitabuldi',
    lat: 21.1458,
    lng: 79.0882,
    defectType: 'Pothole',
    severity: 'High',
    trafficFlow: 'High',
    status: 'Verified',
    reportCount: 4,
    daysAgo: 6,
    rainFlag: true,
    confidence: 0.93,
    description: 'Deep water-logged pothole near Sitabuldi Metro intersection.',
  },
  {
    reportId: 'RR-NGP-1002',
    clusterId: 'CL-NGP-1002',
    area: 'Dharampeth',
    lat: 21.1421,
    lng: 79.0615,
    defectType: 'Alligator/Transverse Crack',
    severity: 'Medium',
    trafficFlow: 'High',
    status: 'Reported',
    reportCount: 3,
    daysAgo: 9,
    rainFlag: false,
    confidence: 0.87,
    description: 'Fatigue alligator cracking across West High Court Road.',
  },
  {
    reportId: 'RR-NGP-1003',
    clusterId: 'CL-NGP-1003',
    area: 'Wardha Road',
    lat: 21.1145,
    lng: 79.0711,
    defectType: 'Pothole',
    severity: 'High',
    trafficFlow: 'High',
    status: 'Scheduled',
    reportCount: 2,
    daysAgo: 4,
    rainFlag: false,
    confidence: 0.91,
    description: 'Severe wheel-trap pothole approaching Ajni Square flyover.',
  },
  {
    reportId: 'RR-NGP-1004',
    clusterId: 'CL-NGP-1004',
    area: 'Sadar',
    lat: 21.1612,
    lng: 79.0804,
    defectType: 'Longitudinal Crack',
    severity: 'Medium',
    trafficFlow: 'Medium',
    status: 'Reported',
    reportCount: 1,
    daysAgo: 12,
    rainFlag: false,
    confidence: 0.82,
    description: 'Longitudinal seam crack along Residency Road lane divider.',
  },
  {
    reportId: 'RR-NGP-1005',
    clusterId: 'CL-NGP-1005',
    area: 'Civil Lines',
    lat: 21.1536,
    lng: 79.0702,
    defectType: 'Surface Deterioration',
    severity: 'Low',
    trafficFlow: 'Medium',
    status: 'Reported',
    reportCount: 1,
    daysAgo: 14,
    rainFlag: false,
    confidence: 0.76,
    description: 'Aggregate raveling near High Court stretch.',
  },
  {
    reportId: 'RR-NGP-1006',
    clusterId: 'CL-NGP-1006',
    area: 'Hingna Road',
    lat: 21.1182,
    lng: 79.0195,
    defectType: 'Pothole',
    severity: 'High',
    trafficFlow: 'Medium',
    status: 'Reported',
    reportCount: 3,
    daysAgo: 5,
    rainFlag: true,
    confidence: 0.89,
    description: 'Clustered pothole reported by industrial corridor commuters.',
  },
  {
    reportId: 'RR-NGP-1007',
    clusterId: 'CL-NGP-1007',
    area: 'Manish Nagar',
    lat: 21.0908,
    lng: 79.0642,
    defectType: 'Alligator/Transverse Crack',
    severity: 'Medium',
    trafficFlow: 'Low',
    status: 'Verified',
    reportCount: 2,
    daysAgo: 7,
    rainFlag: false,
    confidence: 0.84,
    description: 'Transverse thermal crack near railway underpass.',
  },
  {
    reportId: 'RR-NGP-1008',
    clusterId: 'CL-NGP-1008',
    area: 'Ambazari',
    lat: 21.1294,
    lng: 79.0448,
    defectType: 'Surface Deterioration',
    severity: 'Medium',
    trafficFlow: 'High',
    status: 'Reported',
    reportCount: 1,
    daysAgo: 3,
    rainFlag: false,
    confidence: 0.79,
    description: 'Worn asphalt stripping near Ambazari T-Point.',
  },
  {
    reportId: 'RR-NGP-1009',
    clusterId: 'CL-NGP-1009',
    area: 'Central Avenue',
    lat: 21.1499,
    lng: 79.1045,
    defectType: 'Longitudinal Crack',
    severity: 'Low',
    trafficFlow: 'High',
    status: 'Reported',
    reportCount: 1,
    daysAgo: 1,
    rainFlag: false,
    confidence: 0.81,
    description: 'Early crack forming near Agrasen Square.',
  },
  {
    reportId: 'RR-NGP-1010',
    clusterId: 'CL-NGP-1010',
    area: 'MIHAN',
    lat: 21.0642,
    lng: 79.0518,
    defectType: 'Pothole',
    severity: 'Medium',
    trafficFlow: 'Medium',
    status: 'Fixed',
    reportCount: 2,
    daysAgo: 11,
    rainFlag: false,
    confidence: 0.88,
    description: 'Patched pothole near MIHAN cargo approach road.',
  },
];

const now = Date.now();

export const demoReports = SEED_ITEMS.map((item) => {
  const createdAt = new Date(now - item.daysAgo * DAY_MS).toISOString();
  const imgUrl = makeRoadSvgDataUrl(item.reportId, item.defectType, item.severity, item.area);
  const urgency = computeDemoUrgency({
    severity: item.severity,
    trafficFlow: item.trafficFlow,
    reportCount: item.reportCount,
    createdAt,
    rainFlag: item.rainFlag,
    now,
  });

  return {
    reportId: item.reportId,
    clusterId: item.clusterId,
    area: item.area,
    status: item.status,
    trafficFlow: item.trafficFlow,
    reportCount: item.reportCount,
    location: { type: 'Point', coordinates: [item.lng, item.lat] },
    imageUrl: imgUrl,
    thumbnailUrl: imgUrl,
    description: item.description,
    detection: {
      defectType: item.defectType,
      severity: item.severity,
      confidence: item.confidence,
      engine: 'simulated',
      modelVersion: 'roadrakshak-yolov8s-rdd2022-v1-simulated',
      inferenceMs: 14,
      breakdown: buildBreakdown(item.defectType, item.confidence),
      detections: [
        {
          class: item.defectType,
          bbox: [70, 90, 230, 195],
          confidence: item.confidence,
          severity: item.severity,
        },
      ],
    },
    urgency,
    urgencyScore: urgency.score,
    urgencyBreakdown: urgency.breakdown,
    createdAt,
    updatedAt: createdAt,
  };
});

export const MOCK_REPORTS = demoReports;

export const demoHistory = new Map(
  demoReports.map((r) => [
    r.reportId,
    [
      {
        _id: `${r.reportId}-h1`,
        status: 'Reported',
        timestamp: r.createdAt,
        note: 'Initial citizen hazard submission',
      },
      ...(r.status !== 'Reported'
        ? [
            {
              _id: `${r.reportId}-h2`,
              status: r.status,
              timestamp: r.updatedAt,
              note: `Updated to ${r.status}`,
            },
          ]
        : []),
    ],
  ])
);

export const demoState = {
  rainOverride: false,
};

export function enrichDemoReport(r, overrideRain) {
  const rainFlag = typeof overrideRain === 'boolean' ? overrideRain : demoState.rainOverride || r.urgency?.rainFlag;
  const urgency = computeDemoUrgency({
    severity: r.detection?.severity,
    trafficFlow: r.trafficFlow,
    reportCount: r.reportCount,
    createdAt: r.createdAt,
    rainFlag: r.status === 'Fixed' ? r.urgency?.rainFlag : rainFlag,
  });
  return {
    ...r,
    urgency,
    urgencyScore: urgency.score,
    urgencyBreakdown: urgency.breakdown,
  };
}

export function buildDemoStats() {
  const damageDistribution = Object.fromEntries(DEFECT_TYPES.map((t) => [t, 0]));
  const statusCounts = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  const severityDistribution = { Low: 0, Medium: 0, High: 0 };
  const areaMap = new Map();

  let openReports = 0;
  let fixedReports = 0;
  let highPriorityCount = 0;
  let totalComplaintSubmissions = 0;

  for (const raw of demoReports) {
    const r = enrichDemoReport(raw);
    const defect = r.detection?.defectType;
    const sev = r.detection?.severity;
    const status = r.status;
    const area = r.area || 'Unknown';

    totalComplaintSubmissions += r.reportCount || 1;
    if (defect && damageDistribution[defect] !== undefined) damageDistribution[defect] += 1;
    if (sev && severityDistribution[sev] !== undefined) severityDistribution[sev] += 1;
    if (status && statusCounts[status] !== undefined) statusCounts[status] += 1;

    const isFixed = status === 'Fixed';
    if (isFixed) {
      fixedReports += 1;
    } else {
      openReports += 1;
      if (r.urgencyScore >= 75) highPriorityCount += 1;
    }

    if (!areaMap.has(area)) {
      areaMap.set(area, { area, count: 0, openCount: 0, totalUrgency: 0 });
    }
    const entry = areaMap.get(area);
    entry.count += 1;
    if (!isFixed) {
      entry.openCount += 1;
      entry.totalUrgency += r.urgencyScore;
    }
  }

  const reportsPerArea = Array.from(areaMap.values())
    .map((a) => ({
      area: a.area,
      count: a.count,
      openCount: a.openCount,
      avgOpenUrgency: a.openCount > 0 ? Math.round(a.totalUrgency / a.openCount) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  return {
    totalReports: demoReports.length,
    openReports,
    fixedReports,
    totalComplaintSubmissions,
    highPriorityCount,
    damageDistribution,
    severityDistribution,
    statusCounts,
    reportsPerArea,
  };
}

export function buildDemoHotspots({ minReports = 2, limit = 20 } = {}) {
  const enriched = demoReports.map((r) => enrichDemoReport(r));
  const hotspots = enriched
    .filter((r) => r.reportCount >= minReports)
    .sort((a, b) => b.urgencyScore - a.urgencyScore)
    .slice(0, limit)
    .map((r) => ({
      cellId: r.clusterId,
      areas: [r.area],
      center: {
        lat: r.location.coordinates[1],
        lng: r.location.coordinates[0],
      },
      totalSubmissions: r.reportCount,
      maxUrgencyScore: r.urgencyScore,
      dominantDefectType: r.detection.defectType,
    }));

  return {
    count: hotspots.length,
    gridSizeMeters: 200,
    hotspots,
  };
}

export function mockDetectResponse() {
  return {
    dropped: false,
    sessionId: 'mock-session',
    cameraId: 'mock-cam',
    detections: [
      {
        class: 'Pothole',
        bbox: [70, 90, 230, 195],
        confidence: 0.88,
        severity: 'High',
      },
    ],
    defectType: 'Pothole',
    severity: 'High',
    breakdown: {
      Pothole: 0.68,
      'Longitudinal Crack': 0.12,
      'Alligator/Transverse Crack': 0.12,
      'Surface Deterioration': 0.08,
    },
    confidence: 0.88,
    engine: 'simulated',
    modelVersion: 'dev-mock',
    inferenceMs: 14,
    frameTimestamp: Date.now(),
  };
}
