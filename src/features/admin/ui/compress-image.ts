'use client'

/**
 * Shrinks a catalog image in the browser before it is uploaded.
 *
 * Catalog images are served to every guest who opens the storefront, so their
 * bytes are paid for twice: once in storage and again as egress. Re-encoding to
 * a modest WebP at a capped dimension cuts both, usually by an order of
 * magnitude, and costs the server nothing.
 *
 * Best-effort by design. If the browser cannot decode the file — a HEIC outside
 * Safari, say — the original is returned untouched so the upload always has
 * something to send. It never enlarges a file: a re-encode that came out bigger
 * than the original is discarded.
 */

const MAX_DIMENSION = 1600
const WEBP_QUALITY = 0.82

export async function compressImage(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file)
    const { width, height } = fitWithin(bitmap.width, bitmap.height, MAX_DIMENSION)

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')

    if (!context) {
      bitmap.close()
      return file
    }

    context.drawImage(bitmap, 0, 0, width, height)
    bitmap.close()

    const blob = await toWebp(canvas)

    if (!blob || blob.size >= file.size) {
      return file
    }

    return new File([blob], webpName(file.name), { type: 'image/webp' })
  } catch {
    // Decoding is browser-dependent; the original file is always a valid answer.
    return file
  }
}

function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height))

  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

function toWebp(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', WEBP_QUALITY))
}

/** The name is not used to file the upload, but a matching one avoids confusion. */
function webpName(name: string): string {
  return `${name.replace(/\.[^.]+$/, '')}.webp`
}
