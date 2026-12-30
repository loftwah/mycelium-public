// Ask the host during the click. A deferred canvas.toBlob callback can run
// after the browser's user activation expires, even for a small PNG.
const prefix = 'data:image/png;base64,'

export function posterURL(canvas) {
  const url = canvas.toDataURL('image/png')
  if (!url.startsWith(prefix) || url.length === prefix.length) {
    throw new Error('The browser could not prepare this poster.')
  }
  return url
}

export function posterBytes(canvas) {
  const binary = atob(posterURL(canvas).slice(prefix.length))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < bytes.length; ++i) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export function sendPoster(host, canvas) {
  return host.ui.requestBrowserAction({
    kind: 'saveFile',
    name: 'top-nine.png',
    mime: 'image/png',
    bytes: posterBytes(canvas)
  })
}

export function manualPicture(canvas, image, alt) {
  try {
    image.src = posterURL(canvas)
    image.alt = alt
    image.hidden = false
    return true
  } catch {
    image.hidden = true
    image.removeAttribute('src')
    return false
  }
}
