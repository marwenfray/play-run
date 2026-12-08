import type { SuiteNode } from '../../../../shared/types'

function Suite({ suite, open }: { suite: SuiteNode; open?: boolean }) {
  return (
    <li>
      <details open={open}>
        <summary className="cursor-pointer truncate py-0.5" title={suite.title}>
          {suite.title}
        </summary>
        <ul className="ml-3 border-l border-rule pl-2">
          {suite.tests.map((test) => (
            <li key={`${test.line}:${test.title}`} className="py-0.5 text-muted">
              {test.title}
              {test.tags.map((tag) => (
                <span key={tag} className="ml-1.5 text-xs text-cue">
                  @{tag}
                </span>
              ))}
            </li>
          ))}
          {suite.suites.map((child) => (
            <Suite key={`${child.file}:${child.title}`} suite={child} open />
          ))}
        </ul>
      </details>
    </li>
  )
}

export function TestTree({ suites }: { suites: SuiteNode[] }) {
  if (suites.length === 0) return <p className="text-muted">No tests found.</p>
  return (
    <ul>
      {suites.map((suite) => (
        <Suite key={suite.file} suite={suite} />
      ))}
    </ul>
  )
}
