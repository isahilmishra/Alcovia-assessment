const { authorize } = require('../auth');
const { getNowIso } = require('../clock');
const { ToolError } = require('../errors');
const { appendAction, nextFeedbackId } = require('../store');

const MAX_TEXT_LEN = 2000;

function logFeedback(state, caller, args) {
  const { callerId, role, student } = authorize(state, caller, {
    student_id: args.student_id,
    requireStudent: true
  });

  const textTrimmed = args.text.trim();
  if (!textTrimmed) {
    throw new ToolError('invalid_request', 'text must not be empty');
  }
  if (args.text.length > MAX_TEXT_LEN) {
    throw new ToolError('invalid_request', `text must be at most ${MAX_TEXT_LEN} characters`);
  }

  const text = args.text;

  const isDuplicate = state.actionsLog.some(
    (a) =>
      a.tool === 'log_feedback' &&
      a.caller_id === callerId &&
      a.student_id === student.student_id &&
      a.text === text
  );
  if (isDuplicate) {
    throw new ToolError('invalid_request', 'Duplicate feedback already logged');
  }

  const feedbackId = nextFeedbackId();
  appendAction({
    tool: 'log_feedback',
    feedback_id: feedbackId,
    caller_id: callerId,
    role,
    student_id: student.student_id,
    text,
    timestamp: getNowIso()
  });

  return {
    feedback: {
      feedback_id: feedbackId,
      student_id: student.student_id
    }
  };
}

module.exports = { logFeedback };

