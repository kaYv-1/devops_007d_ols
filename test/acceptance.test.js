const test = require('node:test');
const assert = require('node:assert');

const baseUrl = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, options);
  const contentType = response.headers.get('content-type') || '';
  const text = await response.text();

  return {
    statusCode: response.status,
    headers: Object.fromEntries(response.headers.entries()),
    contentType,
    text,
  };
}

test('acceptance: GET / devuelve el mensaje principal', async () => {
  const response = await request('/');

  assert.strictEqual(response.statusCode, 200);
  assert.deepStrictEqual(JSON.parse(response.text), {
    message: 'micro-demo funcionando',
  });
});

test('acceptance: GET /health confirma servicio disponible', async () => {
  const response = await request('/health');

  assert.strictEqual(response.statusCode, 200);
  assert.deepStrictEqual(JSON.parse(response.text), { status: 'ok' });
});

test('acceptance: GET /metrics expone métricas Prometheus', async () => {
  const response = await request('/metrics');

  assert.strictEqual(response.statusCode, 200);
  assert.match(response.contentType, /text\/plain/);
  assert.match(response.text, /micro_demo_http_requests_total/);
  assert.match(response.text, /micro_demo_http_request_duration_seconds/);
});

test('acceptance: responde con un X-Request-ID válido y rutas inválidas devuelven 404', async () => {
  const missing = await request('/missing-path');
  assert.strictEqual(missing.statusCode, 404);
  assert.deepStrictEqual(JSON.parse(missing.text), { error: 'not found' });

  const health = await request('/health');
  assert.match(
    health.headers['x-request-id'],
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
  );
});

test('acceptance: métodos no permitidos devuelven 405', async () => {
  const response = await request('/health', { method: 'POST' });

  assert.strictEqual(response.statusCode, 405);
  assert.strictEqual(response.headers.allow, 'GET');
  assert.deepStrictEqual(JSON.parse(response.text), {
    error: 'method not allowed',
  });
});
