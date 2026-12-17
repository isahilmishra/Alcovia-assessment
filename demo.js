const fs = require('fs');
const path = require('path');
const { app } = require('./src/server');

async function call(baseUrl, tool, body) {
  const res = await fetch(`${baseUrl}/tools/${tool}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
  });
  return res.json();
}

async function main() {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    console.log('1. POST /reset');
    await fetch(`${baseUrl}/reset`, { method: 'POST' });

    console.log('2. Parent P014 reads own child ST014 sessions:');
    const ownSessions = await call(baseUrl, 'list_sessions', {
      caller_id: 'P014',
      role: 'parent',
      args: { student_id: 'ST014', status: 'upcoming' }
    });
    console.log(JSON.stringify(ownSessions, null, 2));

    console.log('3. Parent P014 asks for unrelated student ST001 roadmap (refused):');
    const forbidden = await call(baseUrl, 'get_roadmap', {
      caller_id: 'P014',
      role: 'parent',
      args: { student_id: 'ST001' }
    });
    console.log(JSON.stringify(forbidden, null, 2));

    console.log('4. Parent P014 reschedules session S005:');
    const rescheduled = await call(baseUrl, 'reschedule_session', {
      caller_id: 'P014',
      role: 'parent',
      args: { session_id: 'S005', new_datetime: '2026-12-28T17:30:00+05:30' }
    });
    console.log(JSON.stringify(rescheduled, null, 2));

    console.log('5. Re-read ST014 upcoming sessions:');
    const updatedSessions = await call(baseUrl, 'list_sessions', {
      caller_id: 'P014',
      role: 'parent',
      args: { student_id: 'ST014', status: 'upcoming' }
    });
    console.log(JSON.stringify(updatedSessions, null, 2));

    console.log('6. actions_log.jsonl:');
    console.log(fs.readFileSync(path.join(__dirname, 'actions_log.jsonl'), 'utf8').trim());
  } finally {
    server.close();
  }
}

main();

