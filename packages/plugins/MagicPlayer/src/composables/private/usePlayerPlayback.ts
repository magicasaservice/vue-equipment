import { shallowRef, toRefs, toValue, watch } from 'vue'
import {
  defaultWindow,
  useElementVisibility,
  useEventListener,
} from '@vueuse/core'
import { usePlayerState } from './usePlayerState'

import type { MaybeRef } from 'vue'
import type { MaybeComputedElementRef } from '@vueuse/core'
import type { MagicPlayerOptions } from '../../types'

export type UsePlayerPlaybackArgs = {
  id: MaybeRef<string>
  target: MaybeComputedElementRef
  options: MagicPlayerOptions
  defaults: MagicPlayerOptions['playback']
}

export function usePlayerPlayback(args: UsePlayerPlaybackArgs) {
  // Private state
  const { id, target, options, defaults } = args

  const { initializeState } = usePlayerState(toValue(id))
  const state = initializeState()
  const { playing, paused, started, loaded } = toRefs(state)

  const isVisible = useElementVisibility(target)

  const playback = options.playback ?? defaults
  const manageViewport =
    Array.isArray(playback) && playback.includes('viewport')
  const manageWindow = Array.isArray(playback) && playback.includes('window')

  // Set while the player has paused itself, so it only resumes its own pauses
  const wasPlaying = shallowRef(false)

  // Private functions
  function play() {
    playing.value = true
    paused.value = false
  }

  function pause() {
    if (playing.value) {
      wasPlaying.value = true
      playing.value = false
      paused.value = true
    }
  }

  function resume() {
    if (wasPlaying.value) {
      wasPlaying.value = false
      play()
    }
  }

  function autoplay() {
    if (options.autoplay && !started.value) {
      play()
    }
  }

  function onWindowFocus() {
    if (isVisible.value) {
      resume()
    }
  }

  if (manageWindow) {
    useEventListener(defaultWindow, 'focus', onWindowFocus)
    useEventListener(defaultWindow, 'blur', pause)
  }

  // Any other play in the meantime takes precedence
  watch(playing, (value) => {
    if (value) {
      wasPlaying.value = false
    }
  })

  if (manageViewport) {
    watch(isVisible, (value) => {
      if (value) {
        resume()
        autoplay()
      } else {
        pause()
      }
    })
  } else {
    watch(
      loaded,
      (value) => {
        // A pause before the media has loaded takes precedence
        if (value && !paused.value) {
          autoplay()
        }
      },
      { once: true }
    )
  }
}

export type UsePlayerPlaybackReturn = ReturnType<typeof usePlayerPlayback>
