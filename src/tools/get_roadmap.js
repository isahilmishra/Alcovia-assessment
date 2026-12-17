const { authorize } = require('../auth');
const { ToolError } = require('../errors');

function getRoadmap(state, caller, args) {
  const { student } = authorize(state, caller, {
    student_id: args.student_id,
    requireStudent: true
  });

  const roadmap = state.roadmaps.find((r) => r.student_id === student.student_id);
  if (!roadmap) {
    throw new ToolError('not_found', 'This student does not have a roadmap yet');
  }

  return structuredClone(roadmap);
}

module.exports = { getRoadmap };

