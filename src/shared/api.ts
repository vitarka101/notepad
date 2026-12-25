export type Api = {
  setOpacity: (opacity: number) => void
  pickerClosed: () => void
  // Calls back with the share link when sharing starts, or null when it stops. Returns "unsubscribe".
  onSharingChanged: (callback: (link: string | null) => void) => () => void
}
