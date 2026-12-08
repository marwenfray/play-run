import type { Environment } from '../../shared/types'
import { readEnvProfile } from '../config/env-profiles'

/** Sets or removes a variable; Windows treats names that differ only in case as one. */
export function setEnv(env: NodeJS.ProcessEnv, name: string, value: string | undefined): void {
  if (process.platform === 'win32') {
    const upper = name.toUpperCase()
    for (const key of Object.keys(env)) if (key.toUpperCase() === upper) delete env[key]
  }
  if (value === undefined) delete env[name]
  else env[name] = value
}

/** The environment for a project: system, then env file, then the base URL. */
export async function buildEnvironment(input: {
  rootPath: string
  environment: Environment
  baseUrlVar: string
  systemEnv: NodeJS.ProcessEnv
}): Promise<NodeJS.ProcessEnv> {
  const { rootPath, environment, baseUrlVar, systemEnv } = input
  const env: NodeJS.ProcessEnv = { ...systemEnv }
  if (environment.envFile) {
    const profile = await readEnvProfile(rootPath, environment.envFile)
    for (const [name, value] of Object.entries(profile)) setEnv(env, name, value)
  }
  if (environment.baseUrl) setEnv(env, baseUrlVar, environment.baseUrl)
  return env
}
