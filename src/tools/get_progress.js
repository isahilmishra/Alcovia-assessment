const { authorize } = require('../auth');
const { parseIsoDateOnly } = require('../clock');
const { ToolError } = require('../errors');

function getProgress(state, caller, args) {
  const { student } = authorize(state, caller, {
    student_id: args.student_id,
    requireStudent: true
  });

  let fromDate = null;
  let toDate = null;

  if (args.from !== undefined) {
    fromDate = parseIsoDateOnly(args.from);
    if (!fromDate) {
      throw new ToolError('invalid_request', 'from must be a valid calendar date in YYYY-MM-DD format');
    }
  }

  if (args.to !== undefined) {
    toDate = parseIsoDateOnly(args.to);
    if (!toDate) {
      throw new ToolError('invalid_request', 'to must be a valid calendar date in YYYY-MM-DD format');
    }
  }

  if (fromDate && toDate && fromDate > toDate) {
    throw new ToolError('invalid_request', 'from date must not be after to date');
  }

  const entries = state.progressLogs
    .filter((entry) => {
      if (entry.student_id !== student.student_id) return false;
      if (entry.date === null) return false;
      if (fromDate && entry.date < fromDate) return false;
      if (toDate && entry.date > toDate) return false;
      return true;
    })
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((entry) => ({
      log_id: entry.log_id,
      student_id: entry.student_id,
      date: entry.date,
      text: entry.text
    }));

  return { entries };
}

module.exports = { getProgress };

