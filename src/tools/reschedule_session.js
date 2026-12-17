const { authorize } = require('../auth');
const {
  getNowMs,
  parseIsoDateTimeMs,
  toIstDateString,
  toIstIsoString
} = require('../clock');
const { ToolError } = require('../errors');
const { appendAction } = require('../store');
const { formatSession } = require('./list_sessions');

const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;
const MAX_RESCHEDULES_PER_MONTH = 3;
const WINTER_BREAK_START = '2026-12-30';
const WINTER_BREAK_END = '2027-01-03';

function rescheduleSession(state, caller, args) {
  const { callerId, role, student, session } = authorize(state, caller, {
    session_id: args.session_id
  });

  if (student.status !== 'active') {
    throw new ToolError('invalid_request', 'Cannot reschedule a session for a paused student');
  }

  if (session.status !== 'scheduled') {
    throw new ToolError('invalid_request', `Cannot reschedule a session with status "${session.status}"`);
  }

  const nowMs = getNowMs();
  const currentStartMs = parseIsoDateTimeMs(session.start);

  if (currentStartMs <= nowMs) {
    throw new ToolError('invalid_request', 'Cannot reschedule a session that is already in the past');
  }

  if (currentStartMs - nowMs < TWELVE_HOURS_MS) {
    throw new ToolError(
      'invalid_request',
      'Sessions require at least 12 hours notice to reschedule'
    );
  }

  const currentMonth = toIstDateString(nowMs).slice(0, 7);
  const reschedulesThisMonth = state.actionsLog.filter(
    (a) =>
      a.tool === 'reschedule_session' &&
      a.student_id === student.student_id &&
      toIstDateString(parseIsoDateTimeMs(a.timestamp)).slice(0, 7) === currentMonth
  ).length;

  if (reschedulesThisMonth >= MAX_RESCHEDULES_PER_MONTH) {
    throw new ToolError(
      'invalid_request',
      `Monthly reschedule limit (${MAX_RESCHEDULES_PER_MONTH}) reached for this student`
    );
  }

  const newStartMs = parseIsoDateTimeMs(args.new_datetime);
  if (newStartMs === null) {
    throw new ToolError(
      'invalid_request',
      'new_datetime must be a valid ISO-8601 datetime with explicit timezone offset, e.g. 2026-12-28T17:30:00+05:30'
    );
  }

  if (newStartMs <= nowMs) {
    throw new ToolError('invalid_request', 'new_datetime must be in the future');
  }

  if (newStartMs === currentStartMs) {
    throw new ToolError('invalid_request', 'Session is already scheduled at this date and time');
  }

  const newIstDate = toIstDateString(newStartMs);
  if (newIstDate >= WINTER_BREAK_START && newIstDate <= WINTER_BREAK_END) {
    throw new ToolError(
      'invalid_request',
      `Cannot schedule sessions during winter break (${WINTER_BREAK_START} to ${WINTER_BREAK_END})`
    );
  }

  const newEndMs = newStartMs + session.duration_min * 60000;
  const hasClash = state.sessions.some((other) => {
    if (other.session_id === session.session_id) return false;
    if (other.student_id !== student.student_id) return false;
    if (other.status !== 'scheduled') return false;
    const otherStart = parseIsoDateTimeMs(other.start);
    const otherEnd = otherStart + other.duration_min * 60000;
    return newStartMs < otherEnd && otherStart < newEndMs;
  });

  if (hasClash) {
    throw new ToolError(
      'invalid_request',
      'new_datetime clashes with another scheduled session for this student'
    );
  }

  const oldStart = session.start;
  session.start = toIstIsoString(newStartMs);

  appendAction({
    tool: 'reschedule_session',
    caller_id: callerId,
    role,
    student_id: student.student_id,
    session_id: session.session_id,
    old_start: oldStart,
    new_start: session.start,
    timestamp: toIstIsoString(nowMs)
  });

  return { session: formatSession(session, role) };
}

module.exports = { rescheduleSession };

