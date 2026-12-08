/** Limits on the image download. Callers only pass URLs of our own uploads; these bound the rest. */
export const IMAGE_FETCH_TIMEOUT_MS = 10_000;
export const IMAGE_MAX_BYTES = 10 * 1024 * 1024;

/**
 * Downloads an image with a timeout and a size cap. Redirects are refused, so the request
 * can't be bounced to another host. The response must be `image/*`.
 */
export async function downloadImage(url: string): Promise<{ data: Buffer; contentType: string }> {
  if (!url.startsWith('https://')) throw new Error('Image URL must use https');

  const response = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
    redirect: 'error',
    signal: AbortSignal.timeout(IMAGE_FETCH_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Failed to download image (${response.status})`);
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.trim().toLowerCase().startsWith('image/')) {
    await response.body?.cancel();
    throw new Error('Downloaded file is not an image');
  }

  const declaredLength = Number(response.headers.get('content-length') ?? 0);
  if (declaredLength > IMAGE_MAX_BYTES) {
    await response.body?.cancel();
    throw new Error('Image is too large');
  }

  // Enforce the cap while reading too: content-length can be missing or wrong.
  const chunks: Uint8Array[] = [];
  let total = 0;
  if (response.body) {
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > IMAGE_MAX_BYTES) {
        await reader.cancel();
        throw new Error('Image is too large');
      }
      chunks.push(value);
    }
  }
  return { data: Buffer.concat(chunks), contentType };
}
