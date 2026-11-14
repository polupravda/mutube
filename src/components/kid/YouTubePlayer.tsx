import { useEffect, useRef, useState } from 'react'
import { connectYtEmbed, type YtEmbed, YtState, ytEmbedUrl } from '../../api/ytEmbed'

/**
 * YouTube player: a plain youtube-nocookie.com iframe driven over postMessage
 * (see api/ytEmbed.ts) — no IFrame API script from youtube.com, so it keeps
 * working when youtube.com is blocked at the router.
 *
 * One iframe serves the whole player view: switching videos (sidebar, Next,
 * auto-advance) sends `loadVideoById` instead of swapping the iframe. Swapping
 * it broke the embed's fullscreen button after the first video, and reusing it
 * keeps fullscreen on across auto-advance.
 *
 * Whitelist enforcement inside the iframe: the embed can play other videos
 * (end-screen / pause-screen suggestions) without ever touching youtube.com, so
 * if it reports any video other than the one requested, we stop it and call
 * `onForeignVideo`. On end we stop it too; PlayerView covers the stage with its
 * own end overlay so YouTube's suggestion grid is never clickable.
 */
export function YouTubePlayer({
  videoId,
  sessionPause,
  onWatchingChange,
  onEnded,
  onError,
  onForeignVideo,
}: {
  videoId: string
  sessionPause: boolean
  onWatchingChange: (on: boolean) => void
  onEnded: () => void
  onError: (code: number) => void
  onForeignVideo: () => void
}) {
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const playerRef = useRef<YtEmbed | null>(null)
  // The iframe keeps its first URL; later videos are loaded over postMessage.
  const [src] = useState(() => ytEmbedUrl(videoId))
  // The video we asked for, the ones we switched away from since (the embed can
  // still report them briefly after a switch), and the one the player last loaded.
  const expected = useRef(videoId)
  const previous = useRef(new Set<string>())
  const loaded = useRef(videoId)
  const done = useRef(false)
  // Keep latest callbacks/props in refs so the init effect needn't re-run on each render.
  const cb = useRef({ onWatchingChange, onEnded, onError, onForeignVideo, sessionPause })
  cb.current = { onWatchingChange, onEnded, onError, onForeignVideo, sessionPause }

  useEffect(() => {
    const iframe = iframeRef.current
    if (!iframe) return
    let currentId: string | undefined

    const isAllowed = (id: string) => id === expected.current || previous.current.has(id)
    const foreign = () => {
      if (done.current) return
      done.current = true
      p.command('stopVideo')
      cb.current.onWatchingChange(false)
      cb.current.onForeignVideo()
    }

    const p = connectYtEmbed(iframe, {
      onReady: () => {
        // A switch requested before the player was ready.
        if (loaded.current !== expected.current) {
          loaded.current = expected.current
          p.command('loadVideoById', [expected.current])
        }
        if (cb.current.sessionPause) p.command('pauseVideo')
      },
      onVideoId: (id) => {
        currentId = id
        if (id === expected.current) previous.current.clear()
        else if (!isAllowed(id)) foreign()
      },
      onStateChange: (state) => {
        if (done.current) return
        // 1 = playing -> timer runs; anything else (paused/buffering/ended) -> frozen.
        cb.current.onWatchingChange(state === YtState.Playing)
        if (state === YtState.Playing && currentId && !isAllowed(currentId)) foreign()
        if (state === YtState.Ended && currentId === expected.current) {
          p.command('stopVideo')
          cb.current.onEnded()
        }
      },
      onError: (code) => cb.current.onError(code),
    })
    playerRef.current = p
    return () => {
      p.destroy()
      playerRef.current = null
      cb.current.onWatchingChange(false)
    }
  }, [])

  // Switch videos inside the same iframe.
  useEffect(() => {
    if (videoId === expected.current) return
    previous.current.add(expected.current)
    expected.current = videoId
    done.current = false
    const p = playerRef.current
    if (p?.isReady()) {
      loaded.current = videoId
      p.command('loadVideoById', [videoId])
    }
  }, [videoId])

  // Mirror the session's force-pause (5-min warning / session over); resume after.
  useEffect(() => {
    const p = playerRef.current
    if (!p?.isReady()) return
    p.command(sessionPause ? 'pauseVideo' : 'playVideo')
  }, [sessionPause])

  return (
    <iframe
      ref={iframeRef}
      className="yt-iframe"
      src={src}
      title="Video player"
      frameBorder={0}
      allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
      referrerPolicy="strict-origin-when-cross-origin"
      allowFullScreen
    />
  )
}
