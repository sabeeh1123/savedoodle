import assert from 'node:assert/strict';
import test from 'node:test';
import { formatInstagramExtractionError } from '../src/extractors/instagram.js';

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
