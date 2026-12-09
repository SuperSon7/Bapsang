# Local browser client contract (#27)

The owner's [D2 decision](https://github.com/SuperSon7/Bapsang/issues/24#issuecomment-7553254077)
selects a public Authorization Code + PKCE S256 client with access, refresh and ID
tokens in JavaScript memory. This client is local-only; D3–D6 remain unchanged.

`bapsang-local-web` adds `bapsang-api` to access-token audience. Direct grants,
implicit flow and service accounts are disabled. The inherited access lifespan
is 300 seconds. Logging out ends SSO/refresh; issued access can remain valid for
up to 300 seconds, until its `exp`, under the backend's offline verification.

Set `FRONTEND_ORIGIN` to one exact `http://localhost:<port>` origin in the Compose
env file and frontend process. Registered redirects are exactly `/auth/callback`
and `/auth/silent-check-sso.html`; post logout is exactly `/login`. There are no
wildcards. The frontend rejects non-local origins and accepts the flag only in
development. A different port requires matching both configurations before realm
import. Import changes require a fresh local Keycloak container; startup import
does not overwrite an existing realm. Do not reset an unrelated environment.

The frontend uses `KEYCLOAK_ENABLED=true`, `KEYCLOAK_ORIGIN` (default
`http://localhost:18080`), `FRONTEND_ORIGIN`, `PORT`, and `BACKEND_URL` with PR #22.
It needs the enabled local backend from PR #33 and explicit synthetic identity
links. Credentials are set locally; this fixture contains none.

The official adapter retains PKCE verifier, nonce and state temporarily in its
callback storage; these are transaction metadata, not authentication tokens.
The app stores only a validated same-origin return path in sessionStorage.
Every new document restores via the IdP session and verifies `/users/me` before
rendering authenticated actions. This MPA needs the browser to allow the local
IdP session cookie in its silent SSO iframe; blocking it prevents restoration
after document changes. The login page does not silently retry. T004 and E401-1 go to
an explained login state, preserving D6's forced-login behavior without a loop.
RP logout POST uses an ID-token hint and removes the temporary form and memory.

Memory storage does not protect against active same-origin XSS: injected script
can use the bearer or initiate requests while the document is alive. No access,
refresh or ID token is saved to Web Storage, cookies, IndexedDB or logs by the app.
Existing third-party scripts remain part of that exposure; this is not a
production security architecture decision.

AI-assisted implementation and experiments are not owner learning responses.
Owner interpretation and final explanation remain pending: explain why the MPA
needs IdP recovery, how concurrent expiry is deduplicated, and why logout does
not immediately revoke already-issued access.
