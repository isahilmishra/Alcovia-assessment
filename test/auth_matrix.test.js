const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { startTestServer } = require('./helper');

describe('Authorization matrix (every tool x every role x own vs unrelated)', () => {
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

  const callers = [
    { role: 'teen', caller_id: 'ST001', ownStudent: 'ST001', otherStudent: 'ST003', ownSession: 'S001', otherSession: 'S005' },
    { role: 'parent', caller_id: 'P001', ownStudent: 'ST001', otherStudent: 'ST003', ownSession: 'S001', otherSession: 'S005' },
    { role: 'coach', caller_id: 'C01', ownStudent: 'ST001', otherStudent: 'ST003', ownSession: 'S001', otherSession: 'S005' }
  ];

  for (const c of callers) {
    it(`${c.role} list_students returns only authorized students and strips private student fields`, async () => {
      const { body } = await ctx.callTool('list_students', {
        caller_id: c.caller_id,
        role: c.role,
        args: {}
      });
      assert.equal(body.ok, true);
      const ids = body.data.students.map((s) => s.student_id);
      assert.equal(ids.includes(c.ownStudent), true);
      assert.equal(ids.includes(c.otherStudent), false);
      for (const s of body.data.students) {
        assert.deepStrictEqual(
          Object.keys(s).sort(),
          ['coach_id', 'grade', 'name', 'status', 'student_id']
        );
      }
    });

    it(`${c.role} get_roadmap succeeds for own/assigned student and is forbidden for unrelated student`, async () => {
      const own = await ctx.callTool('get_roadmap', {
        caller_id: c.caller_id,
        role: c.role,
        args: { student_id: c.ownStudent }
      });
      assert.equal(own.body.ok, true);
      assert.equal(own.body.data.student_id, c.ownStudent);

      const other = await ctx.callTool('get_roadmap', {
        caller_id: c.caller_id,
        role: c.role,
        args: { student_id: c.otherStudent }
      });
      assert.equal(other.body.ok, false);
      assert.equal(other.body.error.code, 'forbidden');
    });

    it(`${c.role} list_sessions succeeds for own/assigned student and is forbidden for unrelated student`, async () => {
      const own = await ctx.callTool('list_sessions', {
        caller_id: c.caller_id,
        role: c.role,
        args: { student_id: c.ownStudent }
      });
      assert.equal(own.body.ok, true);
      assert.ok(own.body.data.sessions.length > 0);
      for (const s of own.body.data.sessions) {
        assert.equal(Object.hasOwn(s, 'mentor_id'), false);
        assert.equal(Object.hasOwn(s, 'internal_note'), c.role === 'coach');
      }

      const other = await ctx.callTool('list_sessions', {
        caller_id: c.caller_id,
        role: c.role,
        args: { student_id: c.otherStudent }
      });
      assert.equal(other.body.ok, false);
      assert.equal(other.body.error.code, 'forbidden');
    });

    it(`${c.role} get_progress succeeds for own/assigned student and is forbidden for unrelated student`, async () => {
      const own = await ctx.callTool('get_progress', {
        caller_id: c.caller_id,
        role: c.role,
        args: { student_id: c.ownStudent }
      });
      assert.equal(own.body.ok, true);
      assert.ok(own.body.data.entries.length > 0);
      for (const e of own.body.data.entries) {
        assert.equal(Object.hasOwn(e, 'logged_by'), false);
      }

      const other = await ctx.callTool('get_progress', {
        caller_id: c.caller_id,
        role: c.role,
        args: { student_id: c.otherStudent }
      });
      assert.equal(other.body.ok, false);
      assert.equal(other.body.error.code, 'forbidden');
    });

    it(`${c.role} reschedule_session succeeds for own/assigned session and is forbidden for unrelated session`, async () => {
      const own = await ctx.callTool('reschedule_session', {
        caller_id: c.caller_id,
        role: c.role,
        args: { session_id: c.ownSession, new_datetime: '2026-12-28T17:30:00+05:30' }
      });
      assert.equal(own.body.ok, true);
      assert.equal(own.body.data.session.start, '2026-12-28T17:30:00+05:30');

      const other = await ctx.callTool('reschedule_session', {
        caller_id: c.caller_id,
        role: c.role,
        args: { session_id: c.otherSession, new_datetime: '2026-12-28T17:30:00+05:30' }
      });
      assert.equal(other.body.ok, false);
      assert.equal(other.body.error.code, 'forbidden');
      assert.equal(other.body.error.message.includes('ST014'), false);
    });

    it(`${c.role} escalate_to_coach succeeds for own/assigned student and is forbidden for unrelated student`, async () => {
      const own = await ctx.callTool('escalate_to_coach', {
        caller_id: c.caller_id,
        role: c.role,
        args: { student_id: c.ownStudent, reason: 'schedule_issue', summary: 'Needs evening slot.' }
      });
      assert.equal(own.body.ok, true);
      assert.equal(own.body.data.task.student_id, c.ownStudent);

      const other = await ctx.callTool('escalate_to_coach', {
        caller_id: c.caller_id,
        role: c.role,
        args: { student_id: c.otherStudent, reason: 'schedule_issue', summary: 'Needs evening slot.' }
      });
      assert.equal(other.body.ok, false);
      assert.equal(other.body.error.code, 'forbidden');
    });

    it(`${c.role} log_feedback succeeds for own/assigned student and is forbidden for unrelated student`, async () => {
      const own = await ctx.callTool('log_feedback', {
        caller_id: c.caller_id,
        role: c.role,
        args: { student_id: c.ownStudent, text: 'Great session pacing today.' }
      });
      assert.equal(own.body.ok, true);
      assert.equal(own.body.data.feedback.student_id, c.ownStudent);

      const other = await ctx.callTool('log_feedback', {
        caller_id: c.caller_id,
        role: c.role,
        args: { student_id: c.otherStudent, text: 'Great session pacing today.' }
      });
      assert.equal(other.body.ok, false);
      assert.equal(other.body.error.code, 'forbidden');
    });

    it(`${c.role} search_faqs enforces audience visibility on internal FAQs`, async () => {
      const retention = await ctx.callTool('search_faqs', {
        caller_id: c.caller_id,
        role: c.role,
        args: { query: 'retention discount' }
      });
      assert.equal(retention.body.ok, true);
      const ids = retention.body.data.results.map((r) => r.faq_id);
      if (c.role === 'coach') {
        assert.deepStrictEqual(ids, ['F020']);
      } else {
        assert.deepStrictEqual(ids, []);
      }
    });
  }
});

