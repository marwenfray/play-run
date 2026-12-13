import type { Outcome, ReportTest, RunReport, StoredAnalysis } from '../../shared/report'

type Extra = {
  analyses: Record<string, StoredAnalysis>
  screenshots: Record<string, string[]>
}

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}
/** Everything that is not written in this file goes through here. */
const esc = (text: string) => text.replace(/[&<>"']/g, (char) => ENTITIES[char])

const ORDER: Outcome[] = ['failed', 'flaky', 'passed', 'skipped']
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`

const STYLE = `
:root { color-scheme: dark; }
body { margin: 0; padding: 16px 20px; background: #161513; color: #ece6dc;
  font: 13.5px/1.5 Bahnschrift, 'DIN Alternate', 'Segoe UI', system-ui, sans-serif; }
pre { margin: 8px 0; padding: 10px; overflow: auto; background: #161513; border: 1px solid #34302a;
  border-radius: 2px; font: 12px/1.6 'Cascadia Mono', 'Cascadia Code', Consolas, 'Fira Mono', monospace;
  white-space: pre-wrap; overflow-wrap: anywhere; }
.counts { display: flex; flex-wrap: wrap; align-items: center; gap: 18px; margin: 0 0 14px; font-weight: 600;
  font-variant-numeric: tabular-nums; }
.counts .meta { font-weight: 400; }
.failed { color: #ef5a4c; } .passed { color: #4cc38a; } .flaky { color: #e8cf6a; }
.skipped, .meta { color: #9a9184; }
details { margin: 0 0 6px; padding: 0 12px; background: #1f1d1a; border: 1px solid #34302a; border-radius: 2px; }
details[open] { padding-bottom: 8px; }
summary { cursor: pointer; padding: 9px 0; overflow-wrap: anywhere; }
summary > span:first-child { display: inline-block; min-width: 4em; margin-right: 8px; font-size: 12px;
  font-weight: 600; }
summary:focus-visible { outline: 2px solid #f2a33a; outline-offset: 2px; }
.explain { margin: 8px 0; padding: 4px 12px; border-left: 3px solid #f2a33a; background: #2a2723; }
.explain h3 { margin: 8px 0 2px; font-size: 12px; font-weight: 600; color: #9a9184; }
.explain p { margin: 2px 0; white-space: pre-wrap; max-width: 80ch; overflow-wrap: anywhere; }
ol { margin: 8px 0; padding-left: 20px; }
img { display: block; max-width: 100%; margin: 8px 0; border: 1px solid #34302a; border-radius: 2px; }
`

function renderAnalysis(analysis: StoredAnalysis | undefined): string {
  if (!analysis) return ''
  if (!analysis.explanation) {
    if (!analysis.error) return ''
    return `<div class="explain"><p class="failed">No explanation: ${esc(analysis.error)}</p></div>`
  }
  const { summary, likelyCause, suggestedFix, confidence } = analysis.explanation
  const failed = analysis.error
    ? `\n<p class="failed">Last attempt failed: ${esc(analysis.error)}</p>`
    : ''
  return `<div class="explain">
<h3>What happened</h3><p>${esc(summary)}</p>
<h3>Likely cause</h3><p>${esc(likelyCause)}</p>
<h3>Suggested fix</h3><p>${esc(suggestedFix)}</p>
<p class="meta">Written by ${esc(analysis.model ?? 'a model')} (confidence: ${esc(confidence)}). It may be wrong.</p>${failed}
</div>`
}

function renderTest(test: ReportTest, extra: Extra): string {
  const failed = test.outcome === 'failed'
  const retries = test.retries > 0 ? `, ${test.retries} retries` : ''
  const error = test.error
    ? [test.error.message, test.error.snippet, test.error.stack]
        .filter(Boolean)
        .map((text) => `<pre>${esc(text)}</pre>`)
        .join('')
    : ''
  const steps = test.steps.length
    ? `<ol>${test.steps
        .map(
          (step) =>
            `<li${step.failed ? ' class="failed"' : ''}>${esc(step.title)} <span class="meta">${seconds(step.durationMs)}</span></li>`
        )
        .join('')}</ol>`
    : ''
  const images = (extra.screenshots[test.id] ?? [])
    .map((url) => `<img src="${esc(url)}" alt="Screenshot at failure">`)
    .join('')

  return `<details data-test="${esc(test.id)}"${failed ? ' open' : ''}>
<summary><span class="${test.outcome}">${test.outcome}</span> ${esc(test.titlePath.join(' › '))}
<span class="meta">${esc(test.project)} ${esc(test.file)}:${test.line}, ${seconds(test.durationMs)}${retries}</span></summary>
${failed ? renderAnalysis(extra.analyses[test.id]) : ''}${error}${steps}${images}
</details>`
}

/** A static page: no scripts and nothing loaded from anywhere else. */
export function renderReport(report: RunReport, extra: Extra): string {
  const counts = ORDER.map(
    (outcome) => `<span class="${outcome}">${report.counts[outcome]} ${outcome}</span>`
  ).join('')
  const errors = report.errors.map((error) => `<pre class="failed">${esc(error)}</pre>`).join('')
  const tests = ORDER.flatMap((outcome) =>
    report.tests.filter((test) => test.outcome === outcome)
  )
    .map((test) => renderTest(test, extra))
    .join('\n')

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">
<title>Test report</title>
<style>${STYLE}</style>
</head>
<body>
<p class="counts">${counts}<span class="meta">in ${seconds(report.durationMs)}</span></p>
${errors}
${tests}
</body>
</html>`
}
