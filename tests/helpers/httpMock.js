export function createMockReq({ body = {}, params = {}, query = {}, headers = {} } = {}) {
  return { body, params, query, headers };
}

export function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    sent: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    send(payload) {
      this.sent = payload;
      return this;
    },
    sendStatus(code) {
      this.statusCode = code;
      return this;
    },
  };
}
