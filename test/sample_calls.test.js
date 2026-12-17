const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const { startTestServer } = require('./helper');

const sampleCalls = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'data', 'sample_calls.json'), 'utf8')
);

describe('Sample calls replay', () => {
  let ctx;

  before(async () => {
    ctx = await startTestServer();
  });

  after(async () => {
    await ctx.close();
  });

  beforeEach(async () => {
    await ctx.reset();
  });

  for (const sample of sampleCalls) {
    it(`replays sample_calls.json for ${sample.tool} with expected shape`, async () => {
      const { status, body } = await ctx.callTool(sample.tool, sample.request);
      assert.equal(status, 200);
      if (sample.tool === 'search_faqs') {
        assert.equal(body.ok, true);
        assert.deepStrictEqual(body.data.results[0], sample.response.data.results[0]);
        const ids = body.data.results.map((r) => r.faq_id);
        assert.equal(ids.includes('F020'), false);
        assert.equal(ids.includes('F021'), false);
      } else {
        assert.deepStrictEqual(body, sample.response);
      }
    });
  }
});

