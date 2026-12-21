import { onScopeDispose, shallowRef, toRefs, toValue, watch } from 'vue'
import { useEventListener } from '@vueuse/core'
import { useMagicError } from '@maas/vue-equipment/plugins/MagicError'
import { usePlayerState } from './usePlayerState'

import type { MaybeRef, Ref } from 'vue'
import type Hls from 'hls.js'
import type { MagicPlayerOptions } from '../../types'

export type UsePlayerRuntimeArgs = {
  id: MaybeRef<string>
  mediaRef?: Ref<HTMLVideoElement | HTMLAudioElement | null>
  srcType?: MagicPlayerOptions['srcType']
  src?: MaybeRef<string>
  debug?: boolean
}

export function usePlayerRuntime(args: UsePlayerRuntimeArgs) {
  let hls: Hls | undefined
  let manifestParsed = false
  let currentLoad = 0
  const deferredLoading = shallowRef(false)

  const { id, mediaRef, srcType, src, debug = false } = args

  const { logWarning, throwError } = useMagicError({
    prefix: 'MagicPlayer',
    source: 'usePlayerRuntime',
  })

  const { initializeState } = usePlayerState(toValue(id))
  const state = initializeState()
  const { loaded } = toRefs(state)

  let cancelLoaded: (() => void) | undefined = undefined
  let cancelPlay: (() => void) | undefined = undefined
  let cancelPause: (() => void) | undefined = undefined

  let initialized = false

  // Private functions
  function handleHlsRuntimeError(args: {
    data: { fatal: boolean; type: string; details?: string }
    hls?: Hls
  }) {
    const { data, hls } = args
    const error = new Error(data.details || 'HLS error')

    if (!data.fatal) {
      if (debug) {
        logWarning(
          `HLS Non-fatal error [${data.type}]: ${data.details || 'Unknown'}`
        )
      }
      return
    }

    cancelSkip()

    switch (data.type) {
      case 'networkError':
        throwError({
          message: 'HLS network error',
          errorCode: 'hls_network_error',
          cause: error,
        })
        break
      case 'mediaError':
        try {
          if (hls) {
            hls.recoverMediaError()
            // The recovery reloads the media element, which stops it without
            // a pause event
            if (state.playing && toValue(mediaRef)?.paused) {
              state.playing = false
              state.paused = true
            }
            if (debug) {
              logWarning('HLS media error recovered')
            }
            return
          }
        } catch (recoveryError) {
          throwError({
            message: 'HLS media recovery failed',
            errorCode: 'hls_media_recovery_failed',
            cause: recoveryError,
          })
        }

        throwError({
          message: 'HLS media error',
          errorCode: 'hls_media_error',
          cause: error,
        })
        break
      default:
        throwError({
          message: 'HLS fatal error',
          errorCode: 'hls_fatal_error',
          cause: error,
        })
    }
  }

  function useNative() {
    if (!mediaRef) {
      return
    }

    const el = toValue(mediaRef)
    const currentSrc = toValue(src)

    if (!el || !currentSrc) {
      return
    }

    try {
      // With `preload: 'none'`, a skipped-to track would never load and play
      if (state.skipping) {
        el.preload = state.playing ? 'auto' : state.options.preload
      }

      el.src = currentSrc

      cancelLoaded?.()
      cancelLoaded = useEventListener(
        mediaRef,
        'loadeddata',
        () => {
          loaded.value = true
        },
        { once: true }
      )
    } catch (error) {
      throwError({
        message: 'Player initialization failed',
        errorCode: 'player_initialization_failed',
        cause: error,
      })
    }
  }

  async function useHlsJS(autoplay = false) {
    const el = toValue(mediaRef)

    if (!el) {
      return
    }

    const currentSrc = toValue(src)

    if (!currentSrc) {
      return
    }

    // If autoplay is true, hls.startLoad() needs to be deferred until hls is ready
    deferredLoading.value = autoplay
    manifestParsed = false
    const load = ++currentLoad

    try {
      const { default: Hls } = await import('hls.js')

      // Skipped or unmounted while hls.js was still on its way
      if (load !== currentLoad) {
        return
      }

      hls = new Hls({ autoStartLoad: false })

      if (!Hls.isSupported()) {
        useNative()
        return
      }

      // HLS success events
      hls.on(Hls.Events.FRAG_LOADED, () => {
        loaded.value = true
      })

      hls.on(Hls.Events.MEDIA_ATTACHED, () => {
        toValue(mediaRef)?.dispatchEvent(new Event('suspend'))
      })

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        manifestParsed = true
        if (deferredLoading.value) {
          hls?.startLoad()
        }
      })

      // HLS error handling
      hls.on(Hls.Events.ERROR, (_event, data) => {
        handleHlsRuntimeError({ data, hls })
      })

      // Until the manifest is parsed, stopLoad() would cancel its request for
      // good, so play and pause only change whether loading starts afterwards
      cancelPause?.()
      cancelPause = useEventListener(mediaRef, 'pause', () => {
        deferredLoading.value = false
        if (manifestParsed) {
          hls?.stopLoad()
        }
      })

      // Start loading once the user requested it,
      // separate from any autoplay logic
      cancelPlay?.()
      cancelPlay = useEventListener(mediaRef, 'play', () => {
        if (manifestParsed) {
          hls?.startLoad()
        } else {
          deferredLoading.value = true
        }
      })

      // Started while hls.js was still on its way, so the play event was missed
      if (!el.paused) {
        deferredLoading.value = true
      }

      hls.loadSource(currentSrc)
      hls.attachMedia(el)
    } catch (error) {
      if (load === currentLoad) {
        cancelSkip()
      }

      throwError({
        message: 'Player initialization failed',
        errorCode: 'player_initialization_failed',
        cause: error,
      })
    }
  }

  function destroy() {
    currentLoad++

    cancelLoaded?.()
    cancelPlay?.()
    cancelPause?.()

    try {
      hls?.destroy()
    } finally {
      hls = undefined
      deferredLoading.value = false
    }
  }

  // The next track can’t load, so there is nothing to wait for anymore
  function cancelSkip() {
    if (state.skipping) {
      state.skipping = false
      state.playing = false
      state.paused = true
    }
  }

  function resetState() {
    state.loaded = false
    state.started = false
    state.ended = false
    state.currentTime = 0
    state.duration = 0
    state.buffered = []
    state.waiting = false
    state.stalled = false
  }

  // Watch playlist index so re-init fires even when consecutive tracks share the same URL
  watch(
    () => state.playlistIndex,
    (newIndex, oldIndex) => {
      if (!initialized || newIndex === oldIndex || state.playlistCount <= 1) {
        return
      }

      // `playing` stays set while the next track loads, so a pause in the
      // meantime counts
      state.skipping = true
      resetState()
      destroy()

      if (srcType === 'native') {
        useNative()
      } else if (srcType === 'hls') {
        useHlsJS(state.playing)
      }
    }
  )

  watch(loaded, (value) => {
    if (value) {
      state.skipping = false
    }
  })

  useEventListener(mediaRef, 'error', cancelSkip)

  // Public functions
  function initialize(autoplay = false) {
    initialized = true
    if (srcType === 'native') {
      useNative()
    } else if (srcType === 'hls') {
      useHlsJS(autoplay)
    }
  }

  onScopeDispose(() => {
    destroy()
  }, true)

  return {
    initialize,
  }
}

export type UsePlayerRuntimeReturn = ReturnType<typeof usePlayerRuntime>
