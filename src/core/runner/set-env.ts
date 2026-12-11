/** Sets or removes a variable; Windows treats names that differ only in case as one. */
export function setEnv(env: NodeJS.ProcessEnv, name: string, value: string | undefined): void {
  if (process.platform === 'win32') {
    const upper = name.toUpperCase()
    for (const key of Object.keys(env)) if (key.toUpperCase() === upper) delete env[key]
  }
  if (value === undefined) delete env[name]
  else env[name] = value
}
