const { authorize } = require('../auth');
const { getNowMs, parseIsoDateTimeMs } = require('../clock');

function formatSession(session, role) {
  const formatted = {
    session_id: session.session_id,
    student_id: session.student_id,
    type: session.type,
    mentor_name: session.mentor_name,
    start: session.start,
    duration_min: session.duration_min,
    status: session.status,
    summary: session.summary_for_family || null
  };
  if (role === 'coach') {
    formatted.internal_note = session.internal_note ?? null;
  }
  return formatted;
}

function listSessions(state, caller, args) {
  const { role, student } = authorize(state, caller, {
    student_id: args.student_id,
    requireStudent: true
  });

  const nowMs = getNowMs();
  let sessions = state.sessions.filter((s) => s.student_id === student.student_id);

  if (args.status === 'upcoming') {
    sessions = sessions.filter((s) => {
      const ms = parseIsoDateTimeMs(s.start);
      return ms !== null && s.status === 'scheduled' && ms >= nowMs;
    });
  } else if (args.status === 'past') {
    sessions = sessions.filter((s) => {
      const ms = parseIsoDateTimeMs(s.start);
      if (ms === null) return false;
      return s.status === 'completed' || (s.status === 'scheduled' && ms < nowMs);
    });
  }

  sessions.sort((a, b) => {
    const aMs = parseIsoDateTimeMs(a.start);
    const bMs = parseIsoDateTimeMs(b.start);
    if (aMs === null && bMs === null) return 0;
    if (aMs === null) return 1;
    if (bMs === null) return -1;
    return aMs - bMs;
  });
  return { sessions: sessions.map((s) => formatSession(s, role)) };
}

module.exports = { listSessions, formatSession };

