/**
 * 识别成功后的奖励音乐：单例播放管理。
 *
 * 自动播放策略：WebView 要求音频播放必须源于用户手势，而「识别完成」是异步回调。
 * 所以在用户点「识别餐食」的手势瞬间先播一段静音再立刻暂停（unlockAudioForAutoplay），
 * 把自动播放权限解锁掉；识别完成时再 play() 真实音乐。仍被系统拦截时置 blocked，
 * 由页面显示「播放音乐」按钮兜底。
 * 音乐是平台生成的本地资源（src/assets/audio/），不依赖任何外部服务。
 */
import musicUrl from '@/assets/audio/meal-music.mp3'

export interface MusicState {
  /** 是否正在播放 */
  playing: boolean
  /** 自动播放被系统拦截（页面应显示手动播放按钮） */
  blocked: boolean
}

type MusicListener = (state: MusicState) => void

/** 1 厘秒的静音 WAV：只用于手势解锁，不产生任何声音 */
const SILENT_WAV =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA='

let audio: HTMLAudioElement | undefined
let state: MusicState = { playing: false, blocked: false }
const listeners = new Set<MusicListener>()

function emit(): void {
  for (const listener of listeners) listener(state)
}

function setState(patch: Partial<MusicState>): void {
  state = { ...state, ...patch }
  emit()
}

/** 订阅播放状态（返回取消订阅函数） */
export function subscribeMusic(listener: MusicListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function musicState(): MusicState {
  return state
}

/** 在手势上下文里调用：播一段静音再立刻暂停，解锁后续的自动播放权限 */
export function unlockAudioForAutoplay(): void {
  try {
    const silent = new Audio(SILENT_WAV)
    void silent
      .play()
      .then(() => {
        silent.pause()
        silent.src = ''
      })
      .catch(() => {
        // 解锁失败不影响主流程：识别完成后会退化成手动播放按钮
      })
  } catch {
    // 个别 WebView 连静音都不让播：忽略，走兜底
  }
}

/** 播放奖励音乐（正在播放时不重启） */
export function playMealMusic(): void {
  if (state.playing) return
  if (!audio) {
    audio = new Audio(musicUrl)
    audio.addEventListener('ended', () => setState({ playing: false }))
  }
  audio.currentTime = 0
  void audio
    .play()
    .then(() => setState({ playing: true, blocked: false }))
    .catch(() => setState({ playing: false, blocked: true }))
}

/** 停止播放（离开页面时也要调，不要把音乐留在后台响） */
export function stopMealMusic(): void {
  audio?.pause()
  if (audio) audio.currentTime = 0
  setState({ playing: false, blocked: false })
}
