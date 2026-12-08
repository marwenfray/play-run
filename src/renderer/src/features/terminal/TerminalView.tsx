import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'
import { useEffect, useRef } from 'react'
import { runStore } from '../../stores'

export function TerminalView() {
  const host = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Output comes from project code, so no link or clipboard addons are loaded.
    const terminal = new Terminal({
      convertEol: true, // pipes emit bare "\n"
      disableStdin: true,
      scrollback: 10_000,
      fontSize: 13,
      fontFamily: "'Cascadia Mono', Consolas, 'SF Mono', Menlo, monospace",
      theme: { background: '#151a23', foreground: '#e7ebf0', cursor: '#151a23' }
    })
    const fit = new FitAddon()
    terminal.loadAddon(fit)
    terminal.open(host.current!)

    const observer = new ResizeObserver(() => fit.fit())
    observer.observe(host.current!)
    const stopOutput = window.playRun.run.onOutput(({ chunk }) => terminal.write(chunk))
    const stopWatching = runStore.subscribe((state, previous) => {
      if (state.generation !== previous.generation) terminal.reset()
    })

    return () => {
      stopWatching()
      stopOutput()
      observer.disconnect()
      terminal.dispose()
    }
  }, [])

  return <div ref={host} className="min-h-0 flex-1 overflow-hidden pt-2 pl-3" />
}
