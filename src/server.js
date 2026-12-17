const express = require('express');
const Ajv = require('ajv');

const { ToolError } = require('./errors');
const store = require('./store');
const { toolDefs } = require('./toolDefs');
const { listStudents } = require('./tools/list_students');
const { getRoadmap } = require('./tools/get_roadmap');
const { listSessions } = require('./tools/list_sessions');
const { getProgress } = require('./tools/get_progress');
const { searchFaqs } = require('./tools/search_faqs');
const { rescheduleSession } = require('./tools/reschedule_session');
const { escalateToCoach } = require('./tools/escalate_to_coach');
const { logFeedback } = require('./tools/log_feedback');

const HANDLERS = {
  list_students: listStudents,
  get_roadmap: getRoadmap,
  list_sessions: listSessions,
  get_progress: getProgress,
  search_faqs: searchFaqs,
  reschedule_session: rescheduleSession,
  escalate_to_coach: escalateToCoach,
  log_feedback: logFeedback
};

const ajv = new Ajv({ allErrors: false, strict: true });

const validateEnvelope = ajv.compile({
  type: 'object',
  additionalProperties: false,
  required: ['caller_id', 'role', 'args'],
  properties: {
    caller_id: { type: 'string', minLength: 1 },
    role: { type: 'string', enum: ['teen', 'parent', 'coach'] },
    args: { type: 'object' }
  }
});

const toolValidators = new Map(
  toolDefs.map((def) => [def.name, ajv.compile(def.parameters)])
);

function formatAjvError(errors) {
  if (!errors || errors.length === 0) return 'Invalid request arguments';
  const err = errors[0];
  if (err.keyword === 'additionalProperties') {
    return `Unknown argument: ${err.params.additionalProperty}`;
  }
  const loc = err.instancePath ? err.instancePath.slice(1) : 'request';
  return `${loc} ${err.message}`;
}

const app = express();
app.use(express.json());

app.get('/tools', (_req, res) => {
  res.json({ tools: toolDefs });
});

app.post('/reset', (_req, res) => {
  store.reset();
  res.json({ ok: true });
});

app.post('/tools/:toolName', (req, res, next) => {
  try {
    const { toolName } = req.params;
    const handler = HANDLERS[toolName];
    const validateArgs = toolValidators.get(toolName);
    if (!handler || !validateArgs) {
      throw new ToolError('not_found', `Unknown tool: ${toolName}`);
    }

    if (!validateEnvelope(req.body)) {
      throw new ToolError('invalid_request', formatAjvError(validateEnvelope.errors));
    }

    const { caller_id, role, args } = req.body;
    if (!validateArgs(args)) {
      throw new ToolError('invalid_request', formatAjvError(validateArgs.errors));
    }

    const data = handler(store.getState(), { caller_id, role }, args);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
});

app.all(['/tools', '/tools/:toolName', '/reset'], (req, _res, next) => {
  next(new ToolError('invalid_request', `Method ${req.method} is not allowed on ${req.path}`));
});

app.use((req, _res, next) => {
  next(new ToolError('not_found', `Unknown route: ${req.method} ${req.path}`));
});

app.use((err, _req, res, _next) => {
  if (err && typeof err.status === 'number' && err.status >= 400 && err.status < 500 && !(err instanceof ToolError)) {
    const message =
      err instanceof SyntaxError && err.type === 'entity.parse.failed'
        ? 'Malformed JSON request body'
        : err.message || 'Invalid request body';
    return res.status(err.status).json({
      ok: false,
      error: { code: 'invalid_request', message }
    });
  }

  if (err instanceof ToolError) {
    return res.status(err.status).json({
      ok: false,
      error: { code: err.code, message: err.message }
    });
  }

  console.error(err);
  return res.status(500).json({
    ok: false,
    error: { code: 'invalid_request', message: 'Internal server error' }
  });
});

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () => {
    console.log(`Alcovia tool service listening on port ${port}`);
  });
}

module.exports = { app };

