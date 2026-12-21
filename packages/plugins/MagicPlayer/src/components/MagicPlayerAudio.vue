<template>
  <audio ref="el" class="magic-player-audio" />
</template>

<script lang="ts" setup>
import {
  computed,
  inject,
  onBeforeUnmount,
  onMounted,
  toRefs,
  useTemplateRef,
  watch,
} from 'vue'
import {
  defaultWindow,
  useElementVisibility,
  useEventListener,
} from '@vueuse/core'
import { useMagicError } from '@maas/vue-equipment/plugins/MagicError'
import { usePlayerAudioApi } from '../composables/private/usePlayerAudioApi'
import { usePlayerMediaApi } from '../composables/private/usePlayerMediaApi'
import { usePlayerAutoPause } from '../composables/private/usePlayerAutoPause'
import { usePlayerRuntime } from '../composables/private/usePlayerRuntime'
import { usePlayerState } from '../composables/private/usePlayerState'
import { audioModePlaybackDefaults } from '../utils/playbackDefaults'
import {
  MagicPlayerCurrentSrcKey,
  MagicPlayerInstanceId,
  MagicPlayerOptionsKey,
  MagicPlayerRef,
} from '../symbols'

import type { UseMagicErrorReturn } from '@maas/vue-equipment/plugins/MagicError'

const magicError: UseMagicErrorReturn = useMagicError({
  prefix: 'MagicPlayer',
  source: 'MagicPlayerAudio',
})

const injectedInstanceId = inject(MagicPlayerInstanceId, undefined)
const injectedOptions = inject(MagicPlayerOptionsKey, undefined)
const injectedPlayerRef = inject(MagicPlayerRef, undefined)
const injectedCurrentSrc = inject(MagicPlayerCurrentSrcKey, undefined)

let cancelFocus: (() => void) | undefined = undefined
let cancelBlur: (() => void) | undefined = undefined

magicError.assert(injectedInstanceId, {
  message: 'MagicPlayerAudio must be used within a MagicPlayerProvider',
  errorCode: 'missing_instance_id',
})

magicError.assert(injectedOptions, {
  message: 'MagicPlayerAudio must be used within a MagicPlayerProvider',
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

usePlayerMediaApi({
  id: injectedInstanceId,
  mediaRef: elRef,
})

const { play } = usePlayerAudioApi({
  id: injectedInstanceId,
})

const { initializeState } = usePlayerState(injectedInstanceId)
const state = initializeState()
const { started, loaded } = toRefs(state)

const { autoPause, autoResume } = usePlayerAutoPause({
  id: injectedInstanceId,
})

// Lifecycle hooks and listeners
const isVisible = useElementVisibility(injectedPlayerRef)

const manageWindow = computed(() => {
  const playbackOptions = injectedOptions.playback ?? audioModePlaybackDefaults
  return playbackOptions !== false && playbackOptions?.includes('window')
})

const manageViewport = computed(() => {
  const playbackOptions = injectedOptions.playback ?? audioModePlaybackDefaults
  return playbackOptions !== false && playbackOptions?.includes('viewport')
})

function onWindowFocus() {
  if (isVisible.value) {
    autoResume()
  }
}

if (manageWindow.value) {
  cancelFocus = useEventListener(defaultWindow, 'focus', onWindowFocus)
  cancelBlur = useEventListener(defaultWindow, 'blur', autoPause)
}

if (manageViewport.value) {
  watch(isVisible, (value) => {
    if (value) {
      autoResume()
    } else {
      autoPause()
    }

    if (value && injectedOptions.autoplay && !started.value) {
      play()
    }
  })
}

if (!manageViewport.value) {
  watch(
    loaded,
    (value) => {
      if (value && !started.value && injectedOptions.autoplay) {
        play()
      }
    },
    { once: true }
  )
}

onMounted(() => {
  initialize()
})

onBeforeUnmount(() => {
  cancelFocus?.()
  cancelBlur?.()
})
</script>

<style>
.magic-player-audio {
  width: 100%;
}
</style>
