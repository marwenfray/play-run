import type { ChildProcess } from 'node:child_process'
import treeKill from 'tree-kill'

const hasExited = (child: ChildProcess) => child.exitCode !== null || child.signalCode !== null

/** Stops a process and everything it started. */
export async function killTree(child: ChildProcess, graceMs = 5000): Promise<void> {
  const { pid } = child
  if (pid === undefined || hasExited(child)) return

  // POSIX: interrupt the process group first so Playwright can close its browsers.
  // Windows has no graceful equivalent, so it goes straight to the forced kill.
  if (process.platform !== 'win32') {
    try {
      process.kill(-pid, 'SIGINT')
    } catch {
      // The group is already gone.
    }
    await waitForExit(child, graceMs)
    if (hasExited(child)) return
  }

  // tree-kill only errors when the process has already gone.
  await new Promise<void>((done) => treeKill(pid, 'SIGKILL', () => done()))
  await waitForExit(child, graceMs)
}

function waitForExit(child: ChildProcess, ms: number): Promise<void> {
  if (hasExited(child)) return Promise.resolve()
  return new Promise((done) => {
    const finish = () => {
      clearTimeout(timer)
      child.off('exit', finish)
      done()
    }
    const timer = setTimeout(finish, ms)
    child.once('exit', finish)
  })
}
