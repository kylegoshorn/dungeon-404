'use client'
// A painting that is replaced by the approved drawing when its file does not arrive (weak Wi-Fi, a missing file).
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ContentArt, type ContentLike } from './art'

type Props = { src: string; alt: string; size: number | string; className: string; lazy?: boolean; /** Drawn instead when the painting is lost. */ item?: ContentLike; fallback?: ReactNode }
export function PaintedImage({ src, alt, size, className, lazy, item, fallback }: Props) {
  const image = useRef<HTMLImageElement>(null), [lost, setLost] = useState<string | null>(null)
  // The file may have failed before this code started. Asking for it again reports the failure to onError below.
  useEffect(() => { const i = image.current; if (i?.complete && !i.naturalWidth) i.src = src }, [src])
  if (lost === src) return item ? <ContentArt item={item} size={size} drawn /> : fallback
  return <img ref={image} className={className} src={src} alt={alt} width={size} height={size} loading={lazy ? 'lazy' : undefined} decoding="async" onError={() => setLost(src)} />
}
