type PlayerMode = 'audio' | 'video'

export interface MagicPlayerOptions {
  src: string | string[]
  mode?: PlayerMode
  srcType?: 'native' | 'hls'
  preload?: 'auto' | 'metadata' | 'none'
  autoplay?: boolean
  playback?: ('viewport' | 'window')[] | false
  loop?: boolean
  debug?: boolean
  transition?: {
    videoControls?: string
    overlay?: string
    icons?: string
  }
  threshold?: {
    idle?: number
  }
}

export interface RequiredMagicPlayerOptions {
  src: string | string[]
  mode: 'audio' | 'video'
  srcType: 'native' | 'hls'
  preload: 'auto' | 'metadata' | 'none'
  autoplay: boolean
  loop: boolean
  debug: boolean
  transition: {
    videoControls: string
    overlay: string
    icons: string
  }
  threshold: {
    idle: number
  }
}

export type Buffered = [number, number][]

export interface PlayerState {
  id: string
  refCount: number
  buffered: Buffered
  currentTime: number
  dragging: boolean
  duration: number
  ended: boolean
  loaded: boolean
  muted: boolean
  paused: boolean
  // Paused by the player itself, out of view or out of focus
  autoPaused: boolean
  playing: boolean
  rate: number
  seeking: boolean
  stalled: boolean
  started: boolean
  touched: boolean
  volume: number
  waiting: boolean
  fullscreen: boolean
  fullscreenTarget: HTMLElement | null
  mouseEntered: boolean
  controlsMouseEntered: boolean
  seekedTime: number | null
  seekedPercentage: number
  scrubbedPercentage: number
  thumbPercentage: number
  popoverOffsetX: number | null
  hasOverlay: boolean
  hasControls: boolean
  controlsBarRect: DOMRect | undefined
  controlsTrackRect: DOMRect | undefined
  controlsPopoverRect: DOMRect | undefined
  playlistIndex: number
  playlistCount: number
  loop: boolean
  skipping: boolean
  options: RequiredMagicPlayerOptions
}

export interface PlayerEvents {
  onDragStart: string
  onDragEnd: string
  onEnd: string
  onFullscreenEnter: string
  onFullscreenLeave: string
  onLoad: string
  onMute: string
  onUnmute: string
  onPause: string
  onPlay: string
  onRateChange: string
  onStall: string
  onStart: string
  onTouch: string
  onVolumeChange: string
  onWait: string
}
