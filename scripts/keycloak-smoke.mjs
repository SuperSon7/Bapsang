// Disposable local Code + S256 verifier, not a frontend authentication client.
import { createServer } from 'node:http';
import { randomBytes, createHash, createPublicKey, verify } from 'node:crypto';
import assert from 'node:assert/strict';

const issuer = `http://localhost:${process.env.KEYCLOAK_PORT || 18080}/realms/bapsang-local`;
const port = Number(process.env.KEYCLOAK_SMOKE_PORT || 18081);
const origin = `http://127.0.0.1:${port}`;
const redirect = `${origin}/callback`;
const client = 'bapsang-local-smoke';
const random = () => randomBytes(32).toString('base64url');
const state = random(), nonce = random(), verifier = random();
const discovery = await (await fetch(`${issuer}/.well-known/openid-configuration`)).json();
assert.equal(discovery.issuer, issuer);
const authorization = new URL(discovery.authorization_endpoint);
authorization.search = new URLSearchParams({
  client_id: client, redirect_uri: redirect, response_type: 'code', scope: 'openid',
  state, nonce, prompt: 'login', code_challenge_method: 'S256',
  code_challenge: createHash('sha256').update(verifier).digest('base64url'),
}).toString();
const { keys } = await (await fetch(discovery.jwks_uri)).json();
function claims(token, audience) {
  const [header, payload, signature] = token.split('.');
  const { alg, kid } = JSON.parse(Buffer.from(header, 'base64url'));
  assert.equal(alg, 'RS256');
  const jwk = keys.find(key => key.kid === kid);
  assert.ok(jwk);
  assert.ok(verify('RSA-SHA256', Buffer.from(`${header}.${payload}`),
    createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(signature, 'base64url')));
  const data = JSON.parse(Buffer.from(payload, 'base64url'));
  assert.equal(data.iss, issuer);
  assert.ok([data.aud].flat().includes(audience));
  assert.ok(data.exp > Date.now() / 1000);
  return data;
}
let used = false;
const server = createServer(async (request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('Content-Type', 'text/plain; charset=utf-8');
  const url = new URL(request.url, origin);
  if (request.headers.host !== `127.0.0.1:${port}` || request.method !== 'GET') {
    response.writeHead(400).end('Invalid request'); return;
  }
  if (url.pathname === '/') {
    response.writeHead(302, { Location: authorization.href }).end(); return;
  }
  if (url.pathname !== '/callback') { response.writeHead(404).end(); return; }
  if (used || url.searchParams.get('state') !== state) {
    response.writeHead(400).end('Invalid or reused state'); return;
  }
  used = true;
  let stage = 'authorization callback';
  try {
    assert.ok(url.searchParams.get('code'));
    stage = 'code exchange';
    const result = await fetch(discovery.token_endpoint, {
      method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code',
        client_id: client, redirect_uri: redirect, code: url.searchParams.get('code'), code_verifier: verifier }),
    });
    assert.ok(result.ok);
    const tokens = await result.json();
    stage = 'access token signature and claims';
    const access = claims(tokens.access_token, 'bapsang-api');
    stage = 'ID token signature and claims';
    const identity = claims(tokens.id_token, client);
    stage = 'ID token nonce';
    assert.equal(identity.nonce, nonce);
    stage = 'matching access and ID token subjects';
    assert.equal(identity.sub, access.sub);
    stage = 'synthetic subject';
    assert.ok(['00000000-0000-4000-8000-000000000025', '00000000-0000-4000-8000-000000000026'].includes(access.sub));
    stage = 'access token lifespan';
    assert.ok(access.exp - access.iat <= 300);
    const summary = JSON.stringify({ issuer: access.iss, subject: access.sub,
      audience: access.aud, lifespanSeconds: access.exp - access.iat });
    console.log(`PASS Code + S256, signatures, state, nonce: ${summary}`);
    response.end(`PASS\n${summary}\nNo tokens saved. Close this tab.`);
  } catch {
    process.exitCode = 1;
    console.error(`FAIL ${stage} (credentials and tokens omitted)`);
    response.writeHead(400).end('Verification failed. Check the local realm and retry.');
  } finally {
    clearTimeout(deadline);
    server.close();
  }
});
const deadline = setTimeout(() => {
  console.error('Timed out waiting for local login'); process.exitCode = 1; server.close();
}, 600000);
server.on('error', () => { clearTimeout(deadline); console.error('Cannot bind smoke port'); process.exitCode = 1; });
server.listen(port, '127.0.0.1', () => console.log(`Open ${origin} (10 minute timeout)`));
