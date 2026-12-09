import { useEffect, useState } from 'react'

import { isReadFileErrorResult } from '@/lib/desktop-fs'
import { downscaleDataUrlForPreview, FALLBACK_PLACEHOLDER } from '@/lib/image-resize'
import { gatewayMediaDataUrl, isRemoteGateway } from '@/lib/media'

export interface LocalImage {
  /** The file could not be read: gone, unreadable, or not this machine's. */
  failed: boolean
  /** Bounded thumbnail to paint inline; null while loading. */
  src: null | string
  /** Full resolution, for a lightbox or Save. */
  zoomSrc: null | string
}

/**
 * Load an image path (or URL) for display. A URL paints as is; a path is read
 * off this disk, or over the gateway's authenticated API when the agent is
 * remote, then downscaled so a turn full of screenshots does not hand Chromium
 * multi-MB paint sources (#93204).
 */
export function useLocalImage(id: string): LocalImage {
  // `blob:` is renderer-local already (the OS-drop preview path): no IPC read.
  const isUrl = /^(?:https?|data|blob):/i.test(id)
  const [src, setSrc] = useState<null | string>(isUrl ? id : null)
  const [zoomSrc, setZoomSrc] = useState<null | string>(isUrl ? id : null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (isUrl || !id) {
      return
    }

    let alive = true

    const load =
      window.hermesDesktop && isRemoteGateway() ? gatewayMediaDataUrl(id) : window.hermesDesktop?.readFileDataUrl(id)

    void Promise.resolve(load)
      .then(async url => {
        if (!alive) {
          return
        }

        // A missing file (the gateway sweeps uploads a day after the turn) is
        // a settled failure, not a thumbnail still on its way.
        if (isReadFileErrorResult(url) || !url) {
          setFailed(true)

          return
        }

        setZoomSrc(url)
        const thumbnail = await downscaleDataUrlForPreview(url)

        if (alive) {
          setSrc(thumbnail && thumbnail !== FALLBACK_PLACEHOLDER ? thumbnail : url)
        }
      })
      .catch(() => alive && setFailed(true))

    return () => {
      alive = false
    }
  }, [id, isUrl])

  return { failed, src, zoomSrc }
}
