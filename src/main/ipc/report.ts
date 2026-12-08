import type { LlmConfigStore } from '../../core'
import { CHANNELS } from '../../shared/ipc'
import {
  llmAnalyzeSchema,
  llmSetConfigSchema,
  noInputSchema,
  reportRunSchema
} from '../../shared/schemas'
import type { ReportService } from '../services/report-service'
import type { Register } from './handle'

export function registerReportHandlers(
  register: Register,
  reports: ReportService,
  config: LlmConfigStore
): void {
  register(CHANNELS.reportGet, reportRunSchema, ({ runId }) => reports.get(runId))
  register(CHANNELS.reportOpenNative, reportRunSchema, ({ runId }) => reports.openNative(runId))
  register(CHANNELS.llmGetConfig, noInputSchema, () => config.get())
  register(CHANNELS.llmSetConfig, llmSetConfigSchema, ({ settings, apiKey }) =>
    reports.setConfig(settings, apiKey)
  )
  register(CHANNELS.llmTest, noInputSchema, () => reports.test())
  register(CHANNELS.llmPreview, reportRunSchema, ({ runId }) => reports.preview(runId))
  register(CHANNELS.llmAnalyze, llmAnalyzeSchema, ({ runId, digest }) =>
    reports.analyze(runId, digest)
  )
  register(CHANNELS.llmCancel, noInputSchema, () => reports.cancel())
}
