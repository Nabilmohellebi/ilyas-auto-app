const COMPRESSIBLE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
])

function canvasToBlob(canvas, type, quality) {
  return new Promise(resolve => {
    try {
      canvas.toBlob(resolve, type, quality)
    } catch {
      resolve(null)
    }
  })
}

export function formatImageSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 Ko'
  if (bytes < 1024) return bytes + ' o'
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' Ko'
  return (bytes / (1024 * 1024)).toFixed(1).replace('.', ',') + ' Mo'
}

/**
 * Compresses a still image locally in the browser before it is uploaded.
 * Animated GIFs and SVGs are deliberately kept untouched; WebP keeps PNG alpha.
 * If the browser cannot decode/export the image, or the result is not clearly
 * smaller, the original file is returned unchanged.
 */
export async function optimizeImageFile(file, { maxDimension = 2200, minSize = 180 * 1024 } = {}) {
  const unchanged = {
    file,
    compressed: false,
    originalSize: file?.size || 0,
    optimizedSize: file?.size || 0,
  }

  if (!file || typeof file.type !== 'string') return unchanged
  if (file.type === 'image/gif' || file.type === 'image/svg+xml') return unchanged
  if (!COMPRESSIBLE_TYPES.has(file.type) || file.size < minSize) return unchanged
  if (typeof createImageBitmap !== 'function' || typeof File !== 'function') return unchanged

  let bitmap
  try {
    bitmap = await createImageBitmap(file)
    if (!bitmap.width || !bitmap.height) return unchanged

    const limit = Math.max(1200, Number(maxDimension) || 2200)
    const scale = Math.min(1, limit / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height

    const context = canvas.getContext('2d')
    if (!context) return unchanged
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'
    context.drawImage(bitmap, 0, 0, width, height)

    const qualities = file.type === 'image/png' ? [0.96, 0.93] : [0.93, 0.89]
    let bestBlob = null
    for (const quality of qualities) {
      const blob = await canvasToBlob(canvas, 'image/webp', quality)
      if (blob && (!bestBlob || blob.size < bestBlob.size)) bestBlob = blob
      if (blob && blob.size <= file.size * 0.96) break
    }

    // Avoid replacing a crisp original with a nearly identical or larger file.
    if (!bestBlob || bestBlob.size > file.size * 0.96) return unchanged

    const baseName = String(file.name || 'image').replace(/\.[^.]+$/, '') || 'image'
    const optimizedFile = new File([bestBlob], baseName + '.webp', {
      type: 'image/webp',
      lastModified: Date.now(),
    })

    return {
      file: optimizedFile,
      compressed: true,
      originalSize: file.size,
      optimizedSize: bestBlob.size,
      width,
      height,
    }
  } catch (error) {
    console.warn('Compression image ignorée, original conservé :', error)
    return unchanged
  } finally {
    bitmap?.close?.()
  }
}
