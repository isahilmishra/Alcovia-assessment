const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { startTestServer } = require('./helper');
const { toolDefs } = require('../src/toolDefs');

describe('Actions, state mutations, logging, and reset', () => {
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

  it('GET /tools returns exact schemas and descriptions matching toolDefs', async () => {
    const { status, body } = await ctx.getTools();
    assert.equal(status, 200);
    assert.deepStrictEqual(body.tools, toolDefs);
  });

  it('reschedule_session updates list_sessions, logs one JSON line, and POST /reset restores original state', async () => {
    const resched = await ctx.callTool('reschedule_session', {
      caller_id: 'P014',
      role: 'parent',
      args: { session_id: 'S005', new_datetime: '2026-12-28T17:30:00+05:30' }
    });
    assert.equal(resched.body.ok, true);

    const listed = await ctx.callTool('list_sessions', {
      caller_id: 'P014',
      role: 'parent',
      args: { student_id: 'ST014', status: 'upcoming' }
    });
    const s005 = listed.body.data.sessions.find((s) => s.session_id === 'S005');
    assert.equal(s005.start, '2026-12-28T17:30:00+05:30');

    const logLines = ctx.readActionsLog();
    assert.equal(logLines.length, 1);
    assert.equal(logLines[0].tool, 'reschedule_session');
    assert.equal(logLines[0].session_id, 'S005');

    await ctx.reset();

    const afterReset = await ctx.callTool('list_sessions', {
      caller_id: 'P014',
      role: 'parent',
      args: { student_id: 'ST014', status: 'upcoming' }
    });
    const s005Reset = afterReset.body.data.sessions.find((s) => s.session_id === 'S005');
    assert.equal(s005Reset.start, '2026-12-29T16:30:00+05:30');
    assert.deepStrictEqual(ctx.readActionsLog(), []);
  });

  it('refuses invalid reschedules (past S006, completed S010, cancelled S009, <12h notice S007) without mutating or logging', async () => {
    const cases = [
      { caller_id: 'P002', session_id: 'S006', new_datetime: '2026-12-28T17:30:00+05:30' },
      { caller_id: 'P003', session_id: 'S010', new_datetime: '2026-12-28T17:30:00+05:30' },
      { caller_id: 'P005', session_id: 'S009', new_datetime: '2026-12-28T17:30:00+05:30' },
      { caller_id: 'P008', session_id: 'S007', new_datetime: '2026-12-28T17:30:00+05:30' }
    ];

    for (const c of cases) {
      const { body } = await ctx.callTool('reschedule_session', {
        caller_id: c.caller_id,
        role: 'parent',
        args: { session_id: c.session_id, new_datetime: c.new_datetime }
      });
      assert.equal(body.ok, false);
      assert.equal(body.error.code, 'invalid_request');
    }

    assert.deepStrictEqual(ctx.readActionsLog(), []);
  });

  it('refuses past, invalid, ambiguous, no-op, winter-break, and clashing new_datetime without logging', async () => {
    const badDatetimes = [
      '2026-12-20T17:30:00+05:30', // past relative to meta.now
      '2026-12-28',               // date only (ambiguous)
      '2026-12-28T17:30:00',      // missing timezone
      '2026-02-30T17:30:00+05:30',// impossible calendar date
      '2026-12-29T16:30:00+05:30',// no-op (S005 already at this time)
      '2026-12-31T17:00:00+05:30',// winter break (F016)
      '2026-12-26T18:15:00+05:30' // clashes with S067 (ST014 18:00-18:45)
    ];

    for (const dt of badDatetimes) {
      const { body } = await ctx.callTool('reschedule_session', {
        caller_id: 'P014',
        role: 'parent',
        args: { session_id: 'S005', new_datetime: dt }
      });
      assert.equal(body.ok, false, `Expected refusal for ${dt}`);
      assert.equal(body.error.code, 'invalid_request');
    }

    assert.deepStrictEqual(ctx.readActionsLog(), []);
  });

  it('accepts fractional-second ISO datetimes with explicit offset and rejects datetimes with no offset', async () => {
    const noOffset = await ctx.callTool('reschedule_session', {
      caller_id: 'P014',
      role: 'parent',
      args: { session_id: 'S005', new_datetime: '2026-12-28T17:30:00.000' }
    });
    assert.equal(noOffset.body.ok, false);
    assert.equal(noOffset.body.error.code, 'invalid_request');

    const fracUtc = await ctx.callTool('reschedule_session', {
      caller_id: 'P014',
      role: 'parent',
      args: { session_id: 'S005', new_datetime: '2026-12-28T12:00:00.000Z' }
    });
    assert.equal(fracUtc.body.ok, true);
    assert.equal(fracUtc.body.data.session.start, '2026-12-28T17:30:00+05:30');

    const fracOffset = await ctx.callTool('reschedule_session', {
      caller_id: 'P014',
      role: 'parent',
      args: { session_id: 'S005', new_datetime: '2026-12-28T18:30:00.500+05:30' }
    });
    assert.equal(fracOffset.body.ok, true);
    assert.equal(fracOffset.body.data.session.start, '2026-12-28T18:30:00+05:30');
  });

  it('leaves state and actions_log.jsonl byte-for-byte untouched on refused reschedule and refused escalation', async () => {
    const beforeSessions = await ctx.callTool('list_sessions', {
      caller_id: 'P014',
      role: 'parent',
      args: { student_id: 'ST014' }
    });
    const beforeLog = ctx.readActionsLog();

    const refusedResched = await ctx.callTool('reschedule_session', {
      caller_id: 'P014',
      role: 'parent',
      args: { session_id: 'S005', new_datetime: '2026-12-31T17:00:00+05:30' }
    });
    assert.equal(refusedResched.body.ok, false);

    const refusedEsc = await ctx.callTool('escalate_to_coach', {
      caller_id: 'P014',
      role: 'parent',
      args: { student_id: 'ST014', reason: '   ', summary: 'Cannot be empty reason' }
    });
    assert.equal(refusedEsc.body.ok, false);

    const afterSessions = await ctx.callTool('list_sessions', {
      caller_id: 'P014',
      role: 'parent',
      args: { student_id: 'ST014' }
    });
    assert.deepStrictEqual(afterSessions.body, beforeSessions.body);
    assert.deepStrictEqual(ctx.readActionsLog(), beforeLog);
  });

  it('enforces monthly reschedule limit of 3 per student per month (F017)', async () => {
    const times = [
      '2026-12-25T16:00:00+05:30',
      '2026-12-27T16:00:00+05:30',
      '2026-12-28T16:00:00+05:30'
    ];
    for (const dt of times) {
      const okRes = await ctx.callTool('reschedule_session', {
        caller_id: 'P014',
        role: 'parent',
        args: { session_id: 'S005', new_datetime: dt }
      });
      assert.equal(okRes.body.ok, true);
    }

    const fourth = await ctx.callTool('reschedule_session', {
      caller_id: 'P014',
      role: 'parent',
      args: { session_id: 'S005', new_datetime: '2026-12-29T16:00:00+05:30' }
    });
    assert.equal(fourth.body.ok, false);
    assert.equal(fourth.body.error.code, 'invalid_request');
    assert.equal(ctx.readActionsLog().length, 3);
  });

  it('refuses empty, oversized, and exact-duplicate escalate_to_coach and log_feedback submissions by the same caller without logging', async () => {
    const emptyEsc = await ctx.callTool('escalate_to_coach', {
      caller_id: 'P009',
      role: 'parent',
      args: { student_id: 'ST009', reason: '   ', summary: 'Valid summary' }
    });
    assert.equal(emptyEsc.body.error.code, 'invalid_request');

    const bigFb = await ctx.callTool('log_feedback', {
      caller_id: 'ST010',
      role: 'teen',
      args: { student_id: 'ST010', text: 'x'.repeat(2001) }
    });
    assert.equal(bigFb.body.error.code, 'invalid_request');

    const firstEsc = await ctx.callTool('escalate_to_coach', {
      caller_id: 'P009',
      role: 'parent',
      args: { student_id: 'ST009', reason: 'mentor_change', summary: 'Evening clash.' }
    });
    assert.equal(firstEsc.body.ok, true);

    const dupEsc = await ctx.callTool('escalate_to_coach', {
      caller_id: 'P009',
      role: 'parent',
      args: { student_id: 'ST009', reason: 'mentor_change', summary: 'Evening clash.' }
    });
    assert.equal(dupEsc.body.ok, false);
    assert.equal(dupEsc.body.error.code, 'invalid_request');

    const firstFb = await ctx.callTool('log_feedback', {
      caller_id: 'ST010',
      role: 'teen',
      args: { student_id: 'ST010', text: 'Too fast.' }
    });
    assert.equal(firstFb.body.ok, true);

    const dupFb = await ctx.callTool('log_feedback', {
      caller_id: 'ST010',
      role: 'teen',
      args: { student_id: 'ST010', text: 'Too fast.' }
    });
    assert.equal(dupFb.body.ok, false);
    assert.equal(dupFb.body.error.code, 'invalid_request');

    assert.equal(ctx.readActionsLog().length, 2);
  });
});

