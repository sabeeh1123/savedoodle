import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractInstagramWithFastSocial,
  formatInstagramExtractionError,
} from '../src/extractors/instagram.js';
import { detectPlatform } from '../src/platforms.js';

test('unwraps Instagram login redirects to the original Reel URL', () => {
  const redirect =
    'https://www.instagram.com/accounts/login/?next=https%3A%2F%2Fwww.instagram.com%2Freel%2FDg2JgBLzVDc%2F%3Fjplx%3DNTc4MTIwNjQ2YQ%253D%253D%26utm_source%3Dig_web_copy_link&is_from_rle';

  assert.deepEqual(detectPlatform(redirect), {
    platform: 'instagram',
    label: 'Short Reel',
    url: 'https://www.instagram.com/reel/Dg2JgBLzVDc/',
  });
});

test('does not unwrap Instagram login redirects to non-Instagram URLs', () => {
  assert.throws(
    () =>
      detectPlatform(
        'https://www.instagram.com/accounts/login/?next=https%3A%2F%2Fevil.example%2Freel%2Fabc'
      ),
    /Instagram sent a login redirect/
  );
});

test('replaces Instagram no-video errors with the fallback explanation', () => {
  for (const ytDlpMessage of [
    'ERROR: [Instagram] DgkDXtSSb1t: No video formats found!',
    'ERROR: [Instagram] DgkDXtSSb1t: There is no video in this post',
  ]) {
    const error = formatInstagramExtractionError(
      new Error(ytDlpMessage),
      new Error(
        'Instagram blocked anonymous extraction. Check that the post is public, or provide cookies only on a private backend you control.'
      )
    );

    assert.equal(
      error.message,
      'Instagram could not find playable video formats. Instagram blocked anonymous extraction. Check that the post is public, or provide cookies only on a private backend you control.'
    );
  }
});

test('preserves unrelated yt-dlp errors', () => {
  const ytDlpError = new Error('Metadata lookup timed out.');

  assert.equal(
    formatInstagramExtractionError(ytDlpError, new Error('Fallback failed.')),
    ytDlpError
  );
});

test('maps FastSocial public Reel media to direct download formats', async (t) => {
  const rawUrl = 'https://www.instagram.com/reel/Abc123/';
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(new URL(url).pathname, '/v1/media');
    assert.equal(new URL(url).searchParams.get('shortcode'), 'Abc123');
    assert.equal(new URL(url).searchParams.has('url'), false);
    assert.equal(options.headers['X-API-Key'], 'test-key');
    return new Response(
      JSON.stringify({
        ok: true,
        data: {
          shortcode: 'Abc123',
          owner_username: 'creator',
          files: [
            {
              type: 'video',
              url: 'https://scontent.cdninstagram.com/reel.mp4?token=signed',
              thumbnail_url: 'https://scontent.cdninstagram.com/reel.jpg?token=signed',
            },
          ],
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  });

  const result = await extractInstagramWithFastSocial(
    rawUrl,
    { label: 'Short Reel' },
    'test-key'
  );

  assert.equal(result.engine, 'fastsocial');
  assert.equal(result.author, 'creator');
  assert.equal(result.mediaType, 'video');
  assert.equal(result.formats[0].mode, 'direct');
  assert.equal(
    result.formats[0].directUrl,
    'https://scontent.cdninstagram.com/reel.mp4?token=signed'
  );
  assert.equal(
    result.thumbnail,
    'https://scontent.cdninstagram.com/reel.jpg?token=signed'
  );
});

test('rejects FastSocial media links outside Instagram CDNs', async (t) => {
  t.mock.method(globalThis, 'fetch', async () =>
    new Response(
      JSON.stringify({
        ok: true,
        data: {
          files: [
            {
              type: 'video',
              url: 'https://example.com/reel.mp4',
              thumbnail_url: null,
            },
          ],
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )
  );

  await assert.rejects(
    extractInstagramWithFastSocial(
      'https://www.instagram.com/reel/Abc123/',
      { label: 'Short Reel' },
      'test-key'
    ),
    /no usable Instagram CDN media URLs/
  );
});
