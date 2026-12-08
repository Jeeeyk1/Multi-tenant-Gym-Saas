import { downloadImage, IMAGE_FETCH_TIMEOUT_MS, IMAGE_MAX_BYTES } from './image-download';

const URL_OK = 'https://res.cloudinary.com/fitops/image/upload/v1/members/m1/food-logs/a.jpg';

function streamOf(chunks: Uint8Array[]): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      chunks.forEach((c) => controller.enqueue(c));
      controller.close();
    },
  });
}

function respond(body: ReadableStream<Uint8Array> | null, headers: Record<string, string>, status = 200) {
  return new Response(body, { status, headers });
}

describe('downloadImage', () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it('returns the bytes and content type, with a timeout and no redirects', async () => {
    fetchMock.mockResolvedValue(respond(streamOf([new Uint8Array([1, 2]), new Uint8Array([3])]), { 'content-type': 'image/jpeg' }));

    const result = await downloadImage(URL_OK);

    expect(result.contentType).toBe('image/jpeg');
    expect([...result.data]).toEqual([1, 2, 3]);
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.redirect).toBe('error');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(IMAGE_FETCH_TIMEOUT_MS).toBe(10_000);
  });

  it('refuses a non-https URL without fetching', async () => {
    await expect(downloadImage('http://localhost:9001/x.jpg')).rejects.toThrow('https');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses a response that is not an image', async () => {
    fetchMock.mockResolvedValue(respond(streamOf([new Uint8Array([1])]), { 'content-type': 'text/html' }));
    await expect(downloadImage(URL_OK)).rejects.toThrow('not an image');
  });

  it('refuses a declared size over the cap', async () => {
    fetchMock.mockResolvedValue(
      respond(streamOf([new Uint8Array([1])]), { 'content-type': 'image/png', 'content-length': String(IMAGE_MAX_BYTES + 1) }),
    );
    await expect(downloadImage(URL_OK)).rejects.toThrow('too large');
  });

  it('stops reading once the body passes the cap, even without content-length', async () => {
    const big = new Uint8Array(IMAGE_MAX_BYTES / 2 + 1);
    fetchMock.mockResolvedValue(respond(streamOf([big, big]), { 'content-type': 'image/png' }));
    await expect(downloadImage(URL_OK)).rejects.toThrow('too large');
  });

  it('reports a failed download', async () => {
    fetchMock.mockResolvedValue(respond(null, { 'content-type': 'image/png' }, 404));
    await expect(downloadImage(URL_OK)).rejects.toThrow('404');
  });
});
