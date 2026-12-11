import tseslint from 'typescript-eslint'

// Import boundaries from CLAUDE.md. `regex` matches the import specifier.
const folder = (...names) => `(^|/)\\.\\./(.*/)?(${names.join('|')})(/|$)`
const electron = '^electron($|/)'
const react = '^(react|react-dom)($|/)'
const node = '^node:'

const boundary = (files, ...regexes) => ({
  files,
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: regexes.map((regex) => ({
          regex,
          message: 'This import crosses an architecture boundary (see CLAUDE.md).'
        }))
      }
    ]
  }
})

export default tseslint.config(
  { ignores: ['out/', 'dist/', 'release/', 'node_modules/', '.superpowers/', 'tests/fixtures/', 'sandbox/'] },
  ...tseslint.configs.recommended,
  boundary(['src/core/**'], electron, react, folder('main', 'preload', 'renderer')),
  boundary(['src/shared/**'], electron, react, node, folder('core', 'main', 'preload', 'renderer')),
  boundary(['src/main/**'], react, folder('preload', 'renderer')),
  boundary(['src/preload/**'], react, node, folder('core', 'main', 'renderer')),
  boundary(['src/renderer/**'], electron, node, folder('core', 'main', 'preload'))
)
