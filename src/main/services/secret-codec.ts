import { safeStorage } from 'electron'
import type { SecretCodec } from '../../core'

/** The operating system's own protection for stored secrets. */
export const secretCodec: SecretCodec = {
  available() {
    if (!safeStorage.isEncryptionAvailable()) return false
    // Without a keyring, Linux falls back to a fixed password, which protects nothing.
    return process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text'
  },
  encrypt: (plain) => safeStorage.encryptString(plain).toString('base64'),
  decrypt: (stored) => safeStorage.decryptString(Buffer.from(stored, 'base64'))
}
