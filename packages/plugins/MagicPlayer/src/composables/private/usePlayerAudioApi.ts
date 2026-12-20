import { toRefs, toValue } from 'vue'
import { isPlayRequested } from '../../utils/isPlayRequested'
import { usePlayerState } from './usePlayerState'

import type { MaybeRef } from 'vue'

export type UsePlayerAudioApiArgs = {
  id: MaybeRef<string>
}

export function usePlayerAudioApi(args: UsePlayerAudioApiArgs) {
  // Private state
  const { id } = args

  const { initializeState } = usePlayerState(toValue(id))
  const state = initializeState()
  const { currentTime, playing, paused, autoPaused, muted } = toRefs(state)

  // Public functions
  function play() {
    playing.value = true
    paused.value = false
    autoPaused.value = false
  }

  function pause() {
    playing.value = false
    paused.value = true
    autoPaused.value = false
  }

  function togglePlay() {
    if (isPlayRequested(state)) {
      pause()
    } else {
      play()
    }
  }

  function seek(time: number) {
    currentTime.value = time
  }

  function mute() {
    muted.value = true
  }

  function unmute() {
    muted.value = false
  }

  return {
    play,
    pause,
    togglePlay,
    seek,
    mute,
    unmute,
  }
}

export type UsePlayerAudioApiReturn = ReturnType<typeof usePlayerAudioApi>
