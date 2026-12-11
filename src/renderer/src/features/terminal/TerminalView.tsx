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
      fontSize: 12.5,
      lineHeight: 1.45,
      fontFamily: "'Cascadia Code', Consolas, 'Fira Mono', monospace",
      theme: {
        background: '#0f1117',
        foreground: '#e2e8f0',
        cursor: '#0f1117',
        selectionBackground: '#2b3a5a',
        black: '#1e2535',
        red: '#f87171',
        green: '#22c55e',
        yellow: '#f59e0b',
        blue: '#4f8ef7',
        magenta: '#a78bfa',
        cyan: '#22d3ee',
        white: '#e2e8f0',
        brightBlack: '#64748b',
        brightRed: '#fca5a5',
        brightGreen: '#4ade80',
        brightYellow: '#fbbf24',
        brightBlue: '#7aa9fa',
        brightMagenta: '#c4b5fd',
        brightCyan: '#67e8f9',
        brightWhite: '#f8fafc'
      }
    })
    const fit = new FitAddon()
    terminal.loadAddon(fit)
    terminal.open(host.current!)

    const observer = new ResizeObserver(() => fit.fit())
    observer.observe(host.current!)

    const hello = () => terminal.write('\x1b[34mPlay Run ready. Pick your options and click Run tests.\x1b[0m\r\n')
    hello()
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

  return <div ref={host} className="min-h-0 flex-1 overflow-hidden bg-bench pt-3 pl-4" />
}
