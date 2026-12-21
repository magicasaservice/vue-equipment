<template>
  <video
    ref="el"
    class="magic-player-video"
    playsinline
    disablePictureInPicture
    :preload="preload"
    :loop="sourceCount <= 1 && injectedOptions.loop"
    :muted="muted"
  />
</template>

<script lang="ts" setup>
import {
  computed,
  inject,
  onBeforeUnmount,
  onMounted,
  toRefs,
  useTemplateRef,
} from 'vue'
import { useMagicError } from '@maas/vue-equipment/plugins/MagicError'
import { usePlayerVideoApi } from '../composables/private/usePlayerVideoApi'
import { usePlayerMediaApi } from '../composables/private/usePlayerMediaApi'
import { usePlayerPlayback } from '../composables/private/usePlayerPlayback'
import { usePlayerRuntime } from '../composables/private/usePlayerRuntime'
import { usePlayerState } from '../composables/private/usePlayerState'
import { videoModePlaybackDefaults } from '../utils/playbackDefaults'
import {
  MagicPlayerCurrentSrcKey,
  MagicPlayerInstanceId,
  MagicPlayerOptionsKey,
  MagicPlayerRef,
} from '../symbols'

import type { UseMagicErrorReturn } from '@maas/vue-equipment/plugins/MagicError'

const magicError: UseMagicErrorReturn = useMagicError({
  prefix: 'MagicPlayer',
  source: 'MagicPlayerVideo',
})

const injectedInstanceId = inject(MagicPlayerInstanceId, undefined)
const injectedOptions = inject(MagicPlayerOptionsKey, undefined)
const injectedPlayerRef = inject(MagicPlayerRef, undefined)
const injectedCurrentSrc = inject(MagicPlayerCurrentSrcKey, undefined)

magicError.assert(injectedInstanceId, {
  message: 'MagicPlayerVideo must be used within a MagicPlayerProvider',
  errorCode: 'missing_instance_id',
})

magicError.assert(injectedOptions, {
  message: 'MagicPlayerVideo must be used within a MagicPlayerProvider',
  errorCode: 'missing_options',
})

const elRef = useTemplateRef('el')

const { initialize } = usePlayerRuntime({
  id: injectedInstanceId,
  mediaRef: elRef,
  src: injectedCurrentSrc,
  srcType: injectedOptions.srcType,
  debug: injectedOptions.debug,
})

const { initializeState } = usePlayerState(injectedInstanceId)
const state = initializeState()
const { muted } = toRefs(state)

// Counted from the options rather than read from the shared state, which the
// provider only fills in once it mounts.
const sourceCount = computed(() =>
  Array.isArray(injectedOptions.src) ? injectedOptions.src.length : 1
)

usePlayerMediaApi({
  id: injectedInstanceId,
  mediaRef: elRef,
})

const { mute, initializeFullscreen } = usePlayerVideoApi({
  id: injectedInstanceId,
  videoRef: elRef,
  playerRef: injectedPlayerRef,
})

const { preload } = usePlayerPlayback({
  id: injectedInstanceId,
  target: elRef,
  options: injectedOptions,
  defaults: videoModePlaybackDefaults,
})

// Lifecycle hooks
onMounted(async () => {
  initialize(injectedOptions.autoplay)
  initializeFullscreen()

  if (injectedOptions.autoplay) {
    mute()
  }
})

onBeforeUnmount(() => {
  // Reset fullscreen target for garbage collection
  state.fullscreenTarget = null
})
</script>

<style>
.magic-player-video {
  position: absolute;
  width: 100%;
  height: 100%;
  inset: 0;
  object-fit: cover;
}
</style>
