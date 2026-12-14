/** Files imported with ?asset: electron-vite copies them into the build and gives their path. */
declare module '*?asset' {
  const path: string
  export default path
}
