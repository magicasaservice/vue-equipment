import { toValue } from 'vue'
import { isPlayRequested } from '../../utils/isPlayRequested'
import { usePlayerState } from './usePlayerState'

import type { MaybeRef } from 'vue'

export type UsePlayerAutoPauseArgs = {
  id: MaybeRef<string>
}

// Pauses on behalf of the viewport or the window, and only resumes what it has
// paused itself. Any other play or pause in between takes precedence.
export function usePlayerAutoPause(args: UsePlayerAutoPauseArgs) {
  // Private state
  const { id } = args

  const { initializeState } = usePlayerState(toValue(id))
  const state = initializeState()

  // Public functions
  function autoPause() {
    if (isPlayRequested(state)) {
      state.playing = false
      state.paused = true
      state.autoPaused = true
    }
  }

  function autoResume() {
    if (state.autoPaused) {
      state.playing = true
      state.paused = false
      state.autoPaused = false
    }
  }

  return {
    autoPause,
    autoResume,
  }
}

export type UsePlayerAutoPauseReturn = ReturnType<typeof usePlayerAutoPause>
