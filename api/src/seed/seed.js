import fs from 'fs/promises';
import path from 'path';
import bcrypt from 'bcryptjs';
import sharp from 'sharp';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { CameraSession } from '../models/CameraSession.js';
import { Notification } from '../models/Notification.js';
import { Report } from '../models/Report.js';
import { StatusHistory } from '../models/StatusHistory.js';
import { User } from '../models/User.js';
import { computeLivingUrgency } from '../services/urgency.service.js';
import { computeHotspotCell } from '../utils/geo.js';

const NAGPUR_SEED_REPORTS = [
  {
    reportId: 'RR-NGP-1001',
    clusterId: 'CL-NGP-1001',
    area: 'Sitabuldi',
    lat: 21.1458,
    lng: 79.0882,
    defectType: 'Pothole',
    rawDefectType: 'Pothole',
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
    rawDefectType: 'Alligator Crack',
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
    rawDefectType: 'Pothole',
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
    rawDefectType: 'Longitudinal Crack',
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
    rawDefectType: 'Surface Deterioration',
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
    rawDefectType: 'Pothole',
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
    rawDefectType: 'Transverse Crack',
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
    rawDefectType: 'Surface Deterioration',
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
    rawDefectType: 'Longitudinal Crack',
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
    rawDefectType: 'Pothole',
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

async function generatePlaceholderMedia(reportId, severity, defectType = 'Pothole', area = 'Nagpur') {
  const uploadRoot = path.resolve(env.uploadDir);
  const originalsDir = path.join(uploadRoot, 'originals');
  const thumbsDir = path.join(uploadRoot, 'thumbnails');
  await fs.mkdir(originalsDir, { recursive: true });
  await fs.mkdir(thumbsDir, { recursive: true });

  const accent =
    severity === 'High' ? '#ef4444' : severity === 'Medium' ? '#f59e0b' : '#22c55e';

  const damageShape =
    defectType === 'Pothole'
      ? `<ellipse cx="320" cy="270" rx="115" ry="62" fill="#1e293b" stroke="${accent}" stroke-width="5"/>
         <ellipse cx="315" cy="268" rx="82" ry="40" fill="#0f172a"/>
         <path d="M235 270 Q280 245 340 258 T415 268" stroke="#475569" stroke-width="3" fill="none"/>`
      : defectType === 'Longitudinal Crack'
      ? `<path d="M315 110 L305 180 L328 245 L310 330 L325 415" stroke="#0f172a" stroke-width="9" fill="none" stroke-linecap="round"/>
         <path d="M315 110 L305 180 L328 245 L310 330 L325 415" stroke="${accent}" stroke-width="3" stroke-dasharray="10 6" fill="none"/>`
      : defectType === 'Alligator/Transverse Crack'
      ? `<path d="M180 250 L260 235 L330 265 L440 245 M250 185 L275 290 L240 360 M335 190 L315 280 L365 350" stroke="#0f172a" stroke-width="7" fill="none"/>
         <path d="M180 250 L260 235 L330 265 L440 245" stroke="${accent}" stroke-width="2.5" fill="none"/>`
      : `<rect x="175" y="195" width="290" height="145" rx="18" fill="#1e293b" opacity="0.75" stroke="${accent}" stroke-width="4" stroke-dasharray="12 6"/>
         <circle cx="240" cy="255" r="14" fill="#0f172a"/><circle cx="310" cy="285" r="18" fill="#0f172a"/><circle cx="385" cy="245" r="12" fill="#0f172a"/>`;

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#1e293b"/>
          <stop offset="100%" stop-color="#334155"/>
        </linearGradient>
      </defs>
      <rect width="640" height="120" fill="url(#sky)"/>
      <rect y="120" width="640" height="360" fill="#475569"/>
      <polygon points="110,120 530,120 640,480 0,480" fill="#334155"/>
      <line x1="320" y1="135" x2="320" y2="465" stroke="#e2e8f0" stroke-width="6" stroke-dasharray="28 22" opacity="0.65"/>
      ${damageShape}
      <rect x="18" y="18" width="604" height="54" rx="10" fill="#0f172a" fill-opacity="0.82"/>
      <text x="34" y="42" fill="#f8fafc" font-family="Arial, sans-serif" font-size="16" font-weight="bold">${reportId} · ${defectType} (${severity})</text>
      <text x="34" y="61" fill="#94a3b8" font-family="Arial, sans-serif" font-size="12">Seeded Nagpur Sample · ${area}</text>
    </svg>
  `;

  const origFile = `${reportId.toLowerCase()}.jpg`;
  const thumbFile = `${reportId.toLowerCase()}-thumb.jpg`;

  await sharp(Buffer.from(svg))
    .jpeg({ quality: 85 })
    .toFile(path.join(originalsDir, origFile));

  await sharp(Buffer.from(svg))
    .resize(320, 240)
    .jpeg({ quality: 80 })
    .toFile(path.join(thumbsDir, thumbFile));

  return {
    imageUrl: `/uploads/originals/${origFile}`,
    thumbnailUrl: `/uploads/thumbnails/${thumbFile}`,
  };
}

function buildBreakdown(defectType, confidence) {
  const remainder = Number(((1 - confidence) / 3).toFixed(4));
  return {
    Pothole: defectType === 'Pothole' ? confidence : remainder,
    'Longitudinal Crack': defectType === 'Longitudinal Crack' ? confidence : remainder,
    'Alligator/Transverse Crack':
      defectType === 'Alligator/Transverse Crack' ? confidence : remainder,
    'Surface Deterioration': defectType === 'Surface Deterioration' ? confidence : remainder,
  };
}

export async function runSeed() {
  await connectDB();

  await Promise.all([
    User.deleteMany({}),
    Report.deleteMany({}),
    StatusHistory.deleteMany({}),
    Notification.deleteMany({}),
    CameraSession.deleteMany({}),
  ]);

  const [citizenHash, authorityHash] = await Promise.all([
    bcrypt.hash('Citizen@123', 10),
    bcrypt.hash('Authority@123', 10),
  ]);

  const [citizenUser, authorityUser] = await User.create([
    {
      name: 'Aarav Deshmukh (Citizen)',
      email: 'citizen@roadrakshak.in',
      passwordHash: citizenHash,
      role: 'citizen',
    },
    {
      name: 'NMC Road Engineer (Authority)',
      email: 'authority@roadrakshak.in',
      passwordHash: authorityHash,
      role: 'authority',
    },
  ]);

  const now = Date.now();
  const createdReports = [];

  for (const item of NAGPUR_SEED_REPORTS) {
    const createdAt = new Date(now - item.daysAgo * 24 * 60 * 60 * 1000);
    const media = await generatePlaceholderMedia(item.reportId, item.severity, item.defectType, item.area);
    const urgency = computeLivingUrgency({
      severity: item.severity,
      trafficFlow: item.trafficFlow,
      reportCount: item.reportCount,
      createdAt,
      rainFlag: item.rainFlag,
      now,
    });
    const { cellId } = computeHotspotCell(item.lat, item.lng);

    const report = await Report.create({
      reportId: item.reportId,
      imageUrl: media.imageUrl,
      thumbnailUrl: media.thumbnailUrl,
      source: 'upload',
      location: {
        type: 'Point',
        coordinates: [item.lng, item.lat],
      },
      area: item.area,
      description: item.description,
      trafficFlow: item.trafficFlow,
      userId: citizenUser._id,
      status: item.status,
      clusterId: item.clusterId,
      reportCount: item.reportCount,
      detection: {
        detections: [
          {
            class: item.defectType,
            bbox: [180, 160, 440, 360],
            confidence: item.confidence,
            areaRatio: 0.169,
            depthProxy: item.severity === 'High' ? 0.72 : item.severity === 'Medium' ? 0.48 : 0.25,
            severity: item.severity,
          },
        ],
        defectType: item.defectType,
        rawDefectType: item.rawDefectType,
        severity: item.severity,
        confidence: item.confidence,
        breakdown: buildBreakdown(item.defectType, item.confidence),
        engine: 'simulated',
        modelVersion: 'roadrakshak-yolov8s-rdd2022-v1-simulated',
        inferenceMs: 14.5,
      },
      urgency,
      hotspotCell: cellId,
      createdAt,
      updatedAt: createdAt,
    });

    await StatusHistory.create({
      reportId: item.reportId,
      status: 'Reported',
      changedBy: citizenUser._id,
      note: 'Citizen submitted geo-tagged hazard report',
      timestamp: createdAt,
    });

    if (item.status !== 'Reported') {
      await StatusHistory.create({
        reportId: item.reportId,
        status: item.status,
        changedBy: authorityUser._id,
        note: `Authority updated status to ${item.status}`,
        timestamp: new Date(createdAt.getTime() + 6 * 3600 * 1000),
      });
    }

    createdReports.push(report);
  }

  await Notification.create({
    userId: citizenUser._id,
    type: 'status-change',
    reportId: 'RR-NGP-1003',
    message: 'Your report RR-NGP-1003 on Wardha Road has been Scheduled for repair.',
    read: false,
  });

  logger.info(
    {
      reports: createdReports.length,
      citizenEmail: citizenUser.email,
      authorityEmail: authorityUser.email,
    },
    'Seeded Nagpur road-damage dataset and demo accounts'
  );

  return { createdReports, citizenUser, authorityUser };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('seed.js')) {
  runSeed()
    .then(async () => {
      await disconnectDB();
      process.exit(0);
    })
    .catch(async (err) => {
      logger.error({ err }, 'Seed failed');
      await disconnectDB();
      process.exit(1);
    });
}
