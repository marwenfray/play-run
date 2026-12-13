import type { ModelsStore } from '../../core'
import { CHANNELS } from '../../shared/ipc'
import {
  llmAnalyzeSchema,
  llmPreviewSchema,
  llmTestSchema,
  modelIdSchema,
  modelSaveSchema,
  modelSetActiveSchema,
  noInputSchema,
  reportRunSchema
} from '../../shared/schemas'
import type { ReportService } from '../services/report-service'
import type { Register } from './handle'

export function registerReportHandlers(
  register: Register,
  reports: ReportService,
  models: ModelsStore
): void {
  register(CHANNELS.reportGet, reportRunSchema, ({ runId }) => reports.get(runId))
  register(CHANNELS.reportOpenNative, reportRunSchema, ({ runId }) => reports.openNative(runId))
  register(CHANNELS.modelsList, noInputSchema, () => models.list())
  // Saving and deleting go through the service, which stops a job using that model first.
  register(CHANNELS.modelsSave, modelSaveSchema, ({ model, apiKey }) =>
    reports.saveModel(model, apiKey)
  )
  register(CHANNELS.modelsDelete, modelIdSchema, ({ id }) => reports.deleteModel(id))
  register(CHANNELS.modelsSetActive, modelSetActiveSchema, ({ id }) => models.setActive(id))
  register(CHANNELS.llmTest, llmTestSchema, ({ modelId }) => reports.test(modelId))
  register(CHANNELS.llmPreview, llmPreviewSchema, ({ runId, modelId, testId }) =>
    reports.preview(runId, modelId, testId)
  )
  register(CHANNELS.llmAnalyze, llmAnalyzeSchema, ({ runId, modelId, digest, testId }) =>
    reports.analyze(runId, modelId, digest, testId)
  )
  register(CHANNELS.llmCancel, noInputSchema, () => reports.cancel())
}
