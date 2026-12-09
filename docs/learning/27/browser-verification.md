# #27 local Code + PKCE verification

AI implementation/experiment evidence, 2026-12-09. D2 is the owner's
[recorded decision](https://github.com/SuperSon7/Bapsang/issues/24#issuecomment-7553254077).
Owner experiment interpretation and final explanation remain pending.

Drafts: [realm #34](https://github.com/SuperSon7/Bapsang/pull/34),
[session #35](https://github.com/SuperSon7/Bapsang/pull/35),
[API #36](https://github.com/SuperSon7/Bapsang/pull/36),
[MPA/UI #37](https://github.com/SuperSon7/Bapsang/pull/37).

## Scope and reproduction

Frontend stack is based on PR #22 (`6f7a086`), with separate session, API, and
MPA/UI slices; realm client is based on PR #30 (`5d74a86`). Dependencies are not
copied into those PR diffs. An isolated verification worktree combines PR #33
(`6a6b9ad`), #30 and the new realm client; the frontend runs from this issue tree.
Compose project `bapsang-issue27-20261209` uses fresh synthetic credentials and
volumes: MySQL 23327, Redis 26328, Keycloak 28030, frontend 28031, backend 28032.
Only local profiles, the explicit flag, and synthetic AWS signing values are used.
No cloud resources, uploads, deployment or PR merges are part of this verification.

Run the #30 Compose stack with the realm-client slice, set the same exact
`FRONTEND_ORIGIN=http://localhost:28031` in Compose and frontend, enable the #33
backend and explicitly link synthetic A/B subjects to their existing users.
Frontend: `NODE_ENV=development`, `KEYCLOAK_ENABLED=true`, `PORT=28031`,
`KEYCLOAK_ORIGIN=http://localhost:28030`, `BACKEND_URL=http://127.0.0.1:28032`.
Flag-off/default and production preserve legacy auth; production ignores the flag.

## Observed results

| Check | Observed result |
| --- | --- |
| Keycloak client | Public, Code + S256, no direct/implicit grants; missing PKCE rejected, password grant 400, unregistered redirect 400 |
| Exact redirects | `/auth/callback`, `/auth/silent-check-sso.html`; logout `/login`, all under the configured origin |
| Unlinked A | Real login returned T004 and stable explained login page; no automatic retry loop |
| Linked A | Login → `/user/me` populated synthetic email/nickname; full reload restored the same user through IdP SSO |
| MPA navigation / own edit | Navigated to own edit, changed title in the browser, saved successfully, and saw the changed title on the detail page with owner controls |
| Concurrent natural expiry | Waited for real 300-second access expiry; three `/users/me` requests succeeded, exactly one token-endpoint refresh observed |
| RP logout | Header action and confirmation submitted POST with ID hint; returned to exact `/login`; another in-memory probe's refresh was rejected |
| Issued bearer after logout | Still HTTP 200 with 81 seconds remaining; the same access later returned HTTP 401 T002 at natural expiry; total `exp - iat` was 300 seconds |
| Protected access after logout | `/user/me` and direct edit returned to login; no edit-page alert overriding the auth guard |
| Refresh failure | A pre-logout document's expired session failed refresh and moved to login |
| Other owner's edit | A attempted B's edit: HTTP 401 E401-1 retained, explicit ownership login message, B title unchanged |
| Persistence | Web Storage token count 0; no app auth cookie names; IndexedDB and Cache Storage counts 0; JWT-like values in owned frontend/backend logs 0 |
| Layout | 375×812 and 1440×1000 login renders inspected; document width equals viewport, button height 53px, no horizontal overflow |

Filter errors use `code`; MVC ownership errors use `errorCode`. Both are handled
without changing the backend status or D6's forced-login semantics. A once-only
redirect preserves the first reason. Refresh completion after logout cannot
restore tokens or replace the RP logout navigation. BFCache restoration reloads.

## UI and security review

| Before | After | Why |
| --- | --- | --- |
| White local-button label on orange (2.8:1) | Existing `--text-color` on the same primary token | Improve contrast within the incumbent palette; legacy button unchanged |
| No local login feedback | Disabled preparation/navigation state, live status, retry connection action | Explicit progress and recovery; no new animation |

`design-director` used scoped Impeccable context/craft, Emil interaction review,
and current Vercel interface guidance. The detector flagged inherited login
colors; the new local button was repaired using existing tokens. No layout or
design-system overhaul. Screenshots: [375px](screenshots/login-375.png),
[1440px](screenshots/login-1440.png).

All access/refresh/ID tokens live in the adapter's JS memory. The only persisted
auth-adjacent data are temporary PKCE verifier/state/nonce metadata and a validated
same-origin return path, never tokens. RP logout sends the ID hint in a temporary
POST form, removes it and clears memory. IdP session cookies enable restoration.
Active same-origin XSS and third-party scripts can still act with a live session;
memory storage is not XSS isolation. Browser policy must allow this local silent
SSO iframe; tracking-policy variants were not independently tested.

## Existing limitation found

The unchanged backend `PostService.updatePost` calls S3 presigning with a null
image key and returns 500 for an image-less fixture. Own-edit success above used
a synthetic non-null image key with dummy signing credentials; no upload was
performed. This is a pre-existing backend issue, not fixed or hidden by changing
its tests. Owner review should track it separately. #14 had no merged tests;
the new legacy baseline covers its requested branches without closing #14.

Checks: frontend Jest 52/52 and isolated backend Gradle 34/34 passed, as did
`bootJar` and `git diff --check`. Cleanup stopped only recorded
owned server PIDs and this Compose project; verification volumes are retained.
