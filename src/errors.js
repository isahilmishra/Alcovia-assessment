const STATUS_BY_CODE = {
  forbidden: 403,
  not_found: 404,
  invalid_request: 400,
  needs_clarification: 400
};

class ToolError extends Error {
  constructor(code, message) {
    if (!Object.hasOwn(STATUS_BY_CODE, code)) {
      throw new Error(`Invalid ToolError code: ${code}`);
    }
    super(message);
    this.name = 'ToolError';
    this.code = code;
    this.status = STATUS_BY_CODE[code];
  }
}

module.exports = { ToolError };

