/**
 * Centralized configuration for the Living Urgency Score, 20 m clustering,
 * hazard aging, rain escalation, and Tier 2 hotspot grid sizing.
 * Nothing in urgency or clustering services is hard-coded.
 */
export const urgencyConfig = {
  severityWeights: {
    Low: 1,
    Medium: 2,
    High: 3,
  },
  trafficWeights: {
    Low: 1,
    Medium: 2,
    High: 3,
  },
  formulaWeights: {
    severity: 0.6,
    traffic: 0.4,
    maxScale: 3,
    percentScale: 100,
  },
  cluster: {
    radiusMeters: 20,
    bonusPerExtraReport: 5,
  },
  aging: {
    pointsPerDay: 1,
    msPerDay: 24 * 60 * 60 * 1000,
  },
  weather: {
    rainBonus: 10,
    precipitationMmThreshold: 0.2,
    probabilityPctThreshold: 40,
  },
  scoreBounds: {
    min: 0,
    max: 100,
  },
  thresholds: {
    highUrgencyAlert: 75,
    mediumUrgency: 50,
  },
  hotspot: {
    gridSizeMeters: 200,
  },
  defectTypes: [
    'Pothole',
    'Longitudinal Crack',
    'Alligator/Transverse Crack',
    'Surface Deterioration',
  ],
  statuses: ['Reported', 'Verified', 'Scheduled', 'Fixed'],
  trafficFlows: ['Low', 'Medium', 'High'],
  sources: ['upload', 'webcam-capture', 'live-stream', 'video'],
};
