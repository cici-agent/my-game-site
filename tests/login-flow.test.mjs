import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { loadGames } from '../js/u/data.js';

const authSource = await readFile(new URL('../auth.js', import.meta.url), 'utf8');
function signInWith(reply) {
  const context = vm.createContext({
    document: {addEventListener() {}},
    getSupabase: () => ({auth: { signInWithPassword: reply }})
  });
  vm.runInContext(authSource, context);
  return context.signIn('tester', 'fixture');
}

test('password login needs one authentication call and no anonymous profile lookup', async () => {
  let calls = 0;
  const result = await signInWith(async credentials => {
    calls++;
    assert.equal(credentials.email, 'tester@xiaocainiao.app');
    return {data: {user: {id: 'test'}}};
  });
  assert.equal(result.data.user.id, 'test');
  assert.equal(calls, 1);
});

test('credential, rate limit and network errors give distinct messages', async () => {
  const invalid = await signInWith(async () => ({error: {code: 'invalid_credentials'}}));
  const limited = await signInWith(async () => ({error: {status: 429}}));
  const offline = await signInWith(async () => { throw new TypeError('Failed to fetch'); });
  assert.match(invalid.error, /用户名或密码/);
  assert.match(limited.error, /频繁/);
  assert.match(offline.error, /网络/);
});

test('default catalog loads games without querying the optional planet_id column', async t => {
  const queries = [];
  t.after(() => { delete globalThis.getSupabase; });
  globalThis.getSupabase = () => ({ from: () => ({
    select(columns) { queries.push(columns); return this; },
    eq() {return this;}, order() {return Promise.resolve({data:[{id:'sample'}]});}
  }) });
  const games = await loadGames([{kind:'games'}]);
  assert.equal(games[0].planetKind, 'games');
  assert.equal(queries.length, 1);
  assert.doesNotMatch(queries[0], /planet_id/);
});
