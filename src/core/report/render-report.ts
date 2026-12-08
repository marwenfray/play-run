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
body { margin: 0; padding: 16px; background: #151a23; color: #e7ebf0;
  font: 14px/1.5 'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif; }
pre { margin: 8px 0; padding: 10px; overflow: auto; background: #1d2430; border-radius: 4px;
  font: 12px/1.5 'Cascadia Mono', Consolas, 'SF Mono', Menlo, monospace; white-space: pre-wrap;
  overflow-wrap: anywhere; }
.counts { display: flex; flex-wrap: wrap; gap: 16px; margin: 0 0 12px; font-weight: 600; }
.failed { color: #f2706f; } .passed { color: #4cc38a; } .flaky { color: #f2b632; }
.skipped, .meta { color: #96a3b8; }
details { border-top: 1px solid #303a4b; padding: 8px 0; }
summary { cursor: pointer; overflow-wrap: anywhere; }
summary:focus-visible { outline: 2px solid #f2b632; outline-offset: 2px; }
.explain { margin: 8px 0; padding: 4px 12px; border-left: 3px solid #f2b632; }
.explain h3 { margin: 8px 0 2px; font-size: 13px; }
.explain p { margin: 2px 0; white-space: pre-wrap; max-width: 80ch; overflow-wrap: anywhere; }
ol { margin: 8px 0; padding-left: 20px; }
img { display: block; max-width: 100%; margin: 8px 0; border: 1px solid #303a4b; }
`

function renderAnalysis(analysis: StoredAnalysis | undefined): string {
  if (!analysis) return ''
  if (!analysis.ok) {
    return `<div class="explain"><p class="failed">No explanation: ${esc(analysis.error)}</p></div>`
  }
  const { summary, likelyCause, suggestedFix, confidence } = analysis.explanation
  return `<div class="explain">
<h3>What happened</h3><p>${esc(summary)}</p>
<h3>Likely cause</h3><p>${esc(likelyCause)}</p>
<h3>Suggested fix</h3><p>${esc(suggestedFix)}</p>
<p class="meta">Written by ${esc(analysis.model)} (confidence: ${esc(confidence)}). It may be wrong.</p>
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
