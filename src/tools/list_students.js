const { authorize } = require('../auth');
const { ToolError } = require('../errors');

function formatStudent(s) {
  return {
    student_id: s.student_id,
    name: s.name,
    grade: s.grade,
    coach_id: s.coach_id,
    status: s.status
  };
}

function listStudents(state, caller, args) {
  const { allowedStudents } = authorize(state, caller);

  if (args.name === undefined) {
    return { students: allowedStudents.map(formatStudent) };
  }

  const query = args.name.trim().toLowerCase();
  if (!query) {
    throw new ToolError('invalid_request', 'name filter must not be empty');
  }

  const matches = allowedStudents.filter((s) => s.name.toLowerCase().includes(query));
  if (matches.length > 1) {
    const candidates = matches.map((s) => `${s.student_id} (${s.name})`).join(', ');
    throw new ToolError(
      'needs_clarification',
      `Multiple accessible students match "${args.name.trim()}": ${candidates}. Please specify student_id.`
    );
  }

  return { students: matches.map(formatStudent) };
}

module.exports = { listStudents, formatStudent };

