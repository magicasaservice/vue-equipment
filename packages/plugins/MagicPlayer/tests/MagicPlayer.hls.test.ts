import { describe, it, expect, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { page } from 'vitest/browser'
import { defineComponent, nextTick } from 'vue'
import MagicPlayerProvider from '../src/components/MagicPlayerProvider.vue'
import MagicPlayerVideo from '../src/components/MagicPlayerVideo.vue'
import MagicPlayerOverlay from '../src/components/MagicPlayerOverlay.vue'
import { useMagicPlayer } from '../src/composables/useMagicPlayer'
import { PlayerId, TestId } from './enums'

const HLS_SRC =
  'https://stream.mux.com/kj7uNjRztuyNotBkAI55oUeVKSSN1C4ONrIYuYcRKxo.m3u8'

// Holds no playlist, so hls.js gives up on it right away
const BROKEN_SRC = 'data:application/vnd.apple.mpegurl,'

// Offers only a codec no browser plays, so hls.js gives up on it
const UNSUPPORTED_SRC = `data:application/vnd.apple.mpegurl,${encodeURIComponent(
  `#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=200000,CODECS="zzzz.1.2"\n${HLS_SRC}`
)}`

// Every test streams from its own urls, which tells its requests apart
function getSources(id: PlayerId) {
  return [`${HLS_SRC}?${id}`, `${HLS_SRC}?${id}-next`]
}

function createPlayer(id: PlayerId, src = getSources(id)) {
  return defineComponent({
    components: { MagicPlayerProvider, MagicPlayerVideo, MagicPlayerOverlay },
    setup() {
      const api = useMagicPlayer(id)
      // Muted, so the browser lets it start without a user gesture
      api.muted.value = true
      return { ...api, opts: { src, srcType: 'hls' as const } }
    },
    template: `
      <div style="width: 320px">
        <button data-test-id="${TestId.Play}" @click="videoApi.play()">Play</button>
        <button data-test-id="${TestId.PlaylistNext}" @click="next()">Next</button>
        <span data-test-id="${TestId.Playing}">{{ playing }}</span>
        <span data-test-id="${TestId.Paused}">{{ paused }}</span>
        <span data-test-id="${TestId.Skipping}">{{ skipping }}</span>
        <MagicPlayerProvider id="${id}" :options="opts">
          <MagicPlayerVideo />
          <MagicPlayerOverlay />
        </MagicPlayerProvider>
      </div>
    `,
  })
}

function getVideo() {
  return document.querySelector<HTMLVideoElement>('.magic-player-video')!
}

function getOverlayButton() {
  return document.querySelector('.magic-player-overlay__button')
}

// Clicks without awaiting the browser, so hls.js is still on its way
function clickNow(testId: TestId) {
  document
    .querySelector<HTMLButtonElement>(`[data-test-id="${testId}"]`)!
    .click()
}

function requested(url: string) {
  return performance.getEntriesByName(url).length > 0
}

function settle() {
  return new Promise((resolve) => setTimeout(resolve, 300))
}

// hls.js has arrived and handed its stream to the video
async function attached() {
  await vi.waitFor(() =>
    expect(getVideo().networkState).not.toBe(HTMLMediaElement.NETWORK_EMPTY)
  )
  await settle()
}

async function playing() {
  await vi.waitFor(
    () => {
      expect(getVideo().paused).toBe(false)
      expect(getVideo().currentTime).toBeGreaterThan(0)
    },
    { timeout: 10000 }
  )
}

// Skipping a video that is still starting aborts its play request. The player
// passes that on as an unhandled rejection, which would fail the run.
window.addEventListener('unhandledrejection', (event) => {
  if (event.reason?.errorCode === 'play_promise_aborted') {
    event.preventDefault()
  }
})

describe('MagicPlayer - HLS', () => {
  describe('while hls.js is downloading', () => {
    it('next() only requests the next stream', async () => {
      const [first, next] = getSources(PlayerId.HlsSkipEarly)
      render(createPlayer(PlayerId.HlsSkipEarly))
      clickNow(TestId.PlaylistNext)

      await vi.waitFor(() => expect(requested(next)).toBe(true), {
        timeout: 10000,
      })
      await settle()
      expect(requested(first)).toBe(false)
    }, 15000)

    it('next() right after play plays the next stream', async () => {
      const [, next] = getSources(PlayerId.HlsPlaySkipEarly)
      render(createPlayer(PlayerId.HlsPlaySkipEarly))
      clickNow(TestId.Play)
      await nextTick()
      clickNow(TestId.PlaylistNext)

      await playing()
      expect(requested(next)).toBe(true)
      await expect
        .element(page.getByTestId(TestId.Paused))
        .toHaveTextContent('false')
    }, 15000)

    it('unmounting attaches nothing', async () => {
      const screen = render(createPlayer(PlayerId.HlsUnmountEarly))
      const video = getVideo()
      screen.unmount()

      await import('hls.js')
      await settle()
      expect(video.networkState).toBe(HTMLMediaElement.NETWORK_EMPTY)
    })
  })

  it('play() while the stream attaches starts the video', async () => {
    // Loaded already, as for any second player, so the stream attaches at once
    await import('hls.js')
    render(createPlayer(PlayerId.HlsPlayEarly))
    await nextTick()
    clickNow(TestId.Play)

    await playing()
  }, 15000)

  it('play() on a stream that turns out unplayable shows the play button', async () => {
    render(createPlayer(PlayerId.HlsUnsupported, [UNSUPPORTED_SRC]))
    // Before hls.js gives up on the stream
    clickNow(TestId.Play)

    await expect
      .element(page.getByTestId(TestId.Playing))
      .toHaveTextContent('false')
    await expect
      .element(page.getByTestId(TestId.Paused))
      .toHaveTextContent('true')
    expect(getOverlayButton()).not.toBeNull()
  })

  describe('in a playlist', () => {
    it('next() while playing plays the next stream', async () => {
      const [, next] = getSources(PlayerId.HlsSkipPlaying)
      render(createPlayer(PlayerId.HlsSkipPlaying))
      await attached()
      await page.getByTestId(TestId.Play).click()
      await playing()

      await page.getByTestId(TestId.PlaylistNext).click()
      await vi.waitFor(() => expect(requested(next)).toBe(true), {
        timeout: 10000,
      })
      await playing()
    }, 30000)

    it('next() on a paused player keeps the play button', async () => {
      render(createPlayer(PlayerId.HlsSkipPaused))
      await attached()

      await page.getByTestId(TestId.PlaylistNext).click()
      await settle()
      // Nothing loads before the user plays it
      await expect
        .element(page.getByTestId(TestId.Skipping))
        .toHaveTextContent('true')
      expect(getOverlayButton()).not.toBeNull()
    })

    it('a stream that fails to load stops the skip', async () => {
      const [first] = getSources(PlayerId.HlsSkipFailed)
      render(createPlayer(PlayerId.HlsSkipFailed, [first, BROKEN_SRC]))
      await attached()
      await page.getByTestId(TestId.Play).click()
      await playing()

      await page.getByTestId(TestId.PlaylistNext).click()
      await expect
        .element(page.getByTestId(TestId.Playing))
        .toHaveTextContent('false')
      await expect
        .element(page.getByTestId(TestId.Skipping))
        .toHaveTextContent('false')
      expect(getOverlayButton()).not.toBeNull()
    }, 30000)
  })
})
