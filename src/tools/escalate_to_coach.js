const { authorize } = require('../auth');
const { getNowIso } = require('../clock');
const { ToolError } = require('../errors');
const { appendAction, nextTaskId } = require('../store');

const MAX_REASON_LEN = 100;
const MAX_SUMMARY_LEN = 2000;

function escalateToCoach(state, caller, args) {
  const { callerId, role, student } = authorize(state, caller, {
    student_id: args.student_id,
    requireStudent: true
  });

  const reasonTrimmed = args.reason.trim();
  const summaryTrimmed = args.summary.trim();

  if (!reasonTrimmed) {
    throw new ToolError('invalid_request', 'reason must not be empty');
  }
  if (args.reason.length > MAX_REASON_LEN) {
    throw new ToolError('invalid_request', `reason must be at most ${MAX_REASON_LEN} characters`);
  }
  if (!summaryTrimmed) {
    throw new ToolError('invalid_request', 'summary must not be empty');
  }
  if (args.summary.length > MAX_SUMMARY_LEN) {
    throw new ToolError('invalid_request', `summary must be at most ${MAX_SUMMARY_LEN} characters`);
  }

  const reason = args.reason;
  const summary = args.summary;

  const isDuplicate = state.actionsLog.some(
    (a) =>
      a.tool === 'escalate_to_coach' &&
      a.caller_id === callerId &&
      a.student_id === student.student_id &&
      a.reason === reason &&
      a.summary === summary
  );
  if (isDuplicate) {
    throw new ToolError('invalid_request', 'Duplicate escalation already logged');
  }

  const taskId = nextTaskId();
  appendAction({
    tool: 'escalate_to_coach',
    task_id: taskId,
    caller_id: callerId,
    role,
    student_id: student.student_id,
    coach_id: student.coach_id,
    reason,
    summary,
    timestamp: getNowIso()
  });

  return {
    task: {
      task_id: taskId,
      student_id: student.student_id,
      coach_id: student.coach_id,
      reason
    }
  };
}

module.exports = { escalateToCoach };

