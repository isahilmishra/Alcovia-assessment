const fs = require('fs');
const path = require('path');

const META_PATH = path.join(__dirname, '..', 'data', 'meta.json');
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const ISO_DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(Z|([+-])(\d{2}):(\d{2}))$/;
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DMY_DATE_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/;

function isValidCalendarDate(year, month, day) {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function parseIsoDateTimeMs(value) {
  if (typeof value !== 'string') return null;
  const m = ISO_DATETIME_RE.exec(value.trim());
  if (!m) return null;

  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hour = Number(m[4]);
  const minute = Number(m[5]);
  const second = Number(m[6] || '0');

  if (!isValidCalendarDate(year, month, day)) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;

  if (m[7] !== 'Z') {
    const offH = Number(m[9]);
    const offM = Number(m[10]);
    if (offH > 23 || offM > 59) return null;
  }

  const ms = Date.parse(value.trim());
  return Number.isNaN(ms) ? null : ms;
}

function parseIsoDateOnly(value) {
  if (typeof value !== 'string') return null;
  const m = ISO_DATE_RE.exec(value.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (!isValidCalendarDate(year, month, day)) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

function normalizeLogDate(value) {
  const iso = parseIsoDateOnly(value);
  if (iso) return iso;
  if (typeof value !== 'string') return null;
  const m = DMY_DATE_RE.exec(value.trim());
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  if (!isValidCalendarDate(year, month, day)) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function toIstDateString(ms) {
  return new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);
}

function toIstIsoString(ms) {
  return `${new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 19)}+05:30`;
}

function loadMeta() {
  const meta = JSON.parse(fs.readFileSync(META_PATH, 'utf8'));
  const nowMs = parseIsoDateTimeMs(meta.now);
  if (nowMs === null) {
    throw new Error(`Invalid meta.now value: ${meta.now}`);
  }
  return { nowIso: meta.now, nowMs };
}

const META = loadMeta();

function getNowIso() {
  return META.nowIso;
}

function getNowMs() {
  return META.nowMs;
}

module.exports = {
  getNowIso,
  getNowMs,
  parseIsoDateTimeMs,
  parseIsoDateOnly,
  normalizeLogDate,
  toIstDateString,
  toIstIsoString
};

