export type Api = {
  setOpacity: (opacity: number) => void
  pickerClosed: () => void
  // true = clicks pass through the window to whatever is underneath (it only hovers there)
  setClickThrough: (on: boolean) => void
  // Calls back with the share link when sharing starts, or null when it stops. Returns "unsubscribe".
  onSharingChanged: (callback: (link: string | null) => void) => () => void
}
