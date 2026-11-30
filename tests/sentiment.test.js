// Unit tests for the sentiment Lambda's analyzeSentiment(), with AWS and the
// database stubbed out. Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert');
const Module = require('module');
const path = require('path');

let lastRequest = null;
const fakeAws = {
  Comprehend: class {
    detectSentiment(params) {
      lastRequest = params;
      return { promise: async () => ({
        Sentiment: 'POSITIVE',
        SentimentScore: { Positive: 0.97, Negative: 0.01, Neutral: 0.02, Mixed: 0 }
      }) };
    }
  }
};
const stubs = {
  'aws-sdk': fakeAws,
  '/opt/nodejs/shared/database': { getDbConnection: async () => ({}), closeDbConnection: async () => {} },
  '/opt/nodejs/shared/spotify': { getSpotifyToken: async () => 't', getTrack: async () => ({}) }
};
const origLoad = Module._load;
Module._load = function (request, ...rest) {
  if (request in stubs) return stubs[request];
  return origLoad.call(this, request, ...rest);
};
const { _analyzeSentiment } = require(path.join(__dirname, '../lambda/sentiment/index.js'));

test('calls Amazon Comprehend DetectSentiment in English and returns its result', async () => {
  delete process.env.SENTIMENT_MODE;
  const r = await _analyzeSentiment('I love this song, the chorus is amazing.');
  assert.strictEqual(lastRequest.LanguageCode, 'en');
  assert.strictEqual(r.Sentiment, 'POSITIVE');
  assert.strictEqual(r.SentimentScore.Positive, 0.97);
});

test('trims text to fit the Comprehend 5,000-byte limit', async () => {
  delete process.env.SENTIMENT_MODE;
  await _analyzeSentiment('great '.repeat(2000));
  assert.ok(Buffer.byteLength(lastRequest.Text, 'utf8') <= 4900);
});

test('keyword mode works offline with the same response shape', async () => {
  process.env.SENTIMENT_MODE = 'keyword';
  const neg = await _analyzeSentiment('Disappointing, not my style. Bad mix.');
  assert.strictEqual(neg.Sentiment, 'NEGATIVE');
  const neu = await _analyzeSentiment('It is okay.');
  assert.strictEqual(neu.Sentiment, 'NEUTRAL');
  for (const k of ['Positive', 'Negative', 'Neutral', 'Mixed']) assert.ok(k in neu.SentimentScore);
});
