export class GatewayError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export function createMobileGateway(configured, { pageUrl = location.href, fetcher = fetch } = {}) {
  const root = new URL(configured, pageUrl);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(root.hostname);
  if (root.protocol !== 'https:' && !(root.protocol === 'http:' && local)) {
    throw new Error('移动网关须使用 HTTPS，开发联调可使用本机回环地址。');
  }
  if (root.username || root.password || root.search || root.hash) throw new Error('移动网关地址格式不正确。');
  if (!root.pathname.endsWith('/')) root.pathname += '/';
  let token, account, capabilities = {};

  async function request(path, { params, body, signal, key, binary } = {}) {
    const url = new URL(path.replace(/^\//, ''), root);
    for (const [name, value] of Object.entries(params ?? {})) {
      for (const item of Array.isArray(value) ? value : [value]) {
        if (item != null && item !== '') url.searchParams.append(name, item);
      }
    }
    const headers = { Accept: binary ? '*/*' : 'application/json', 'X-Client-Version': 'bioradar-web/1.2' };
    if (token) headers.Authorization = 'Bearer ' + token;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (key) headers['Idempotency-Key'] = key;
    const timeout = AbortSignal.timeout(65000);
    const response = await fetcher(url, {
      method: body === undefined ? 'GET' : 'POST', headers, credentials: 'omit',
      redirect: 'error', signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    if (binary && response.ok) return response.blob();
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      if (response.status === 401) disconnect();
      throw new GatewayError(payload?.message || '网关请求失败（HTTP ' + response.status + '）。', response.status);
    }
    if (!payload || typeof payload.status !== 'string' || !Object.hasOwn(payload, 'data')) {
      throw new GatewayError('网关没有返回约定的数据格式。', response.status);
    }
    return payload;
  }

  function disconnect() { token = account = undefined; capabilities = {}; }
  return {
    get connected() { return Boolean(token); },
    get account() { return account; },
    get capabilities() { return capabilities; },
    async login(username, password, signal) {
      disconnect();
      const { data } = await request('auth/login', { body: { username, password }, signal });
      if (!data?.token) throw new Error('网关没有返回登录凭据。');
      token = data.token;
      account = data.user?.display_name || data.user?.name || username;
      capabilities = data.capabilities ?? {};
    },
    disconnect, request
  };
}
