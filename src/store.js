const fs = require('fs');
const path = require('path');
const { normalizeLogDate, parseIsoDateOnly, parseIsoDateTimeMs, toIstIsoString } = require('./clock');

const DATA_DIR = path.join(__dirname, '..', 'data');
const LOG_PATH = path.join(__dirname, '..', 'actions_log.jsonl');

function readJson(filename) {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, filename), 'utf8'));
}

function normalizeId(id) {
  return typeof id === 'string' ? id.trim().toUpperCase() : '';
}

function buildInitialData() {
  const students = readJson('students.json').map((s) => ({
    ...s,
    student_id: normalizeId(s.student_id),
    name: s.name.trim(),
    coach_id: normalizeId(s.coach_id),
    parent_ids: s.parent_ids.map(normalizeId)
  }));

  const parents = readJson('parents.json').map((p) => ({
    ...p,
    parent_id: normalizeId(p.parent_id),
    name: p.name.trim(),
    student_ids: p.student_ids.map(normalizeId)
  }));

  const coaches = readJson('coaches.json').map((c) => ({
    ...c,
    coach_id: normalizeId(c.coach_id),
    name: c.name.trim(),
    student_ids: c.student_ids.map(normalizeId)
  }));

  const roadmaps = readJson('roadmaps.json').map((r) => ({
    ...r,
    student_id: normalizeId(r.student_id)
  }));

  // Deduplicate sessions by session_id (S057 appears twice) and normalize UTC timestamps to +05:30
  const seenSessionIds = new Set();
  const sessions = [];
  for (const s of readJson('sessions.json')) {
    const sid = normalizeId(s.session_id);
    if (seenSessionIds.has(sid)) continue;
    seenSessionIds.add(sid);
    const startMs = parseIsoDateTimeMs(s.start);
    if (startMs === null) {
      console.warn(`Unparseable session start for ${sid}: ${s.start}`);
    }
    sessions.push({
      ...s,
      session_id: sid,
      student_id: normalizeId(s.student_id),
      start: startMs !== null ? toIstIsoString(startMs) : null,
      startMs
    });
  }

  const progressLogs = readJson('progress_logs.json').map((l) => {
    const logId = normalizeId(l.log_id);
    const parsedDate = normalizeLogDate(l.date);
    if (parsedDate === null) {
      console.warn(`Unparseable progress log date for ${logId}: ${l.date}`);
    }
    return {
      ...l,
      log_id: logId,
      student_id: normalizeId(l.student_id),
      date: parsedDate,
      logged_by: normalizeId(l.logged_by)
    };
  });

  // Exclude superseded FAQs that share the exact same question with an older updated_at
  const rawFaqs = readJson('faqs.json');
  const latestByQuestion = new Map();
  for (const f of rawFaqs) {
    const qKey = f.question.trim().toLowerCase();
    const prev = latestByQuestion.get(qKey);
    const fDate = Date.parse(parseIsoDateOnly(f.updated_at) || '');
    const prevDate = prev ? Date.parse(parseIsoDateOnly(prev.updated_at) || '') : -Infinity;
    if (!prev || fDate > prevDate) {
      latestByQuestion.set(qKey, f);
    }
  }
  const activeFaqIds = new Set([...latestByQuestion.values()].map((f) => f.faq_id));
  const faqs = rawFaqs.filter((f) => activeFaqIds.has(f.faq_id));

  return {
    students,
    parents,
    coaches,
    roadmaps,
    sessions,
    progressLogs,
    faqs
  };
}

const initialData = buildInitialData();

let state = null;

function reset() {
  state = {
    ...structuredClone(initialData),
    actionsLog: [],
    nextTaskSeq: 1,
    nextFeedbackSeq: 1
  };
  fs.writeFileSync(LOG_PATH, '', 'utf8');
}

function getState() {
  if (!state) reset();
  return state;
}

function nextTaskId() {
  const s = getState();
  const id = `T-${String(s.nextTaskSeq).padStart(4, '0')}`;
  s.nextTaskSeq += 1;
  return id;
}

function nextFeedbackId() {
  const s = getState();
  const id = `FB-${String(s.nextFeedbackSeq).padStart(4, '0')}`;
  s.nextFeedbackSeq += 1;
  return id;
}

function appendAction(entry) {
  const s = getState();
  s.actionsLog.push(entry);
  fs.appendFileSync(LOG_PATH, JSON.stringify(entry) + '\n', 'utf8');
}

reset();

module.exports = {
  normalizeId,
  reset,
  getState,
  nextTaskId,
  nextFeedbackId,
  appendAction,
  LOG_PATH
};

