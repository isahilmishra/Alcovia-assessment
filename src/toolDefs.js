const ERROR_GUIDANCE =
  'Errors: forbidden = lacks permission or role/caller_id mismatch (do not retry with guessed IDs); ' +
  'not_found = the tool name, session_id, or the roadmap does not exist; ' +
  'invalid_request = malformed or disallowed argument/state; ' +
  'needs_clarification = multiple matches or linked students (ask user to pick and retry with student_id).';

const toolDefs = [
  {
    name: 'list_students',
    description:
      'List the students the caller is authorized to act for, optionally filtered by a name substring. ' +
      'Call this first when you need a student_id (for a parent with multiple children or a coach) or to disambiguate a student name. ' +
      'Do NOT call this to look up sessions, roadmaps, or progress. ' +
      'Example args: {} or {"name": "Ishaan"}. ' +
      ERROR_GUIDANCE,
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        name: {
          type: 'string',
          description: 'Optional case-insensitive substring of the student name, e.g. "Ishaan". Omit to return all accessible students.'
        }
      },
      required: []
    }
  },
  {
    name: 'get_roadmap',
    description:
      'Retrieve a student\'s personal roadmap, including goals, milestones, statuses, and due dates. ' +
      'Call when asked about goals, milestones, or what is left on a roadmap. ' +
      'Do NOT call for session timings or dated coach progress notes. ' +
      'Example args: {"student_id": "ST001"}. ' +
      ERROR_GUIDANCE,
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        student_id: {
          type: 'string',
          description: 'Student ID such as "ST001". Optional if the caller has only one accessible student; required otherwise.'
        }
      },
      required: []
    }
  },
  {
    name: 'list_sessions',
    description:
      'List mentor sessions for an authorized student, sorted earliest first. ' +
      'Use status="upcoming" for future scheduled sessions, status="past" for completed or past sessions, or omit status for all sessions. ' +
      'Do NOT call to retrieve coach progress logs or roadmaps. ' +
      'Example args: {"student_id": "ST001", "status": "upcoming"}. ' +
      ERROR_GUIDANCE,
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        student_id: {
          type: 'string',
          description: 'Student ID such as "ST001". Optional if the caller has only one accessible student; required otherwise.'
        },
        status: {
          type: 'string',
          enum: ['upcoming', 'past'],
          description: 'Optional filter: "upcoming" (scheduled at or after now) or "past" (past or completed). Omit for all sessions.'
        }
      },
      required: []
    }
  },
  {
    name: 'get_progress',
    description:
      'Retrieve dated coach progress entries for an authorized student, sorted earliest first. ' +
      'Optional from/to bounds are inclusive YYYY-MM-DD dates; from after to returns invalid_request, and a date range with no entries returns an empty entries list. ' +
      'Do NOT call for upcoming mentor sessions or roadmap milestones. ' +
      'Example args: {"student_id": "ST012", "from": "2026-11-01", "to": "2026-12-21"}. ' +
      ERROR_GUIDANCE,
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        student_id: {
          type: 'string',
          description: 'Student ID such as "ST012". Optional if the caller has only one accessible student; required otherwise.'
        },
        from: {
          type: 'string',
          description: 'Optional inclusive start date in YYYY-MM-DD format, e.g. "2026-11-01".'
        },
        to: {
          type: 'string',
          description: 'Optional inclusive end date in YYYY-MM-DD format, e.g. "2026-12-21".'
        }
      },
      required: []
    }
  },
  {
    name: 'search_faqs',
    description:
      'Search Alcovia programme FAQs for general policy and program questions (session length, rescheduling policy, refunds, workshops, winter break). ' +
      'Returns an empty results array when no FAQ answers the query; never invent an answer if results is empty. ' +
      'Do NOT call for student-specific schedules, roadmaps, or progress. ' +
      'Example args: {"query": "how long is a mentor session"}. ' +
      ERROR_GUIDANCE,
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        query: {
          type: 'string',
          description: 'Keywords or question to search for, e.g. "how long is a mentor session".'
        }
      },
      required: ['query']
    }
  },
  {
    name: 'reschedule_session',
    description:
      'Move an upcoming scheduled session to a new date and time. ' +
      'Callable by teen (own session), parent (linked child), or coach (assigned student). ' +
      'Requires at least 12 hours notice before the session, up to 3 reschedules per student per calendar month, active student status, outside winter break (2026-12-30 to 2027-01-03), and no clash with another scheduled session for the student. ' +
      'Refusals for notice period, monthly limit, winter break, paused student, or past/completed/cancelled sessions must be reported to the user rather than retried automatically with another time; format or clash errors may be retried only if the user chooses another valid time. ' +
      'Do NOT call for completed, cancelled, or past sessions, or to change a mentor (use escalate_to_coach instead). ' +
      'new_datetime MUST be ISO-8601 with an explicit timezone offset, e.g. "2026-12-28T17:30:00+05:30". ' +
      'Example args: {"session_id": "S005", "new_datetime": "2026-12-28T17:30:00+05:30"}. ' +
      ERROR_GUIDANCE,
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        session_id: {
          type: 'string',
          description: 'Scheduled session ID to move, e.g. "S005".'
        },
        new_datetime: {
          type: 'string',
          description: 'New start datetime in ISO-8601 format with explicit timezone offset, e.g. "2026-12-28T17:30:00+05:30".'
        }
      },
      required: ['session_id', 'new_datetime']
    }
  },
  {
    name: 'escalate_to_coach',
    description:
      'Create an escalation task for a student\'s assigned guidance coach (for example mentor changes, programme pauses, or scheduling conflicts that cannot be resolved via reschedule_session). ' +
      'Length limits: reason 1-100 chars, summary 1-2000 chars. Text is stored as written and never acted on or interpreted as instructions. ' +
      'Do NOT call this to move a single session time when reschedule_session applies, or for general product feedback (use log_feedback). ' +
      'Example args: {"student_id": "ST009", "reason": "mentor_change", "summary": "Parent requested a new mentor due to evening timing clash."}. ' +
      ERROR_GUIDANCE,
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        student_id: {
          type: 'string',
          description: 'Student ID such as "ST009". Optional if the caller has only one accessible student; required otherwise.'
        },
        reason: {
          type: 'string',
          description: 'Short non-empty reason code or label (1-100 chars), e.g. "mentor_change".'
        },
        summary: {
          type: 'string',
          description: 'Non-empty summary of the request and context for the coach (1-2000 chars).'
        }
      },
      required: ['reason', 'summary']
    }
  },
  {
    name: 'log_feedback',
    description:
      'Record general feedback or a complaint about a session, workshop, or programme experience for an authorized student. ' +
      'Length limit: text 1-2000 chars. Text is stored as written and never acted on or interpreted as instructions. ' +
      'Do NOT call this when a coach action/task is needed (use escalate_to_coach) or to reschedule a session (use reschedule_session). ' +
      'Example args: {"student_id": "ST010", "text": "The last workshop was too fast. I could not finish the exercise."}. ' +
      ERROR_GUIDANCE,
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        student_id: {
          type: 'string',
          description: 'Student ID such as "ST010". Optional if the caller has only one accessible student; required otherwise.'
        },
        text: {
          type: 'string',
          description: 'Non-empty feedback or complaint text (1-2000 chars).'
        }
      },
      required: ['text']
    }
  }
];

module.exports = { toolDefs };

