import { describe, it, expect, vi, onTestFinished } from 'vitest'
import { render } from 'vitest-browser-vue'
import { page } from 'vitest/browser'
import { defineComponent, nextTick } from 'vue'
import MagicPlayerProvider from '../src/components/MagicPlayerProvider.vue'
import MagicPlayerVideo from '../src/components/MagicPlayerVideo.vue'
import MagicPlayerVideoControls from '../src/components/MagicPlayerVideoControls.vue'
import MagicPlayerOverlay from '../src/components/MagicPlayerOverlay.vue'
import MagicPlayerTimeline from '../src/components/MagicPlayerTimeline.vue'
import MagicPlayerDisplayTime from '../src/components/MagicPlayerDisplayTime.vue'
import { useMagicPlayer } from '../src/composables/useMagicPlayer'
import { PlayerId, TestId } from './enums'

import type { MagicPlayerOptions } from '../src/types'

const VIDEO_SRC =
  'https://stream.mux.com/kj7uNjRztuyNotBkAI55oUeVKSSN1C4ONrIYuYcRKxo/highest.mp4'

const gc = {
  global: {
    components: { MagicPlayerTimeline, MagicPlayerDisplayTime },
  },
}

// Pausing a video that is still starting aborts its play request. The player
// passes that on as an unhandled rejection, which would fail the run.
window.addEventListener('unhandledrejection', (event) => {
  if (event.reason?.errorCode === 'play_promise_aborted') {
    event.preventDefault()
  }
})

function createPlayer(playerId: PlayerId) {
  const opts = {
    src: VIDEO_SRC,
    preload: 'none' as const,
    playback: false as const,
  }
  return defineComponent({
    components: {
      MagicPlayerProvider,
      MagicPlayerVideo,
      MagicPlayerVideoControls,
      MagicPlayerOverlay,
    },
    setup() {
      const api = useMagicPlayer(playerId)
      return { ...api, opts }
    },
    template: `
      <div>
        <span data-test-id="${TestId.Playing}">{{ playing }}</span>
        <span data-test-id="${TestId.Paused}">{{ paused }}</span>
        <span data-test-id="${TestId.Muted}">{{ muted }}</span>
        <span data-test-id="${TestId.Touched}">{{ touched }}</span>
        <span data-test-id="${TestId.Started}">{{ started }}</span>
        <span data-test-id="${TestId.Dragging}">{{ dragging }}</span>
        <button data-test-id="${TestId.PlayBtn}" @click="videoApi.play()">Play</button>
        <button data-test-id="${TestId.PauseBtn}" @click="videoApi.pause()">Pause</button>
        <button data-test-id="${TestId.ToggleBtn}" @click="videoApi.togglePlay()">Toggle</button>
        <button data-test-id="${TestId.MuteBtn}" @click="videoApi.mute()">Mute</button>
        <MagicPlayerProvider id="${playerId}" :options="opts">
          <MagicPlayerVideo />
          <MagicPlayerOverlay />
          <MagicPlayerVideoControls :standalone="true" />
        </MagicPlayerProvider>
      </div>
    `,
  })
}

// Nothing is preloaded, so a skipped-to track stays unloaded until it plays
function renderPlaylist(
  id: PlayerId,
  options: Partial<MagicPlayerOptions> = {},
  overlay = true
) {
  let api: ReturnType<typeof useMagicPlayer> | undefined

  const wrapper = defineComponent({
    components: {
      MagicPlayerProvider,
      MagicPlayerVideo,
      MagicPlayerVideoControls,
      MagicPlayerOverlay,
    },
    setup() {
      api = useMagicPlayer(id)
      // Muted, so the browser lets it start without a user gesture
      api.muted.value = true
      const src = [VIDEO_SRC, `${VIDEO_SRC}?next`]
      return {
        id,
        overlay,
        opts: { src, preload: 'none' as const, ...options },
      }
    },
    template: `
      <div style="width: 320px">
        <MagicPlayerProvider :id="id" :options="opts">
          <MagicPlayerVideo />
          <MagicPlayerOverlay v-if="overlay" />
          <MagicPlayerVideoControls />
        </MagicPlayerProvider>
      </div>
    `,
  })

  render(wrapper, gc)
  return api!
}

function hoverPlayer() {
  document
    .querySelector('.magic-player-provider')!
    .dispatchEvent(new MouseEvent('mouseenter'))
}

function getOverlayButton() {
  return document.querySelector('.magic-player-overlay__button')
}

async function startAndPause(api: ReturnType<typeof useMagicPlayer>) {
  api.videoApi.play()
  await vi.waitFor(() => expect(api.started.value).toBe(true))
  api.videoApi.pause()
  await nextTick()
}

describe('MagicPlayer - Interactions', () => {
  describe('play/pause via buttons', () => {
    it('play button starts playback', async () => {
      const screen = render(createPlayer(PlayerId.IntPlayBtn), gc)
      await nextTick()

      await screen.getByTestId(TestId.PlayBtn).click()
      await nextTick()

      await expect
        .element(page.getByTestId(TestId.Playing))
        .toHaveTextContent('true')
    })

    it('toggle play twice pauses', async () => {
      const screen = render(createPlayer(PlayerId.IntToggleBtn), gc)
      await nextTick()

      await screen.getByTestId(TestId.ToggleBtn).click()
      await nextTick()

      await expect
        .element(page.getByTestId(TestId.Playing))
        .toHaveTextContent('true')

      await screen.getByTestId(TestId.ToggleBtn).click()
      await nextTick()

      await expect
        .element(page.getByTestId(TestId.Paused))
        .toHaveTextContent('true')
    })

    it('mute button toggles mute', async () => {
      const screen = render(createPlayer(PlayerId.IntMuteBtn), gc)
      await nextTick()

      await screen.getByTestId(TestId.MuteBtn).click()
      await nextTick()

      await expect
        .element(page.getByTestId(TestId.Muted))
        .toHaveTextContent('true')
    })
  })

  describe('overlay interaction', () => {
    it('overlay renders and is clickable', async () => {
      render(createPlayer(PlayerId.IntOverlayRender), gc)
      await nextTick()

      const overlay = document.querySelector('.magic-player-overlay')
      expect(overlay).not.toBeNull()
    })
  })

  describe('controls after a skip', () => {
    it('a paused player keeps the play button', async () => {
      const api = renderPlaylist(PlayerId.IntSkipPaused)
      await startAndPause(api)

      api.next()
      await nextTick()
      expect(api.skipping.value).toBe(true)
      expect(getOverlayButton()).not.toBeNull()
    })

    it('a playing player hides the button until the next track plays', async () => {
      const api = renderPlaylist(PlayerId.IntSkipPlaying)
      api.videoApi.play()
      await vi.waitFor(() => expect(api.started.value).toBe(true))

      api.next()
      await nextTick()
      expect(api.skipping.value).toBe(true)
      expect(getOverlayButton()).toBeNull()
    })

    it('a pause during the skip brings the play button back', async () => {
      const api = renderPlaylist(PlayerId.IntSkipThenPause)
      api.videoApi.play()
      await vi.waitFor(() => expect(api.started.value).toBe(true))

      api.next()
      await nextTick()
      api.videoApi.pause()
      await nextTick()
      expect(getOverlayButton()).not.toBeNull()
    })

    it('the video controls can pause during the skip', async () => {
      const api = renderPlaylist(PlayerId.IntSkipControls, {}, false)
      api.videoApi.play()
      await vi.waitFor(() => expect(api.started.value).toBe(true))

      api.next()
      await nextTick()
      document
        .querySelector<HTMLButtonElement>(
          '.magic-player-video-controls button'
        )!
        .click()
      expect(api.playing.value).toBe(false)
      expect(api.paused.value).toBe(true)
    })

    it('a track that fails to load brings the play button back', async () => {
      const onError = (event: ErrorEvent) => event.preventDefault()
      window.addEventListener('error', onError)
      onTestFinished(() => window.removeEventListener('error', onError))

      const api = renderPlaylist(PlayerId.IntSkipFailed, {
        src: [VIDEO_SRC, 'data:video/mp4,'],
      })
      api.videoApi.play()
      await vi.waitFor(() => expect(api.started.value).toBe(true))

      api.next()
      await nextTick()
      expect(api.skipping.value).toBe(true)
      await vi.waitFor(() => expect(api.skipping.value).toBe(false))
      await nextTick()
      expect(api.playing.value).toBe(false)
      expect(getOverlayButton()).not.toBeNull()
    })

    it('prev() after the last track has ended stays paused', async () => {
      const api = renderPlaylist(PlayerId.IntSkipLastEnded, {
        preload: 'metadata',
      })
      api.goTo(1)
      await nextTick()
      api.videoApi.play()
      await vi.waitFor(
        () => expect(api.currentTime.value).toBeGreaterThan(0),
        10000
      )
      api.videoApi.seek(api.duration.value - 0.2)
      await vi.waitFor(() => expect(api.ended.value).toBe(true), 5000)
      expect(api.paused.value).toBe(true)

      api.prev()
      await nextTick()
      expect(api.skipping.value).toBe(true)
      await vi.waitFor(() => expect(api.skipping.value).toBe(false), 5000)
      expect(api.playing.value).toBe(false)
    }, 30000)

    it('a paused player with autoplay shows the play button on hover', async () => {
      const api = renderPlaylist(PlayerId.IntSkipAutoplay, { autoplay: true })
      await startAndPause(api)

      api.next()
      hoverPlayer()
      await nextTick()
      expect(getOverlayButton()).not.toBeNull()
    })

    it('a paused player with autoplay shows the controls on hover', async () => {
      const api = renderPlaylist(
        PlayerId.IntSkipAutoplayControls,
        { autoplay: true },
        false
      )
      await startAndPause(api)

      api.next()
      hoverPlayer()
      await nextTick()
      await expect
        .element(
          page.elementLocator(
            document.querySelector('.magic-player-video-controls__bar')!
          )
        )
        .toBeVisible()
    })
  })

  describe('spinner while buffering', () => {
    // The pointer stays off the player, so only the spinner brings the overlay
    async function startPlaying(id: PlayerId) {
      const api = renderPlaylist(id)
      api.videoApi.play()
      await vi.waitFor(() => expect(api.started.value).toBe(true))
      await vi.waitFor(() => expect(getOverlayButton()).toBeNull())
      expect(
        document.querySelector<HTMLElement>('.magic-player-overlay')!.dataset
          .hover
      ).toBe('false')
      return api
    }

    function dispatchMediaEvent(type: string) {
      document.querySelector('video')!.dispatchEvent(new Event(type))
    }

    function getSpinner() {
      return document.querySelector('.magic-player-overlay__button circle')
    }

    it('shows while the media buffers', async () => {
      const api = await startPlaying(PlayerId.IntBuffering)

      dispatchMediaEvent('waiting')
      await nextTick()
      expect(api.playing.value).toBe(true)
      expect(getSpinner()).not.toBeNull()
    })

    it('hides once the media plays on', async () => {
      await startPlaying(PlayerId.IntBufferingEnds)

      dispatchMediaEvent('waiting')
      await nextTick()
      dispatchMediaEvent('playing')
      await vi.waitFor(() => expect(getOverlayButton()).toBeNull())
    })

    it('stays when the media buffers again right away', async () => {
      const api = await startPlaying(PlayerId.IntBufferingAgain)
      // The download pausing would end the buffering faked here
      const stop = (event: Event) => event.stopPropagation()
      window.addEventListener('suspend', stop, true)
      onTestFinished(() => window.removeEventListener('suspend', stop, true))

      dispatchMediaEvent('waiting')
      await nextTick()
      dispatchMediaEvent('playing')
      await nextTick()
      dispatchMediaEvent('waiting')
      // Past the delay that keeps the spinner up once buffering ends
      await new Promise((resolve) => setTimeout(resolve, 600))
      expect(api.waiting.value).toBe(true)
      expect(getSpinner()).not.toBeNull()
    })
  })

  describe('provider pointer events', () => {
    it('pointerdown on provider sets touched=true', async () => {
      render(createPlayer(PlayerId.IntProviderTouch), gc)
      await nextTick()

      const provider = document.querySelector(
        '.magic-player-provider'
      ) as HTMLElement
      provider.dispatchEvent(
        new PointerEvent('pointerdown', {
          bubbles: true,
          isPrimary: true,
        })
      )
      await nextTick()

      await expect
        .element(page.getByTestId(TestId.Touched))
        .toHaveTextContent('true')
    })
  })

  describe('controls visibility', () => {
    it('standalone controls are always visible', async () => {
      render(createPlayer(PlayerId.IntStandaloneVisible), gc)
      await nextTick()

      const bar = document.querySelector(
        '.magic-player-video-controls__bar'
      ) as HTMLElement
      expect(bar.style.display).not.toBe('none')
    })
  })

  describe('timeline scrubbing', () => {
    it('pointerdown on timeline target initiates drag', async () => {
      render(createPlayer(PlayerId.IntTimelineDrag), gc)
      await nextTick()

      const target = document.querySelector(
        '.magic-player-timeline__target'
      ) as HTMLElement

      target.dispatchEvent(
        new PointerEvent('pointerdown', {
          bubbles: true,
          isPrimary: true,
          clientX: 50,
          clientY: 10,
        })
      )
      await nextTick()

      await expect
        .element(page.getByTestId(TestId.Dragging))
        .toHaveTextContent('true')

      // Cleanup
      document.dispatchEvent(
        new PointerEvent('pointerup', {
          bubbles: true,
          isPrimary: true,
        })
      )
    })

    it('pointerup ends drag', async () => {
      render(createPlayer(PlayerId.IntTimelineDragend), gc)
      await nextTick()

      const target = document.querySelector(
        '.magic-player-timeline__target'
      ) as HTMLElement

      target.dispatchEvent(
        new PointerEvent('pointerdown', {
          bubbles: true,
          isPrimary: true,
          clientX: 50,
          clientY: 10,
        })
      )
      await nextTick()

      document.dispatchEvent(
        new PointerEvent('pointerup', {
          bubbles: true,
          isPrimary: true,
        })
      )
      await nextTick()

      await expect
        .element(page.getByTestId(TestId.Dragging))
        .toHaveTextContent('false')
    })
  })

  describe('video element interaction', () => {
    it('video element exists inside provider', async () => {
      render(createPlayer(PlayerId.IntVideoEl), gc)
      await nextTick()

      const video = document.querySelector(
        '.magic-player-video'
      ) as HTMLVideoElement
      expect(video).not.toBeNull()
      expect(video.tagName).toBe('VIDEO')
      expect(video.hasAttribute('playsinline')).toBe(true)
    })

    it('play sets started via media events when loaded', async () => {
      const opts = {
        src: VIDEO_SRC,
        preload: 'auto' as const,
        playback: false as const,
      }
      const wrapper = defineComponent({
        components: {
          MagicPlayerProvider,
          MagicPlayerVideo,
          MagicPlayerVideoControls,
        },
        setup() {
          const api = useMagicPlayer(PlayerId.IntMediaStart)
          return { ...api, opts }
        },
        template: `
          <div>
            <button data-test-id="${TestId.Play}" @click="videoApi.play()">Play</button>
            <span data-test-id="${TestId.Loaded}">{{ loaded }}</span>
            <span data-test-id="${TestId.Started}">{{ started }}</span>
            <span data-test-id="${TestId.Playing}">{{ playing }}</span>
            <MagicPlayerProvider id="${PlayerId.IntMediaStart}" :options="opts">
              <MagicPlayerVideo />
              <MagicPlayerVideoControls :standalone="true" />
            </MagicPlayerProvider>
          </div>
        `,
      })

      const screen = render(wrapper, gc)

      // Wait for media to load
      await expect
        .element(page.getByTestId(TestId.Loaded), { timeout: 10000 })
        .toHaveTextContent('true')

      // Play via trusted click
      await screen.getByTestId(TestId.Play).click()

      // Wait for started (media 'playing' event)
      await expect
        .element(page.getByTestId(TestId.Started), { timeout: 5000 })
        .toHaveTextContent('true')

      await expect
        .element(page.getByTestId(TestId.Playing))
        .toHaveTextContent('true')
    }, 20000)
  })
})
