<template>
  <audio ref="el" class="magic-player-audio" :preload="preload" />
</template>

<script lang="ts" setup>
import { computed, inject, onMounted, useTemplateRef } from 'vue'
import { useMagicError } from '@maas/vue-equipment/plugins/MagicError'
import { usePlayerMediaApi } from '../composables/private/usePlayerMediaApi'
import { usePlayerPlayback } from '../composables/private/usePlayerPlayback'
import { usePlayerRuntime } from '../composables/private/usePlayerRuntime'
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

magicError.assert(injectedInstanceId, {
  message: 'MagicPlayerAudio must be used within a MagicPlayerProvider',
  errorCode: 'missing_instance_id',
})

magicError.assert(injectedOptions, {
  message: 'MagicPlayerAudio must be used within a MagicPlayerProvider',
  errorCode: 'missing_options',
})

const elRef = useTemplateRef('el')

// Autoplay can wait for the first data, which `preload: 'none'` never loads,
// and in WebKit neither does `metadata`
const preload = computed(() =>
  injectedOptions.autoplay ? 'auto' : injectedOptions.preload
)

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

usePlayerPlayback({
  id: injectedInstanceId,
  target: injectedPlayerRef,
  options: injectedOptions,
  defaults: audioModePlaybackDefaults,
})

// Lifecycle hooks
onMounted(() => {
  initialize(injectedOptions.autoplay)
})
</script>

<style>
.magic-player-audio {
  width: 100%;
}
</style>
