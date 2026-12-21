import { toValue } from 'vue'
import { usePlayerState } from './usePlayerState'

import type { MaybeRef } from 'vue'

export type UsePlayerPlaylistApiArgs = {
  id: MaybeRef<string>
}

export function usePlayerPlaylistApi(args: UsePlayerPlaylistApiArgs) {
  const { id } = args

  const { initializeState } = usePlayerState(toValue(id))
  const state = initializeState()

  function hasNext() {
    const { loop, playlistCount, playlistIndex } = state
    return playlistCount > 1 && (loop || playlistIndex < playlistCount - 1)
  }

  function next() {
    if (hasNext()) {
      state.playlistIndex = (state.playlistIndex + 1) % state.playlistCount
    }
  }

  function prev() {
    if (state.playlistIndex > 0) {
      state.playlistIndex--
    } else if (state.loop) {
      state.playlistIndex = state.playlistCount - 1
    }
  }

  function goTo(index: number) {
    if (index >= 0 && index < state.playlistCount) {
      state.playlistIndex = index
    }
  }

  return { hasNext, next, prev, goTo }
}

export type UsePlayerPlaylistApiReturn = ReturnType<typeof usePlayerPlaylistApi>
