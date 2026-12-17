const { ToolError } = require('./errors');
const { normalizeId } = require('./store');

function resolveCaller(state, callerIdRaw, role) {
  const callerId = normalizeId(callerIdRaw);
  if (!callerId) {
    throw new ToolError('forbidden', 'Invalid caller identity');
  }

  let callerRecord = null;
  if (role === 'teen') {
    callerRecord = state.students.find((s) => s.student_id === callerId) || null;
  } else if (role === 'parent') {
    callerRecord = state.parents.find((p) => p.parent_id === callerId) || null;
  } else if (role === 'coach') {
    callerRecord = state.coaches.find((c) => c.coach_id === callerId) || null;
  }

  if (!callerRecord) {
    throw new ToolError('forbidden', 'Caller identity does not match the specified role');
  }

  // students.json is the single source of truth for parent and coach links
  let allowedStudents;
  if (role === 'teen') {
    allowedStudents = [callerRecord];
  } else if (role === 'parent') {
    allowedStudents = state.students.filter((s) => s.parent_ids.includes(callerId));
  } else {
    allowedStudents = state.students.filter((s) => s.coach_id === callerId);
  }

  return {
    callerId,
    role,
    allowedStudents,
    allowedStudentIds: new Set(allowedStudents.map((s) => s.student_id))
  };
}

function authorize(state, caller, options = {}) {
  const identity = resolveCaller(state, caller.caller_id, caller.role);
  const { student_id: studentIdRaw, session_id: sessionIdRaw, requireStudent = false } = options;

  let session = null;
  let targetStudentId = null;

  if (sessionIdRaw !== undefined) {
    const sessionId = normalizeId(sessionIdRaw);
    session = state.sessions.find((s) => s.session_id === sessionId) || null;
    if (!session) {
      throw new ToolError('not_found', 'Session not found');
    }
    if (!identity.allowedStudentIds.has(session.student_id)) {
      throw new ToolError('forbidden', 'You are not authorized to access this session');
    }
    targetStudentId = session.student_id;
  } else if (studentIdRaw !== undefined) {
    const studentId = normalizeId(studentIdRaw);
    if (!identity.allowedStudentIds.has(studentId)) {
      throw new ToolError('forbidden', 'You are not authorized to access this student');
    }
    targetStudentId = studentId;
  } else if (requireStudent) {
    if (identity.allowedStudents.length === 0) {
      throw new ToolError('forbidden', 'No students are linked to this caller');
    }
    if (identity.allowedStudents.length > 1) {
      throw new ToolError(
        'needs_clarification',
        'Multiple students are linked to your account. Please specify student_id.'
      );
    }
    targetStudentId = identity.allowedStudents[0].student_id;
  }

  const student = targetStudentId
    ? identity.allowedStudents.find((s) => s.student_id === targetStudentId) || null
    : null;

  return {
    ...identity,
    student,
    session
  };
}

module.exports = { authorize };

