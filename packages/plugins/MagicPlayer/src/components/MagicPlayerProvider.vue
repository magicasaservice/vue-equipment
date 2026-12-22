<template>
  <div
    ref="player"
    class="magic-player-provider"
    :data-id="id"
    :data-mode="state.options.mode"
    :data-fullscreen="fullscreen"
    :data-touched="touched"
    :data-playing="playing"
    :data-paused="paused"
    :data-started="started"
    :data-waiting="waiting"
    :data-loaded="loaded"
    :data-muted="muted"
    @mouseenter="onMouseenter"
    @mouseleave="onMouseleave"
    @pointerdown="onPointerdown"
  >
    <slot />
  </div>
</template>

<script lang="ts" setup>
import {
  computed,
  onMounted,
  provide,
  toRefs,
  useTemplateRef,
  watch,
} from 'vue'
import { usePlayerState } from '../composables/private/usePlayerState'
import { usePlayerPlaylistApi } from '../composables/private/usePlayerPlaylistApi'
import {
  MagicPlayerCurrentSrcKey,
  MagicPlayerInstanceId,
  MagicPlayerOptionsKey,
  MagicPlayerRef,
} from '../symbols'
import { usePlayerEmitter } from '../composables/private/usePlayerEmitter'
import { usePlayerProvider } from '../composables/private/usePlayerProvider'

import type { MaybeRef } from 'vue'

import type { MagicPlayerOptions } from '../types'

interface MagicPlayerProps {
  id: MaybeRef<string>
  options?: MagicPlayerOptions
}

const { id, options } = defineProps<MagicPlayerProps>()

const { initializeState } = usePlayerState(id)

// Normalize src into an array
function toSrcs(src: string | string[] = '') {
  return Array.isArray(src) ? src : [src]
}

const srcs = toSrcs(options?.src)

// A state kept through useMagicPlayer continues after a remount, but only with
// the same source. With another one, the player starts from the beginning.
const keptSrcs = toSrcs(initializeState().options.src)
const isOtherSrc =
  keptSrcs.some(Boolean) &&
  (keptSrcs.length !== srcs.length ||
    keptSrcs.some((src, index) => src !== srcs[index]))

const state = initializeState(options)

if (isOtherSrc) {
  state.playing = false
  state.paused = false
  state.started = false
  state.ended = false
  state.currentTime = 0
  state.duration = 0
  state.scrubbedPercentage = 0
  state.playlistIndex = 0
  state.skipping = false
}

watch(
  () => options,
  (value) => {
    initializeState(value)
  },
  { deep: true }
)

const {
  playing,
  paused,
  started,
  waiting,
  muted,
  loaded,
  fullscreen,
  touched,
} = toRefs(state)

// Set playlist state
state.loop = state.options.loop

// A component reading the playlist beside the provider renders after the
// provider’s setup on the server, but before it in the browser. The server
// never mounts, so writing the count once the provider has mounted gives
// every reader, inside the slot or beside it, the same first render.
onMounted(() => {
  state.playlistCount = srcs.length
})

const currentSrc = computed(() => srcs[state.playlistIndex] ?? '')

const { next } = usePlayerPlaylistApi({ id })

// Auto-advance to next track when the current track ends
watch(
  () => state.ended,
  (value) => {
    if (value && state.playlistCount > 1) {
      next()
    }
  }
)

const { onMouseenter, onMouseleave, onPointerdown } = usePlayerProvider(id)

// Lifecycle hooks
const playerRef = useTemplateRef('player')
const { initializeEmitter } = usePlayerEmitter({ id })

onMounted(() => {
  initializeEmitter()
})

provide(MagicPlayerInstanceId, id)
provide(MagicPlayerOptionsKey, state.options)
provide(MagicPlayerRef, playerRef)
provide(MagicPlayerCurrentSrcKey, currentSrc)
</script>

<style>
.magic-player-provider {
  position: relative;
  width: 100%;
}

.magic-player-provider[data-mode='video'] {
  overflow: hidden;
  height: var(--magic-player-provider-height, auto);
  aspect-ratio: var(--magic-player-provider-aspect-ratio, 16 / 9);
  background: var(--magic-player-provider-background, #000);
}

.magic-player-provider[data-loaded='true'][data-mode='video'] {
  --magic-player-provider-background: transparent;
}

.magic-player-provider[data-mode='audio'] {
  position: relative;
  width: 100%;
}
</style>
