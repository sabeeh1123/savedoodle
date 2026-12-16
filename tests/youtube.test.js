import assert from 'node:assert/strict';
import test from 'node:test';
import { extractYouTubeServerless } from '../src/extractors/youtube.js';

const pageHtml = `ytcfg.set({"INNERTUBE_API_KEY":"test-api-key","INNERTUBE_CONTEXT":{"client":{"clientName":"WEB","clientVersion":"2.test","userAgent":"test-agent"},"request":{"useSsl":true}}});`;

function response({ ok = true, status = 200, json, text } = {}) {
  return {
    ok,
    status,
    json: async () => json,
    text: async () => text,
  };
}

test('uses the player configuration from YouTube and returns direct media formats', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    if (calls.length === 1) return response({ text: pageHtml });
    return response({
      json: {
        playabilityStatus: { status: 'OK' },
        videoDetails: { title: 'Test video', lengthSeconds: '60' },
        streamingData: {
          adaptiveFormats: [
            {
              itag: 18,
              height: 360,
              url: 'https://media.example/video',
              mimeType: 'video/mp4',
            },
          ],
        },
      },
    });
  };

  try {
    const result = await extractYouTubeServerless(
      'https://www.youtube.com/watch?v=abc12345678',
      { label: 'YouTube' }
    );

    assert.equal(result.title, 'Test video');
    assert.equal(result.formats[0].directUrl, 'https://media.example/video');
    assert.match(calls[0].url, /youtube\.com\/watch\?v=abc12345678/);
    assert.match(calls[1].url, /key=test-api-key/);
    assert.equal(calls[1].options.headers['X-Youtube-Client-Name'], '3');
    assert.equal(calls[1].options.headers['X-Youtube-Client-Version'], '20.10.40');
    assert.deepEqual(JSON.parse(calls[1].options.body).context.request, { useSsl: true });
    assert.equal(
      JSON.parse(calls[1].options.body).context.client.clientName,
      'ANDROID'
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('reports YouTube player HTTP errors', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_url, options = {}) => {
    if (options.method !== 'POST') return response({ text: pageHtml });
    return response({ ok: false, status: 400 });
  };

  try {
    await assert.rejects(
      extractYouTubeServerless(
        'https://www.youtube.com/watch?v=abc12345678',
        { label: 'YouTube' }
      ),
      /YouTube player returned HTTP 400/
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('explains how to resolve YouTube bot checks in serverless deployment', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_url, options = {}) => {
    if (options.method !== 'POST') return response({ text: pageHtml });
    return response({
      json: {
        playabilityStatus: {
          status: 'LOGIN_REQUIRED',
          reason: 'Sign in to confirm you’re not a bot',
        },
      },
    });
  };

  try {
    await assert.rejects(
      extractYouTubeServerless(
        'https://www.youtube.com/watch?v=abc12345678',
        { label: 'YouTube' }
      ),
      /YouTube is blocking requests from this serverless function.*BACKEND_API_URL/
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('retries with another player client after an HTTP error', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (_url, options = {}) => {
    calls.push(options);
    if (options.method !== 'POST') return response({ text: pageHtml });
    if (calls.length === 2) return response({ ok: false, status: 400 });
    return response({
      json: {
        playabilityStatus: { status: 'OK' },
        videoDetails: { title: 'Test video' },
        streamingData: {
          formats: [
            {
              itag: 18,
              height: 360,
              url: 'https://media.example/video',
              mimeType: 'video/mp4',
            },
          ],
        },
      },
    });
  };

  try {
    const result = await extractYouTubeServerless(
      'https://www.youtube.com/watch?v=abc12345678',
      { label: 'YouTube' }
    );

    assert.equal(result.title, 'Test video');
    assert.equal(calls.length, 3);
    assert.equal(calls[2].headers['X-Youtube-Client-Name'], '5');
    assert.equal(JSON.parse(calls[2].body).context.client.clientName, 'IOS');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('does not present a thumbnail as a downloadable video when no streams are returned', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_url, options = {}) => {
    if (options.method !== 'POST') return response({ text: pageHtml });
    return response({
      json: {
        playabilityStatus: { status: 'OK' },
        videoDetails: {
          thumbnail: { thumbnails: [{ url: 'https://images.example/thumb.jpg' }] },
        },
        streamingData: {},
      },
    });
  };

  try {
    await assert.rejects(
      extractYouTubeServerless(
        'https://www.youtube.com/watch?v=abc12345678',
        { label: 'YouTube' }
      ),
      /did not return downloadable streams/
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
