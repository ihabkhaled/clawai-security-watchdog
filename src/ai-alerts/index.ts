import { logger } from '../shared/logger';
import { AI_AUTO_TICK_MS } from './ai-alerts.constants';
import type {
  AiAnalysisStore,
  AiCallThrottle,
  AiSettingsStore,
  IsModelOffered,
} from './ai-alerts.types';
import { AlertAnalyst } from './alert-analyst';
import { getProviderAccess } from './ai-alerts.config';
import { createModelCaller } from './model-caller';
import { createModelCatalogCheck } from './model-catalog';
import {
  MongoAiAlertSource,
  MongoAiAnalysisStore,
  MongoAiCallThrottle,
  MongoAiSettingsStore,
} from './mongo-ai-stores';

export interface AiAlertsRuntime {
  analyst: AlertAnalyst;
  settings: AiSettingsStore;
  throttle: AiCallThrottle;
  analyses: AiAnalysisStore;
  isModelOffered: IsModelOffered;
}

const shared: { runtime: AiAlertsRuntime | null } = { runtime: null };

export function getAiAlertsRuntime(): AiAlertsRuntime {
  if (shared.runtime === null) {
    const settings = new MongoAiSettingsStore();
    const throttle = new MongoAiCallThrottle();
    const analyses = new MongoAiAnalysisStore();
    const analyst = new AlertAnalyst({
      settings,
      throttle,
      analyses,
      alerts: new MongoAiAlertSource(),
      callModel: createModelCaller(getProviderAccess),
    });
    const isModelOffered = createModelCatalogCheck(getProviderAccess);
    shared.runtime = { analyst, settings, throttle, analyses, isModelOffered };
  }
  return shared.runtime;
}

/** Looks for new high alerts once a minute. Does nothing while the switch is off (the default). */
export function start(runtime: AiAlertsRuntime = getAiAlertsRuntime()): () => void {
  let running = false;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    void runtime.analyst
      .analyseNewAlerts()
      .catch((error: unknown) => {
        logger.warn({ error: String(error) }, 'ai-alerts: tick failed');
      })
      .finally(() => {
        running = false;
      });
  }, AI_AUTO_TICK_MS);
  timer.unref();
  return () => clearInterval(timer);
}
