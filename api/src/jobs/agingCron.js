import cron from 'node-cron';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { urgencyConfig } from '../config/urgency.config.js';
import { Report } from '../models/Report.js';
import { sseHub } from '../services/sse.service.js';
import { computeLivingUrgency } from '../services/urgency.service.js';

export async function runDailyAgingPass(now = Date.now()) {
  const openReports = await Report.find({ status: { $ne: 'Fixed' } });
  let updatedCount = 0;
  let escalations = 0;

  for (const report of openReports) {
    const prevScore = report.urgency?.score ?? 0;
    const nextUrgency = computeLivingUrgency({
      severity: report.detection.severity,
      trafficFlow: report.trafficFlow,
      reportCount: report.reportCount,
      createdAt: report.createdAt,
      rainFlag: Boolean(report.urgency?.rainFlag),
      now,
    });

    if (
      nextUrgency.score !== prevScore ||
      nextUrgency.components.daysOpen !== report.urgency?.components?.daysOpen
    ) {
      report.urgency = nextUrgency;
      report.updatedAt = new Date(now);
      await report.save();
      updatedCount += 1;

      if (nextUrgency.score > prevScore) {
        escalations += 1;
        sseHub.emit('aging-escalation', {
          reportId: report.reportId,
          previousScore: prevScore,
          urgencyScore: nextUrgency.score,
          daysOpen: nextUrgency.components.daysOpen,
          area: report.area,
          crossedHighThreshold:
            prevScore < urgencyConfig.thresholds.highUrgencyAlert &&
            nextUrgency.score >= urgencyConfig.thresholds.highUrgencyAlert,
        });
      }
    }
  }

  logger.info(
    { scanned: openReports.length, updatedCount, escalations },
    'Completed daily hazard aging pass'
  );
  return { scanned: openReports.length, updatedCount, escalations };
}

let scheduledTask = null;

export function startAgingCron() {
  if (process.env.VERCEL) {
    logger.info('Skipping node-cron aging scheduler in Vercel serverless environment');
    return null;
  }

  if (!env.agingCronEnabled) {
    logger.info('Aging cron is disabled via AGING_CRON_ENABLED=false');
    return null;
  }

  if (scheduledTask) {
    return scheduledTask;
  }

  scheduledTask = cron.schedule(env.agingCronSchedule, async () => {
    try {
      await runDailyAgingPass();
    } catch (err) {
      logger.error({ err: err.message }, 'Daily aging cron failed');
    }
  });

  logger.info({ schedule: env.agingCronSchedule }, 'Started daily hazard aging cron');
  return scheduledTask;
}
