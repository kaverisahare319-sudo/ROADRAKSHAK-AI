// Dev-only mock responses used ONLY when VITE_USE_MOCK=true.
const now = Date.now();
const DAY = 86400000;

export const MOCK_REPORTS = [
  {
    reportId: 'RR-MOCK-101',
    clusterId: 'CL-MOCK-101',
    area: 'Sitabuldi',
    status: 'Verified',
    trafficFlow: 'High',
    reportCount: 4,
    location: { type: 'Point', coordinates: [79.0882, 21.1458] },
    imageUrl: '',
    thumbnailUrl: '',
    description: 'Dev mock hazard: deep pothole near Metro junction.',
    detection: {
      defectType: 'Pothole',
      severity: 'High',
      confidence: 0.92,
      engine: 'simulated',
      modelVersion: 'mock-dev',
      inferenceMs: 12,
      breakdown: {
        Pothole: 0.72,
        'Longitudinal Crack': 0.1,
        'Alligator/Transverse Crack': 0.11,
        'Surface Deterioration': 0.07,
      },
      detections: [],
    },
    urgency: {
      score: 100,
      rainFlag: true,
      components: { base: 100, cluster: 15, daysOpen: 6, rainBonus: 10 },
      breakdown: 'Base 100 + 15 (4 reports) + 6 (6 days open) + 10 (rain) = 100',
    },
    urgencyScore: 100,
    urgencyBreakdown: 'Base 100 + 15 (4 reports) + 6 (6 days open) + 10 (rain) = 100',
    createdAt: new Date(now - 6 * DAY).toISOString(),
  },
  {
    reportId: 'RR-MOCK-102',
    clusterId: 'CL-MOCK-102',
    area: 'Dharampeth',
    status: 'Reported',
    trafficFlow: 'Medium',
    reportCount: 2,
    location: { type: 'Point', coordinates: [79.0615, 21.1421] },
    imageUrl: '',
    thumbnailUrl: '',
    description: 'Dev mock hazard: longitudinal seam crack.',
    detection: {
      defectType: 'Longitudinal Crack',
      severity: 'Medium',
      confidence: 0.84,
      engine: 'simulated',
      modelVersion: 'mock-dev',
      inferenceMs: 10,
      breakdown: {
        Pothole: 0.12,
        'Longitudinal Crack': 0.65,
        'Alligator/Transverse Crack': 0.14,
        'Surface Deterioration': 0.09,
      },
      detections: [],
    },
    urgency: {
      score: 77,
      rainFlag: false,
      components: { base: 67, cluster: 5, daysOpen: 5, rainBonus: 0 },
      breakdown: 'Base 67 + 5 (2 reports) + 5 (5 days open) + 0 (no rain) = 77',
    },
    urgencyScore: 77,
    urgencyBreakdown: 'Base 67 + 5 (2 reports) + 5 (5 days open) + 0 (no rain) = 77',
    createdAt: new Date(now - 5 * DAY).toISOString(),
  },
];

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
