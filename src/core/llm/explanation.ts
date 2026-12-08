import { z } from 'zod'
import type { Explanation } from '../../shared/report'

const CONFIDENCE = ['low', 'medium', 'high'] as const

/** The shape asked for from APIs that can enforce one. */
export const explanationWireSchema = z.object({
  summary: z.string(),
  likelyCause: z.string(),
  suggestedFix: z.string(),
  confidence: z.enum(CONFIDENCE)
})

const text = z.string().transform((value) => value.slice(0, 4000))
/** What is accepted back: other models are looser about the details. */
export const explanationSchema = z.object({
  summary: text,
  likelyCause: text,
  suggestedFix: text,
  confidence: z.preprocess(
    (value) => (typeof value === 'string' ? value.toLowerCase() : value),
    z.enum(CONFIDENCE).catch('low')
  )
})

/** Finds the answer in a reply that may wrap it in thinking, a code fence or prose. */
export function parseExplanation(reply: string): Explanation {
  const body = reply.replace(/<think>[\s\S]*?<\/think>/gi, '')
  const end = body.lastIndexOf('}')
  let start = body.indexOf('{')
  for (let tries = 0; start !== -1 && start < end && tries < 20; tries += 1) {
    try {
      return explanationSchema.parse(JSON.parse(body.slice(start, end + 1)))
    } catch {
      start = body.indexOf('{', start + 1)
    }
  }
  throw new Error('The answer was not in the expected format.')
}
