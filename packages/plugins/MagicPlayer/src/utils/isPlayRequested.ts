import type { PlayerState } from '../types'

// While the media buffers, `playing` is false although it goes on afterwards
export function isPlayRequested(state: PlayerState) {
  return state.playing || (state.started && !state.paused)
}
