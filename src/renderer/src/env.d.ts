import type { Api } from '../../shared/api'

declare global {
  interface Window {
    api?: Api // only in the desktop app (from the preload); missing in a browser
  }
}
