import { beforeEach, describe, it, expect, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, nextTick } from 'vue'
import MagicPlayerProvider from '../src/components/MagicPlayerProvider.vue'
import MagicPlayerVideo from '../src/components/MagicPlayerVideo.vue'
import MagicPlayerOverlay from '../src/components/MagicPlayerOverlay.vue'
import { useMagicPlayer } from '../src/composables/useMagicPlayer'
import { PlayerId } from './enums'

import type Hls from 'hls.js'
import type { ErrorData, Events } from 'hls.js'

// Never requested, loadSource() is stubbed below
const HLS_SRCS = [
  'https://example.com/first.m3u8',
  'https://example.com/second.m3u8',
]

// Holds hls.js back until a test lets it arrive
const download = vi.hoisted(() => {
  let finish = () => {}
  const finished = new Promise<void>((resolve) => (finish = resolve))
  return { finish, finished }
})

vi.mock('hls.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('hls.js')>()
  vi.spyOn(original.default.prototype, 'loadSource').mockReturnValue()
  vi.spyOn(original.default.prototype, 'attachMedia').mockReturnValue()

  await download.finished
  return original
})

// Unmounting a video that is still starting aborts its play request. The player
// passes that on as an unhandled rejection, which would fail the run.
window.addEventListener('unhandledrejection', (event) => {
  if (event.reason?.errorCode === 'play_promise_aborted') {
    event.preventDefault()
  }
})

function renderPlayer(id: PlayerId) {
  let api: ReturnType<typeof useMagicPlayer> | undefined

  const wrapper = defineComponent({
    components: { MagicPlayerProvider, MagicPlayerVideo, MagicPlayerOverlay },
    setup() {
      api = useMagicPlayer(id)
      // Muted, so the browser lets it start without a user gesture
      api.muted.value = true
      return { id, opts: { src: HLS_SRCS, srcType: 'hls' as const } }
    },
    template: `
      <MagicPlayerProvider :id="id" :options="opts">
        <MagicPlayerVideo />
        <MagicPlayerOverlay />
      </MagicPlayerProvider>
    `,
  })

  const screen = render(wrapper)
  return { api: api!, screen }
}

async function finishDownload() {
  download.finish()
  const { default: Hls } = await import('hls.js')
  // Lets the player continue after its own import
  await new Promise((resolve) => setTimeout(resolve, 100))
  return vi.mocked(Hls.prototype)
}

describe('MagicPlayer - HLS', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('while hls.js is downloading', () => {
    it('next() only attaches the next source', async () => {
      const { api } = renderPlayer(PlayerId.HlsSkipEarly)
      api.next()

      const { loadSource, attachMedia } = await finishDownload()
      expect(loadSource.mock.calls).toEqual([[HLS_SRCS[1]]])
      expect(attachMedia).toHaveBeenCalledTimes(1)
    })

    it('next() right after play is no pause', async () => {
      const { api } = renderPlayer(PlayerId.HlsPlaySkipEarly)
      api.videoApi.play()
      await nextTick()

      api.next()
      await finishDownload()
      expect(api.paused.value).toBe(false)
    })

    it('unmounting attaches nothing', async () => {
      const { screen } = renderPlayer(PlayerId.HlsUnmountEarly)
      screen.unmount()

      const { attachMedia } = await finishDownload()
      expect(attachMedia).not.toHaveBeenCalled()
    })
  })

  it.each([
    { type: 'networkError', details: 'manifestLoadError' },
    { type: 'mediaError', details: 'manifestIncompatibleCodecsError' },
    { type: 'otherError', details: 'internalException' },
  ])('a track that fails with a $type stops the skip', async (data) => {
    const { api } = renderPlayer(PlayerId.HlsSkipFailed)
    api.videoApi.play()
    await nextTick()
    api.next()
    const { loadSource } = await finishDownload()
    expect(api.skipping.value).toBe(true)
    expect(api.playing.value).toBe(true)

    const hls = loadSource.mock.contexts.at(-1) as Hls
    const error = new Error(data.details)
    hls.trigger('hlsError' as Events.ERROR, {
      ...(data as Pick<ErrorData, 'type' | 'details'>),
      fatal: true,
      error,
    })
    await nextTick()
    expect(api.skipping.value).toBe(false)
    expect(api.playing.value).toBe(false)
    expect(
      document.querySelector('.magic-player-overlay__button')
    ).not.toBeNull()
  })

  it('next() on a paused player keeps the play button', async () => {
    const { api } = renderPlayer(PlayerId.HlsSkipPaused)
    await finishDownload()

    api.next()
    await finishDownload()
    // Nothing loads before the user plays it
    expect(api.loaded.value).toBe(false)
    expect(
      document.querySelector('.magic-player-overlay__button')
    ).not.toBeNull()
  })
})
