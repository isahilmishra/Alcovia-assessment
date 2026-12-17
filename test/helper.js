const fs = require('fs');
const path = require('path');

const { app } = require('../src/server');

async function startTestServer() {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  async function callTool(tool, body) {
    const res = await fetch(`${baseUrl}/tools/${tool}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body)
    });
    return { status: res.status, body: await res.json() };
  }

  async function reset() {
    const res = await fetch(`${baseUrl}/reset`, { method: 'POST' });
    return { status: res.status, body: await res.json() };
  }

  async function getTools() {
    const res = await fetch(`${baseUrl}/tools`);
    return { status: res.status, body: await res.json() };
  }

  function readActionsLog() {
    const logPath = path.join(__dirname, '..', 'actions_log.jsonl');
    const raw = fs.readFileSync(logPath, 'utf8').trim();
    if (!raw) return [];
    return raw.split('\n').map((line) => JSON.parse(line));
  }

  return {
    baseUrl,
    callTool,
    reset,
    getTools,
    readActionsLog,
    close: () => new Promise((resolve) => server.close(resolve))
  };
}

module.exports = { startTestServer };

