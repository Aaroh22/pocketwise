import test from 'node:test';
import assert from 'node:assert/strict';
import data from '../api/data.js';
import chat from '../api/chat.js';
import config from '../api/config.js';
const env = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_ANON_KEY: 'public-test',
  GEMINI_API_KEY: 'private-test',
};
function response(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
  });
}
async function invoke(
  handler,
  method = 'GET',
  body,
  headers = {
    authorization: 'Bearer user-jwt',
  },
) {
  const res = {
    setHeader() {},
    end(s) {
      this.json = JSON.parse(s);
    },
  };
  await handler(
    {
      method,
      body,
      headers,
    },
    res,
  );
  return res;
}
function setup(t, fetcher) {
  for (const [k, v] of Object.entries(env)) {
    const old = process.env[k];
    process.env[k] = v;
    t.after(() => (old === undefined ? delete process.env[k] : (process.env[k] = old)));
  }
  const old = globalThis.fetch;
  globalThis.fetch = fetcher;
  t.after(() => (globalThis.fetch = old));
}
test('public config never returns the model secret', async (t) => {
  setup(t, () => {
    throw Error('unexpected fetch');
  });
  const r = await invoke(config);
  assert.equal(r.json.supabaseKey, 'public-test');
  assert.ok(!JSON.stringify(r.json).includes('private-test'));
});
test('missing bearer token is rejected before database access', async (t) => {
  setup(t, () => {
    throw Error('unexpected fetch');
  });
  const r = await invoke(data, 'GET', undefined, {});
  assert.equal(r.statusCode, 401);
});
test('invalid token is rejected', async (t) => {
  setup(t, async () => response({}, 401));
  assert.equal((await invoke(data)).statusCode, 401);
});
test('created records use verified owner, never a client supplied owner', async (t) => {
  let stored;
  setup(t, async (url, opts) => {
    if (url.endsWith('/auth/v1/user'))
      return response({
        id: 'real-user',
      });
    stored = JSON.parse(opts.body);
    assert.equal(opts.headers.Authorization, 'Bearer user-jwt');
    return response([stored]);
  });
  const r = await invoke(data, 'POST', {
    description: 'Lunch',
    amount: 85,
    category: 'Food',
    date: '2026-11-05',
    user_id: 'another-user',
  });
  assert.equal(r.statusCode, 201);
  assert.equal(stored.user_id, 'real-user');
});
test('invalid amounts do not reach database', async (t) => {
  let calls = 0;
  setup(t, async () => {
    calls++;
    return response({
      id: 'real-user',
    });
  });
  const r = await invoke(data, 'POST', {
    description: 'Lunch',
    amount: -20,
    category: 'Food',
    date: '2026-11-05',
  });
  assert.equal(r.statusCode, 400);
  assert.equal(calls, 1);
});
test('quota blocks model call', async (t) => {
  let calls = 0;
  setup(t, async (url) => {
    calls++;
    return response(
      url.endsWith('/auth/v1/user')
        ? {
            id: 'u',
          }
        : false,
    );
  });
  assert.equal(
    (
      await invoke(chat, 'POST', {
        question: 'Total this month?',
      })
    ).statusCode,
    429,
  );
  assert.equal(calls, 2);
});
test('AI plan executes using exact ledger arithmetic and sends no ledger to model', async (t) => {
  setup(t, async (url, opts) => {
    if (url.includes('/auth/'))
      return response({
        id: 'u',
      });
    if (url.includes('/rpc/')) return response(true);
    if (url.includes('generativelanguage')) {
      assert.ok(!opts.body.includes('Private merchant'));
      return response({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    operation: 'total',
                    category: 'Food',
                    start: '2026-11-01',
                    end: '2026-11-30',
                  }),
                },
              ],
            },
          },
        ],
      });
    }
    assert.equal(opts.headers.Authorization, 'Bearer user-jwt');
    return response([
      {
        description: 'Private merchant',
        amount: 0.1,
        category: 'Food',
        date: '2026-11-05',
      },
      {
        description: 'Other',
        amount: 0.2,
        category: 'Food',
        date: '2026-11-05',
      },
    ]);
  });
  const r = await invoke(chat, 'POST', {
    question: 'Food this month?',
  });
  assert.equal(r.statusCode, 200);
  assert.match(r.json.answer, /₹0\.30/);
});
test('database failures return a useful error without backend internals', async (t) => {
  setup(t, async (url) =>
    url.includes('/auth/')
      ? response({
          id: 'u',
        })
      : response(
          {
            secret: 'internal failure',
          },
          500,
        ),
  );
  const r = await invoke(data);
  assert.equal(r.statusCode, 502);
  assert.ok(!JSON.stringify(r.json).includes('internal failure'));
});

test('public config withholds accidentally supplied privileged Supabase keys', async (t) => {
  setup(t, () => {
    throw Error('unexpected request');
  });
  const payload = Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url');
  for (const key of ['sb_secret_test', 'eyJ0.' + payload + '.signature']) {
    process.env.SUPABASE_ANON_KEY = key;
    const r = await invoke(config);
    assert.equal(r.json.cloud, false);
    assert.equal(r.json.supabaseKey, '');
  }
});

test('invalid budget precision and months are rejected before a write', async (t) => {
  let writes = 0;
  setup(t, async (url, opts) => {
    if (opts.method === 'POST') writes++;
    return response({ id: 'u' });
  });
  for (const [month, amount] of [
    ['2026-00', 100],
    ['2026-03', 1.005],
    ['2026-03', true],
  ]) {
    assert.equal((await invoke(data, 'POST', { kind: 'budget', month, amount })).statusCode, 400);
  }
  assert.equal(writes, 0);
});

test('Gemini uses a structured spending plan and ignores thought parts', async (t) => {
  setup(t, async (url, opts) => {
    if (url.includes('/auth/')) return response({ id: 'verified' });
    if (url.includes('/rpc/')) return response(true);
    if (url.includes('generativelanguage')) {
      const input = JSON.parse(opts.body);
      assert.equal(opts.headers['x-goog-api-key'], 'private-test');
      assert.ok(!opts.body.includes('private-test'));
      assert.equal(input.generationConfig.responseMimeType, 'application/json');
      assert.deepEqual(input.generationConfig.responseJsonSchema.properties.operation.enum, [
        'total',
        'largest',
        'breakdown',
        'compare',
        'clarify',
      ]);
      return response({
        candidates: [
          { content: { parts: [{ thought: true, text: 'Ignored' }, { text: '{"operation":"clarify"}' }] } },
        ],
      });
    }
    throw Error('Unexpected request for ledger');
  });
  const r = await invoke(chat, 'POST', { question: 'what about it?' });
  assert.equal(r.statusCode, 200);
  assert.match(r.json.answer, /Please ask/);
});

test('quota or malformed model response gives a clear error and no raw provider payload', async (t) => {
  let invalid = false;
  setup(t, async (url) => {
    if (url.includes('/auth/')) return response({ id: 'verified' });
    if (url.includes('/rpc/')) return response(true);
    if (url.includes('generativelanguage'))
      return invalid
        ? response({ candidates: [{ content: { parts: [{ text: 'provider details' }] } }] })
        : response({ error: 'provider details' }, 429);
    throw Error('Unexpected ledger request');
  });
  const quota = await invoke(chat, 'POST', { question: 'Food?' });
  assert.equal(quota.statusCode, 429);
  assert.match(quota.json.error, /Gemini quota/);
  invalid = true;
  const malformed = await invoke(chat, 'POST', { question: 'Food?' });
  assert.equal(malformed.statusCode, 502);
  assert.doesNotMatch(malformed.json.error, /provider details/);
});
