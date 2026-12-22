import { beforeEach, describe, it, expect, vi, onTestFinished } from 'vitest'
import { render } from 'vitest-browser-vue'
import { page, userEvent } from 'vitest/browser'
import { computed, defineComponent, nextTick, onMounted, ref } from 'vue'
import MagicPlayerProvider from '../src/components/MagicPlayerProvider.vue'
import MagicPlayerVideo from '../src/components/MagicPlayerVideo.vue'
import MagicPlayerAudio from '../src/components/MagicPlayerAudio.vue'
import MagicPlayerVideoControls from '../src/components/MagicPlayerVideoControls.vue'
import MagicPlayerTimeline from '../src/components/MagicPlayerTimeline.vue'
import MagicPlayerDisplayTime from '../src/components/MagicPlayerDisplayTime.vue'
import { useMagicPlayer } from '../src/composables/useMagicPlayer'
import { PlayerId, TestId } from './enums'

import type { Ref } from 'vue'
import type { MagicPlayerOptions } from '../src/types'

const VIDEO_SRC =
  'https://stream.mux.com/kj7uNjRztuyNotBkAI55oUeVKSSN1C4ONrIYuYcRKxo/highest.mp4'
const HLS_SRC =
  'https://stream.mux.com/kj7uNjRztuyNotBkAI55oUeVKSSN1C4ONrIYuYcRKxo.m3u8'

const gc = {
  global: {
    components: { MagicPlayerTimeline, MagicPlayerDisplayTime },
  },
}

// The state lives in the parent, so it outlives the player when `show` hides it
function createPlayer(
  id: PlayerId,
  options: Partial<MagicPlayerOptions> = {},
  show = ref(true)
) {
  const opts = { src: VIDEO_SRC, preload: 'none' as const, ...options }

  return defineComponent({
    components: {
      MagicPlayerProvider,
      MagicPlayerVideo,
      MagicPlayerVideoControls,
    },
    setup() {
      const api = useMagicPlayer(id)
      api.muted.value = true
      return { ...api, opts, show }
    },
    template: `
      <div>
        <button data-test-id="${TestId.Play}" @click="videoApi.play()">Play</button>
        <button data-test-id="${TestId.Pause}" @click="videoApi.pause()">Pause</button>
        <button data-test-id="${TestId.Toggle}" @click="videoApi.togglePlay()">Toggle</button>
        <button data-test-id="${TestId.PlaylistNext}" @click="next()">Next</button>
        <span data-test-id="${TestId.Playing}">{{ playing }}</span>
        <span data-test-id="${TestId.Paused}">{{ paused }}</span>
        <div v-if="show" style="width: 320px">
          <MagicPlayerProvider id="${id}" :options="opts">
            <MagicPlayerVideo />
            <MagicPlayerVideoControls :standalone="true" />
          </MagicPlayerProvider>
        </div>
      </div>
    `,
  })
}

function createAudioPlayer(
  id: PlayerId,
  options: Partial<MagicPlayerOptions> = {}
) {
  const opts = {
    src: VIDEO_SRC,
    mode: 'audio' as const,
    preload: 'auto' as const,
    ...options,
  }

  return defineComponent({
    components: { MagicPlayerProvider, MagicPlayerAudio },
    setup() {
      return { opts }
    },
    template: `
      <MagicPlayerProvider id="${id}" :options="opts">
        <MagicPlayerAudio />
      </MagicPlayerProvider>
    `,
  })
}

function getVideo() {
  return document.querySelector<HTMLVideoElement>('.magic-player-video')!
}

function getAudio() {
  return document.querySelector<HTMLAudioElement>('.magic-player-audio')!
}

// Clicks without awaiting the browser, so no media event gets in between
function clickNow(testId: TestId) {
  document
    .querySelector<HTMLButtonElement>(`[data-test-id="${testId}"]`)!
    .click()
}

async function startBuffering() {
  await page.getByTestId(TestId.Play).click()
  await vi.waitFor(() => expect(getVideo().paused).toBe(false))
  getVideo().dispatchEvent(new Event('waiting'))
  await nextTick()
}

function settle() {
  return new Promise((resolve) => setTimeout(resolve, 300))
}

async function moveOutOfView() {
  getVideo().parentElement!.style.translate = '0 300vh'
  await settle()
}

async function moveIntoView() {
  getVideo().parentElement!.style.translate = 'none'
  await settle()
}

// Pausing a video that is still starting aborts its play request. The player
// passes that on as an unhandled rejection, which would fail the run.
window.addEventListener('unhandledrejection', (event) => {
  if (event.reason?.errorCode === 'play_promise_aborted') {
    event.preventDefault()
  }
})

describe('MagicPlayer - Playback', () => {
  describe('while buffering', () => {
    it('playing stays true', async () => {
      render(createPlayer(PlayerId.PbPlayingBuffering), gc)
      await startBuffering()

      await expect
        .element(page.getByTestId(TestId.Playing))
        .toHaveTextContent('true')
    })

    it('pause stops the video', async () => {
      render(createPlayer(PlayerId.PbPauseBuffering), gc)
      await startBuffering()

      await page.getByTestId(TestId.Pause).click()
      await nextTick()

      expect(getVideo().paused).toBe(true)
    })

    it('togglePlay stops the video', async () => {
      render(createPlayer(PlayerId.PbToggleBuffering), gc)
      await startBuffering()

      await page.getByTestId(TestId.Toggle).click()
      await nextTick()

      expect(getVideo().paused).toBe(true)
      await expect
        .element(page.getByTestId(TestId.Paused))
        .toHaveTextContent('true')
    })

    it('window blur pauses and window focus resumes', async () => {
      render(createPlayer(PlayerId.PbWindowBuffering), gc)
      await startBuffering()

      window.dispatchEvent(new Event('blur'))
      await nextTick()
      expect(getVideo().paused).toBe(true)

      await settle()
      window.dispatchEvent(new Event('focus'))
      await nextTick()
      expect(getVideo().paused).toBe(false)
    })

    it('dragging the timeline resumes afterwards', async () => {
      render(createPlayer(PlayerId.PbDragBuffering), gc)
      await startBuffering()

      const timeline = document.querySelector('.magic-player-timeline__target')!
      const init = { bubbles: true, isPrimary: true, pointerId: 1 }
      timeline.dispatchEvent(new PointerEvent('pointerdown', init))
      await nextTick()
      expect(getVideo().paused).toBe(true)

      document.dispatchEvent(new PointerEvent('pointerup', init))
      await settle()
      expect(getVideo().paused).toBe(false)
    })
  })

  describe('in quick succession', () => {
    it('pause right after play stays paused', async () => {
      render(createPlayer(PlayerId.PbPauseStarting), gc)
      const play = vi.spyOn(getVideo(), 'play')

      clickNow(TestId.Play)
      await nextTick()
      clickNow(TestId.Pause)
      await settle()

      expect(getVideo().paused).toBe(true)
      expect(play).toHaveBeenCalledTimes(1)
      await expect
        .element(page.getByTestId(TestId.Paused))
        .toHaveTextContent('true')
    })

    it('play right after pause keeps playing', async () => {
      render(createPlayer(PlayerId.PbPlayAgain), gc)

      clickNow(TestId.Play)
      await nextTick()
      clickNow(TestId.Pause)
      await nextTick()
      clickNow(TestId.Play)
      await settle()

      expect(getVideo().paused).toBe(false)
      await expect
        .element(page.getByTestId(TestId.Paused))
        .toHaveTextContent('false')
    })

    it('pausing a video that is still starting reports the aborted request', async () => {
      const onError = vi.spyOn(console, 'error').mockImplementation(() => {})
      const onRejection = vi.fn((event: PromiseRejectionEvent) =>
        event.preventDefault()
      )
      window.addEventListener('unhandledrejection', onRejection)
      onTestFinished(() => {
        window.removeEventListener('unhandledrejection', onRejection)
        onError.mockRestore()
      })
      render(createPlayer(PlayerId.PbAborted), gc)

      clickNow(TestId.Play)
      await nextTick()
      clickNow(TestId.Pause)

      await vi.waitFor(() => expect(onRejection).toHaveBeenCalled())
      expect(onRejection.mock.calls[0]?.[0].reason.errorCode).toBe(
        'play_promise_aborted'
      )
    })
  })

  describe('outside of the api', () => {
    it('paused follows the video element', async () => {
      render(createPlayer(PlayerId.PbNative), gc)
      await page.getByTestId(TestId.Play).click()
      await settle()

      getVideo().pause()
      await expect
        .element(page.getByTestId(TestId.Paused))
        .toHaveTextContent('true')

      getVideo()
        .play()
        .catch(() => {})
      await expect
        .element(page.getByTestId(TestId.Paused))
        .toHaveTextContent('false')
    })

    it('window focus leaves a paused video paused', async () => {
      render(createPlayer(PlayerId.PbWindowPaused), gc)
      await startBuffering()
      await page.getByTestId(TestId.Pause).click()

      window.dispatchEvent(new Event('blur'))
      await settle()
      window.dispatchEvent(new Event('focus'))
      await settle()

      expect(getVideo().paused).toBe(true)
    })

    it('a pause on the element itself outlasts window focus', async () => {
      render(createPlayer(PlayerId.PbWindowNative), gc)
      await page.getByTestId(TestId.Play).click()
      await vi.waitFor(() => expect(getVideo().paused).toBe(false))

      window.dispatchEvent(new Event('blur'))
      await settle()
      await getVideo().play()
      getVideo().pause()
      await settle()

      window.dispatchEvent(new Event('focus'))
      await settle()
      expect(getVideo().paused).toBe(true)
    })
  })

  describe('after a rejected play', () => {
    it('togglePlay starts the video', async () => {
      const onError = vi.spyOn(console, 'error').mockImplementation(() => {})
      const onRejection = vi.fn((event: Event) => event.preventDefault())
      window.addEventListener('unhandledrejection', onRejection)
      onTestFinished(() => {
        window.removeEventListener('unhandledrejection', onRejection)
        onError.mockRestore()
      })
      render(createPlayer(PlayerId.PbRejected), gc)
      await page.getByTestId(TestId.Play).click()
      await vi.waitFor(() => expect(getVideo().paused).toBe(false))
      await page.getByTestId(TestId.Pause).click()

      vi.spyOn(getVideo(), 'play').mockRejectedValueOnce(
        new DOMException('Blocked', 'NotAllowedError')
      )
      await page.getByTestId(TestId.Play).click()
      await vi.waitFor(() => expect(onRejection).toHaveBeenCalled())
      await expect
        .element(page.getByTestId(TestId.Paused))
        .toHaveTextContent('true')

      await page.getByTestId(TestId.Toggle).click()
      await vi.waitFor(() => expect(getVideo().paused).toBe(false))
    })
  })

  describe('after a remount', () => {
    async function playFor(seconds: number) {
      await page.getByTestId(TestId.Play).click()
      await vi.waitFor(
        () => expect(getVideo().currentTime).toBeGreaterThan(seconds),
        { timeout: 10000 }
      )
    }

    async function remount(show: Ref<boolean>) {
      show.value = false
      await settle()
      show.value = true
      await nextTick()
    }

    it('a playing video plays on where it left off', async () => {
      const show = ref(true)
      render(createPlayer(PlayerId.PbRemountPlaying, {}, show), gc)
      await playFor(1)
      const left = getVideo().currentTime

      await remount(show)

      await vi.waitFor(() => expect(getVideo().paused).toBe(false))
      expect(getVideo().currentTime).toBeGreaterThan(left - 0.5)
    })

    it('a paused video stays paused where it left off', async () => {
      const show = ref(true)
      render(createPlayer(PlayerId.PbRemountPaused, {}, show), gc)
      await playFor(1)
      await page.getByTestId(TestId.Pause).click()
      await settle()
      const left = getVideo().currentTime

      await remount(show)
      await settle()

      expect(getVideo().paused).toBe(true)
      expect(getVideo().currentTime).toBeCloseTo(left, 1)
    })

    it('another video under the same id starts from the beginning', async () => {
      const src = ref(VIDEO_SRC)
      let api: ReturnType<typeof useMagicPlayer>

      // The key swaps in a new player for the other video, the parent keeps
      // the state
      const player = defineComponent({
        components: { MagicPlayerProvider, MagicPlayerVideo },
        setup() {
          api = useMagicPlayer(PlayerId.PbRemountOtherSrc)
          api.muted.value = true
          const opts = computed(() => ({ src: src.value, preload: 'none' }))
          return { ...api, opts }
        },
        template: `
          <div style="width: 320px">
            <button data-test-id="${TestId.Play}" @click="videoApi.play()">Play</button>
            <MagicPlayerProvider :key="opts.src" id="${PlayerId.PbRemountOtherSrc}" :options="opts">
              <MagicPlayerVideo />
            </MagicPlayerProvider>
          </div>
        `,
      })

      render(player, gc)
      await playFor(1)

      src.value = `${VIDEO_SRC}?other`
      await settle()

      expect(api!.playing.value).toBe(false)
      expect(api!.currentTime.value).toBe(0)
      expect(getVideo().paused).toBe(true)
      expect(getVideo().currentTime).toBe(0)
    })

    it('a volume set before mount applies', async () => {
      const player = defineComponent({
        components: { MagicPlayerProvider, MagicPlayerVideo },
        setup() {
          const { volume } = useMagicPlayer(PlayerId.PbMountVolume)
          volume.value = 0.5
        },
        template: `
          <MagicPlayerProvider id="${PlayerId.PbMountVolume}" :options="{ src: '${VIDEO_SRC}', preload: 'none' }">
            <MagicPlayerVideo />
          </MagicPlayerProvider>
        `,
      })
      render(player)
      await nextTick()

      expect(getVideo().volume).toBe(0.5)
    })
  })

  describe('in a playlist', () => {
    async function startPlaylist(
      id: PlayerId,
      preload: MagicPlayerOptions['preload'] = 'metadata'
    ) {
      render(
        createPlayer(id, {
          src: [VIDEO_SRC, `${VIDEO_SRC}?next`, `${VIDEO_SRC}?last`],
          preload,
        }),
        gc
      )
      await page.getByTestId(TestId.Play).click()
      await vi.waitFor(
        () => expect(getVideo().currentTime).toBeGreaterThan(0),
        { timeout: 5000 }
      )
    }

    async function nextSourceLoaded() {
      await vi.waitFor(
        () => expect(getVideo().readyState).toBeGreaterThanOrEqual(2),
        { timeout: 5000 }
      )
      await settle()
    }

    it('next() while buffering plays the next source', async () => {
      render(
        createPlayer(PlayerId.PbPlaylistBuffering, {
          src: [VIDEO_SRC, `${VIDEO_SRC}?next`],
          preload: 'metadata',
        }),
        gc
      )
      await startBuffering()

      await page.getByTestId(TestId.PlaylistNext).click()
      await vi.waitFor(() => expect(getVideo().paused).toBe(false), {
        timeout: 5000,
      })
    })

    it('a track that ends plays the next source', async () => {
      render(
        createPlayer(PlayerId.PbPlaylistEnded, {
          src: [VIDEO_SRC, `${VIDEO_SRC}?next`],
          preload: 'metadata',
        }),
        gc
      )
      await page.getByTestId(TestId.Play).click()
      await vi.waitFor(
        () => expect(getVideo().currentTime).toBeGreaterThan(0),
        { timeout: 5000 }
      )

      getVideo().currentTime = getVideo().duration - 0.2
      await vi.waitFor(() => expect(getVideo().src).toContain('?next'), {
        timeout: 5000,
      })

      await vi.waitFor(
        () => {
          expect(getVideo().paused).toBe(false)
          expect(getVideo().currentTime).toBeGreaterThan(0)
        },
        { timeout: 5000 }
      )
    }, 20000)

    it.each([
      { id: PlayerId.PbPlaylistPause, testId: TestId.Pause },
      { id: PlayerId.PbPlaylistToggle, testId: TestId.Toggle },
    ])('$testId during a skip stays paused', async ({ id, testId }) => {
      await startPlaylist(id)

      clickNow(TestId.PlaylistNext)
      await nextTick()
      clickNow(testId)
      await nextSourceLoaded()

      expect(getVideo().paused).toBe(true)
      await expect
        .element(page.getByTestId(TestId.Playing))
        .toHaveTextContent('false')
    })

    it('window blur during a skip pauses and window focus resumes', async () => {
      await startPlaylist(PlayerId.PbPlaylistWindow)

      clickNow(TestId.PlaylistNext)
      await nextTick()
      window.dispatchEvent(new Event('blur'))
      await nextSourceLoaded()
      expect(getVideo().paused).toBe(true)

      window.dispatchEvent(new Event('focus'))
      await vi.waitFor(() => expect(getVideo().paused).toBe(false))
    })

    it('next() while a track is still starting plays the next source', async () => {
      render(
        createPlayer(PlayerId.PbPlaylistStarting, {
          src: [VIDEO_SRC, `${VIDEO_SRC}?next`],
          preload: 'metadata',
        }),
        gc
      )

      clickNow(TestId.Play)
      await nextTick()
      clickNow(TestId.PlaylistNext)
      await nextTick()
      expect(getVideo().src).toContain('?next')

      await nextSourceLoaded()
      expect(getVideo().paused).toBe(false)
    })

    it('next() plays the next source without preloading', async () => {
      await startPlaylist(PlayerId.PbPlaylistPreloadNone, 'none')

      clickNow(TestId.PlaylistNext)
      await nextTick()
      await nextSourceLoaded()

      expect(getVideo().src).toContain('?next')
      expect(getVideo().paused).toBe(false)
    })

    it('skipping twice in a row keeps playing', async () => {
      await startPlaylist(PlayerId.PbPlaylistTwice)

      clickNow(TestId.PlaylistNext)
      await nextTick()
      clickNow(TestId.PlaylistNext)
      await nextSourceLoaded()

      expect(getVideo().src).toContain('?last')
      expect(getVideo().paused).toBe(false)
    })
  })

  it('pause before an autoplay video has loaded keeps it paused', async () => {
    const id = PlayerId.PbVideoPauseEarly
    render(
      createPlayer(id, { autoplay: true, playback: false, preload: 'auto' }),
      gc
    )
    clickNow(TestId.Pause)

    await vi.waitFor(
      () => expect(getVideo().readyState).toBeGreaterThanOrEqual(2),
      { timeout: 5000 }
    )
    await settle()
    expect(getVideo().paused).toBe(true)
  })

  describe('audio autoplay', () => {
    const native = { src: VIDEO_SRC, srcType: 'native' as const }
    const hls = { src: HLS_SRC, srcType: 'hls' as const }
    const windowOnly = ['window' as const]

    // Browsers only autoplay audio, even muted, once the user has interacted
    beforeEach(() => userEvent.click(document.documentElement))

    it.each([
      { id: PlayerId.PbAudioUnmanaged, playback: false as const, ...native },
      { id: PlayerId.PbAudioWindow, playback: windowOnly, ...native },
      { id: PlayerId.PbAudioHlsUnmanaged, playback: false as const, ...hls },
      { id: PlayerId.PbAudioHlsWindow, playback: windowOnly, ...hls },
    ])(
      'starts $srcType audio with playback=$playback',
      async ({ id, ...options }) => {
        render(createAudioPlayer(id, { autoplay: true, ...options }))

        await vi.waitFor(
          () => {
            expect(getAudio().paused).toBe(false)
            expect(getAudio().currentTime).toBeGreaterThan(0)
          },
          { timeout: 5000 }
        )
      }
    )

    // Without the viewport, autoplay waits for the first data, which WebKit
    // doesn't load with `metadata` either
    it.each([
      { id: PlayerId.PbAudioPreloadNone, preload: 'none' as const },
      { id: PlayerId.PbAudioPreloadMetadata, preload: 'metadata' as const },
    ])('starts audio with preload=$preload', async ({ id, preload }) => {
      render(
        createAudioPlayer(id, {
          autoplay: true,
          playback: false,
          preload,
          ...native,
        })
      )
      await nextTick()
      expect(getAudio().preload).toBe('auto')

      await vi.waitFor(
        () => {
          expect(getAudio().paused).toBe(false)
          expect(getAudio().currentTime).toBeGreaterThan(0)
        },
        { timeout: 5000 }
      )
    })

    // It starts once in view, so there is nothing to load before
    it('in view keeps its preload', async () => {
      render(
        createAudioPlayer(PlayerId.PbAudioPreloadViewport, {
          autoplay: true,
          playback: ['viewport'],
          preload: 'none',
          ...native,
        })
      )

      await vi.waitFor(() => expect(getAudio().paused).toBe(false), {
        timeout: 5000,
      })
      expect(getAudio().preload).toBe('none')
    })

    it.each([
      { id: PlayerId.PbAudioPauseEarly, ...native },
      { id: PlayerId.PbAudioHlsPauseEarly, ...hls },
    ])(
      'pause before $srcType audio has loaded keeps it paused',
      async ({ id, ...options }) => {
        const player = createAudioPlayer(id, {
          autoplay: true,
          playback: false,
          ...options,
        })
        let api: ReturnType<typeof useMagicPlayer> | undefined
        const wrapper = defineComponent({
          components: { player },
          setup() {
            api = useMagicPlayer(id)
          },
          template: `<player />`,
        })
        render(wrapper)
        api!.audioApi.pause()

        await vi.waitFor(() => expect(api!.loaded.value).toBe(true), {
          timeout: 5000,
        })
        await settle()
        expect(getAudio().paused).toBe(true)
      }
    )
  })

  describe('video autoplay', () => {
    // Without the viewport, autoplay waits for the first data, which WebKit
    // doesn't load with `metadata` either
    it.each([
      { id: PlayerId.PbVideoPreloadNone, preload: 'none' as const },
      { id: PlayerId.PbVideoPreloadMetadata, preload: 'metadata' as const },
    ])('starts with preload=$preload', async ({ id, preload }) => {
      render(createPlayer(id, { autoplay: true, playback: false, preload }), gc)
      await nextTick()
      expect(getVideo().preload).toBe('auto')

      await vi.waitFor(
        () => {
          expect(getVideo().paused).toBe(false)
          expect(getVideo().currentTime).toBeGreaterThan(0)
        },
        { timeout: 5000 }
      )
    })

    // It starts once in view, so there is nothing to load before
    it('in view keeps its preload', async () => {
      render(
        createPlayer(PlayerId.PbVideoPreloadViewport, {
          autoplay: true,
          playback: ['viewport'],
          preload: 'none',
        }),
        gc
      )

      await vi.waitFor(() => expect(getVideo().paused).toBe(false), {
        timeout: 5000,
      })
      expect(getVideo().preload).toBe('none')
    })
  })

  describe('in and out of view', () => {
    it('resumes a video that was buffering', async () => {
      render(createPlayer(PlayerId.PbViewBuffering), gc)
      await settle()
      await startBuffering()

      await moveOutOfView()
      expect(getVideo().paused).toBe(true)

      await moveIntoView()
      expect(getVideo().paused).toBe(false)
    })

    it('window blur while out of view still resumes in view', async () => {
      render(createPlayer(PlayerId.PbViewWindow), gc)
      await settle()
      await startBuffering()

      await moveOutOfView()
      window.dispatchEvent(new Event('blur'))
      window.dispatchEvent(new Event('focus'))
      await settle()
      expect(getVideo().paused).toBe(true)

      await moveIntoView()
      expect(getVideo().paused).toBe(false)
    })

    it('playback=false leaves the video alone', async () => {
      render(createPlayer(PlayerId.PbUnmanaged, { playback: false }), gc)
      await settle()
      await startBuffering()

      window.dispatchEvent(new Event('blur'))
      await moveOutOfView()

      expect(getVideo().paused).toBe(false)
    })
  })

  describe('hls', () => {
    it('play before the stream is attached starts the video', async () => {
      const player = createPlayer(PlayerId.PbHlsEarly, {
        src: HLS_SRC,
        srcType: 'hls',
      })
      const wrapper = defineComponent({
        components: { player },
        setup() {
          const { videoApi } = useMagicPlayer(PlayerId.PbHlsEarly)
          onMounted(() => videoApi.play())
        },
        template: `<player />`,
      })
      render(wrapper, gc)

      await vi.waitFor(
        () => expect(getVideo().currentTime).toBeGreaterThan(0),
        { timeout: 10000 }
      )
    }, 15000)

    it('pause before the manifest arrives leaves play working', async () => {
      render(
        createPlayer(PlayerId.PbHlsPauseEarly, {
          src: HLS_SRC,
          srcType: 'hls',
        }),
        gc
      )

      // The stream is attached, its manifest is still on its way
      await new Promise((resolve) =>
        getVideo().addEventListener('loadstart', resolve, { once: true })
      )
      clickNow(TestId.Play)
      await nextTick()
      clickNow(TestId.Pause)
      await settle()
      await page.getByTestId(TestId.Play).click()

      await vi.waitFor(
        () => expect(getVideo().currentTime).toBeGreaterThan(0),
        { timeout: 10000 }
      )
    }, 15000)
  })
})
