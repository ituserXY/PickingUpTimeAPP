// 服务端 API 自动化测试：注册/登录/会话/资料/数据隔离/乐观锁冲突/限流/持久化
// 运行：node scripts/test-server.mjs
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApiServer } from '../server/app.mjs';

let pass = 0;
let fail = 0;
const failures = [];

function check(name, cond, detail = '') {
  if (cond) {
    pass += 1;
    console.log(`  ✓ ${name}`);
  } else {
    fail += 1;
    failures.push(name);
    console.log(`  ✗ ${name} ${detail ? '→ ' + detail : ''}`);
  }
}

function sampleData(label) {
  return {
    version: 1,
    tasks: [{ id: `task-${label}`, title: `任务 ${label}` }],
    lists: [{ id: 'list-inbox', name: '收件箱', color: '#E26345', order: 0 }],
    tags: [],
    events: [],
    goals: [],
    focusSessions: [],
    settings: { userName: label, theme: 'light' },
    meta: { createdAt: '2026-01-01T00:00:00.000Z', lastOpenedAt: '2026-01-01T00:00:00.000Z' },
  };
}

async function startServer(dataDir, opts = {}) {
  const server = createApiServer({ dataDir, ...opts });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  async function call(method, p, { token, body, headers = {} } = {}) {
    const res = await fetch(base + p, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    let payload = null;
    const text = await res.text();
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      payload = { raw: text };
    }
    return { status: res.status, payload, headers: res.headers };
  }
  return { server, base, call };
}

const dataDir = mkdtempSync(path.join(tmpdir(), 'shiguang-api-test-'));
let { server, call } = await startServer(dataDir);

try {
  console.log('\n[1] 健康检查与基础校验');
  let r = await call('GET', '/api/health');
  check('GET /api/health 返回 200 且版本正确', r.status === 200 && r.payload?.ok === true && r.payload?.version === '2.0.0', JSON.stringify(r.payload));
  check('健康检查带 CORS 头', r.headers.get('access-control-allow-origin') === '*');
  r = await call('OPTIONS', '/api/data');
  check('OPTIONS 预检返回 204', r.status === 204);
  r = await call('GET', '/api/unknown');
  check('未知接口返回 404', r.status === 404 && r.payload?.error?.code === 'not_found');

  console.log('\n[2] 注册校验');
  r = await call('POST', '/api/auth/register', { body: { email: 'bad-email', password: 'abc12345' } });
  check('非法邮箱返回 400 invalid_email', r.status === 400 && r.payload?.error?.code === 'invalid_email');
  r = await call('POST', '/api/auth/register', { body: { email: 'a@example.com', password: 'short1' } });
  check('过短密码返回 400 weak_password', r.status === 400 && r.payload?.error?.code === 'weak_password');
  r = await call('POST', '/api/auth/register', { body: { email: 'a@example.com', password: 'abcdefgh' } });
  check('无数字密码返回 400 weak_password', r.status === 400 && r.payload?.error?.code === 'weak_password');

  console.log('\n[3] 注册 / 重复注册');
  r = await call('POST', '/api/auth/register', { body: { email: 'Alice@Example.com', password: 'alice12345', nickname: '爱丽丝' } });
  check('注册 A 返回 201 + token + user', r.status === 201 && typeof r.payload?.token === 'string' && r.payload?.user?.email === 'alice@example.com', JSON.stringify(r.payload));
  const tokenA = r.payload.token;
  const userA = r.payload.user;
  check('注册响应不包含密码哈希/盐', !('passwordHash' in (r.payload?.user || {})) && !('salt' in (r.payload?.user || {})));
  check('昵称正确写入', userA.nickname === '爱丽丝');
  r = await call('POST', '/api/auth/register', { body: { email: 'alice@example.com', password: 'another123' } });
  check('重复邮箱返回 409 email_taken', r.status === 409 && r.payload?.error?.code === 'email_taken');

  r = await call('POST', '/api/auth/register', { body: { email: 'bob@example.com', password: 'bob123456' } });
  check('注册 B 返回 201', r.status === 201);
  const tokenB = r.payload.token;
  const userB = r.payload.user;
  check('A、B 的 userId 不同', userA.id !== userB.id);

  console.log('\n[4] 会话与身份');
  r = await call('GET', '/api/auth/me', { token: tokenA });
  check('A 的 /me 返回 A', r.status === 200 && r.payload?.user?.id === userA.id);
  r = await call('GET', '/api/auth/me');
  check('无令牌返回 401', r.status === 401 && r.payload?.error?.code === 'unauthorized');
  r = await call('GET', '/api/auth/me', { token: 'x'.repeat(40) });
  check('伪造令牌返回 401', r.status === 401);

  console.log('\n[5] 数据读写与账号隔离');
  r = await call('GET', '/api/data', { token: tokenA });
  check('新账号数据为空 version=0 data=null', r.status === 200 && r.payload.version === 0 && r.payload.data === null);
  r = await call('PUT', '/api/data', { token: tokenA, body: { baseVersion: 0, data: sampleData('A1') } });
  check('A 首次保存 → version 1', r.status === 200 && r.payload?.version === 1, JSON.stringify(r.payload));
  r = await call('GET', '/api/data', { token: tokenA });
  check('A 读回自己的数据', r.payload?.data?.tasks?.[0]?.title === '任务 A1' && r.payload.version === 1);

  r = await call('GET', '/api/data', { token: tokenB });
  check('B 读取不到 A 的数据（隔离）', r.payload.version === 0 && r.payload.data === null);
  r = await call('PUT', '/api/data', { token: tokenB, body: { baseVersion: 0, data: sampleData('B1') } });
  check('B 保存自己的数据 → version 1', r.status === 200 && r.payload?.version === 1);
  r = await call('GET', '/api/data', { token: tokenA });
  check('B 保存后 A 的数据不变', r.payload?.data?.tasks?.[0]?.title === '任务 A1' && r.payload.version === 1);
  r = await call('GET', '/api/data', { token: tokenB });
  check('B 读回自己的数据', r.payload?.data?.tasks?.[0]?.title === '任务 B1');

  console.log('\n[6] 乐观锁与冲突处理');
  r = await call('PUT', '/api/data', { token: tokenA, body: { baseVersion: 0, data: sampleData('A-stale') } });
  check('过期 baseVersion 返回 409 + 云端快照', r.status === 409 && r.payload?.error?.code === 'conflict' && r.payload?.server?.version === 1 && r.payload?.server?.data?.tasks?.[0]?.title === '任务 A1');
  r = await call('PUT', '/api/data', { token: tokenA, body: { baseVersion: 1, data: sampleData('A2') } });
  check('正确 baseVersion 保存 → version 2', r.status === 200 && r.payload?.version === 2);
  r = await call('PUT', '/api/data', { token: tokenA, body: { baseVersion: 2, data: { bad: true } } });
  check('非法数据格式返回 400 invalid_data', r.status === 400 && r.payload?.error?.code === 'invalid_data');
  r = await call('PUT', '/api/data', { token: tokenA, body: { data: sampleData('x') } });
  check('缺少 baseVersion 返回 400', r.status === 400 && r.payload?.error?.code === 'invalid_base_version');

  console.log('\n[7] 并发保存不会写坏版本');
  const results = await Promise.all(
    Array.from({ length: 5 }, (_, i) => call('PUT', '/api/data', { token: tokenA, body: { baseVersion: 2, data: sampleData(`A-race-${i}`) } })),
  );
  const okCount = results.filter((x) => x.status === 200).length;
  const conflictCount = results.filter((x) => x.status === 409).length;
  check('同一版本并发 5 次保存：恰好 1 次成功、4 次冲突', okCount === 1 && conflictCount === 4, `ok=${okCount} conflict=${conflictCount}`);
  r = await call('GET', '/api/data', { token: tokenA });
  check('并发后版本为 3 且数据完整', r.payload.version === 3 && r.payload.data.tasks.length === 1);

  console.log('\n[8] 退出登录与重新登录');
  r = await call('POST', '/api/auth/logout', { token: tokenA });
  check('A 退出登录 200', r.status === 200 && r.payload?.ok === true);
  r = await call('GET', '/api/auth/me', { token: tokenA });
  check('退出后旧令牌失效 401', r.status === 401);
  r = await call('GET', '/api/data', { token: tokenA });
  check('退出后旧令牌不能读数据 401', r.status === 401);

  r = await call('POST', '/api/auth/login', { body: { email: 'alice@example.com', password: 'wrong12345' } });
  check('错误密码返回 401 invalid_credentials', r.status === 401 && r.payload?.error?.code === 'invalid_credentials');
  r = await call('POST', '/api/auth/login', { body: { email: 'alice@example.com', password: 'alice12345' } });
  check('正确密码重新登录 200', r.status === 200 && typeof r.payload?.token === 'string');
  const tokenA2 = r.payload.token;
  r = await call('GET', '/api/data', { token: tokenA2 });
  check('重新登录后数据仍在（version 3）', r.payload.version === 3 && r.payload.data.tasks[0].title.startsWith('任务 A-race'));

  console.log('\n[9] 资料与密码修改');
  r = await call('PATCH', '/api/auth/profile', { token: tokenA2, body: { nickname: '爱丽丝二号' } });
  check('修改昵称 200', r.status === 200 && r.payload?.user?.nickname === '爱丽丝二号');
  r = await call('PATCH', '/api/auth/profile', { token: tokenA2, body: { nickname: '   ' } });
  check('空昵称返回 400', r.status === 400);
  r = await call('POST', '/api/auth/login', { body: { email: 'alice@example.com', password: 'alice12345' } });
  const tokenA3 = r.payload.token; // 另一台设备的会话
  r = await call('PATCH', '/api/auth/profile', { token: tokenA2, body: { currentPassword: 'wrong', newPassword: 'newpass12345' } });
  check('当前密码错误返回 400', r.status === 400 && r.payload?.error?.code === 'invalid_password');
  r = await call('PATCH', '/api/auth/profile', { token: tokenA2, body: { currentPassword: 'alice12345', newPassword: 'newpass12345' } });
  check('修改密码 200', r.status === 200);
  r = await call('GET', '/api/auth/me', { token: tokenA3 });
  check('改密码后其他设备会话被吊销 401', r.status === 401);
  r = await call('GET', '/api/auth/me', { token: tokenA2 });
  check('当前设备会话仍有效 200', r.status === 200);
  r = await call('POST', '/api/auth/login', { body: { email: 'alice@example.com', password: 'alice12345' } });
  check('旧密码登录失败 401', r.status === 401);
  r = await call('POST', '/api/auth/login', { body: { email: 'alice@example.com', password: 'newpass12345' } });
  check('新密码登录成功 200', r.status === 200);
  const tokenA4 = r.payload.token;

  console.log('\n[10] 登录失败锁定');
  for (let i = 0; i < 8; i += 1) {
    await call('POST', '/api/auth/login', { body: { email: 'bob@example.com', password: `wrongpass${i}1` } });
  }
  r = await call('POST', '/api/auth/login', { body: { email: 'bob@example.com', password: 'bob123456' } });
  check('同一账号连续失败 8 次后被锁定 429 too_many_attempts', r.status === 429 && r.payload?.error?.code === 'too_many_attempts', JSON.stringify(r.payload));
  r = await call('POST', '/api/auth/login', { body: { email: 'bob@example.com', password: 'bob123456' }, headers: { 'X-Forwarded-For': '203.0.113.9' } });
  check('其他 IP 不受影响（按 IP+账号 锁定）', r.status === 200);

  console.log('\n[11] 重启后数据持久化');
  await new Promise((resolve) => server.close(resolve));
  ({ server, call } = await startServer(dataDir));
  r = await call('GET', '/api/auth/me', { token: tokenA4 });
  check('重启后旧令牌仍有效', r.status === 200 && r.payload?.user?.id === userA.id);
  r = await call('GET', '/api/data', { token: tokenA4 });
  check('重启后 A 的数据完整', r.payload.version === 3 && r.payload.data.tasks[0].title.startsWith('任务 A-race'));
  r = await call('POST', '/api/auth/login', { body: { email: 'bob@example.com', password: 'bob123456' } });
  check('重启后 B 仍可登录', r.status === 200);
  r = await call('GET', '/api/data', { token: r.payload.token });
  check('重启后 B 的数据独立且完整', r.payload.version === 1 && r.payload.data.tasks[0].title === '任务 B1');

  console.log('\n[12] IP 限流（独立实例，阈值 12）');
  const rateDir = mkdtempSync(path.join(tmpdir(), 'shiguang-api-rate-'));
  const rate = await startServer(rateDir, { rateLimit: { max: 12 } });
  let last;
  for (let i = 0; i < 14; i += 1) {
    last = await rate.call('POST', '/api/auth/login', { body: { email: `nobody${i}@example.com`, password: 'whatever123' } });
  }
  check('超过 IP 限流阈值返回 429 rate_limited', last.status === 429 && last.payload?.error?.code === 'rate_limited', JSON.stringify(last.payload));
  check('429 响应带 Retry-After 头', Number(last.headers.get('retry-after')) > 0);
  await new Promise((resolve) => rate.server.close(resolve));
  rmSync(rateDir, { recursive: true, force: true });
} finally {
  await new Promise((resolve) => server.close(resolve));
  rmSync(dataDir, { recursive: true, force: true });
}

console.log(`\n结果：通过 ${pass} 项，失败 ${fail} 项`);
if (fail > 0) {
  console.log('失败项：' + failures.join('；'));
  process.exit(1);
}
