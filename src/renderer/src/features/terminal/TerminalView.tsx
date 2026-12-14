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
      fontFamily: "'Cascadia Mono', 'Cascadia Code', Consolas, 'Fira Mono', monospace",
      // Dark in both themes: long output reads best on a dark screen.
      theme: {
        background: '#1b1c1e',
        foreground: '#e6e6e3',
        cursor: '#1b1c1e',
        selectionBackground: '#3a4250',
        black: '#2a2723',
        red: '#ef5a4c',
        green: '#4cc38a',
        yellow: '#f2a33a',
        blue: '#7fa7d9',
        magenta: '#c99ad6',
        cyan: '#6cc4c4',
        white: '#ece6dc',
        brightBlack: '#7d7467',
        brightRed: '#ff8a7d',
        brightGreen: '#7ad9a9',
        brightYellow: '#ffc56e',
        brightBlue: '#a6c4ea',
        brightMagenta: '#dcb8e6',
        brightCyan: '#97dada',
        brightWhite: '#faf6ee'
      }
    })
    const fit = new FitAddon()
    terminal.loadAddon(fit)
    terminal.open(host.current!)

    // Folded away, the host measures 0 x 0; fitting then would rewrap every line to two columns.
    const observer = new ResizeObserver(() => {
      if (host.current && host.current.clientWidth > 0 && host.current.clientHeight > 0) fit.fit()
    })
    observer.observe(host.current!)

    const hello = () => terminal.write('\x1b[90mPlay Run ready. Pick your options and click Run tests.\x1b[0m\r\n')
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

  return <div ref={host} className="min-h-0 flex-1 overflow-hidden bg-[#1b1c1e] pt-3 pl-4" />
}
