# #26: HTTP integration and learning evidence

AI implementation/experiment notes, 2026-12-09. Base `00da133`; storage `63e6b20`
(#28 / PR #31), decoder `a3b762d` (#29 / PR #32), HTTP `b35545a` (#26).
The stack keeps each PR below 400 changed lines. No production configuration,
frontend, credential migration, or ownership status-code change is included.

## Decisions and remaining owner work

D1 is the owner's [recorded decision](https://github.com/SuperSon7/Bapsang/issues/24#issuecomment-7544116259).
The coordinator permitted exposing `id` only on the explicitly enabled local
Keycloak self response. Default/prod keep exactly nickname, email and
presignedProfileImageUrl. Production wins even when local is also active.
The JOSE library/filter tradeoff is in [token-validation.md](token-validation.md).
Owner experiment interpretation and final explanation remain **pending**; these
AI-authored results do not certify learning completion. D2–D6 remain outside scope.

## Repeatable fixture checks

From `apps/backend`, use JDK 21 and `./gradlew test` / `./gradlew bootJar`.
The existing PostIntegrationTest needs Redis; this run used a dedicated loopback
Redis at port 26326 with `SPRING_DATA_REDIS_PORT=26326`. No other env is needed for
tests. The initial no-Redis run failed two existing cases; with Redis all 34 passed.
New HTTP tests use separate H2 databases, transactional fixtures, a loopback RSA
JWKS server, isolated refresh storage, and mocks only for S3/cache side effects.
They cover real filter/controller/service/repository identity and ownership flow,
unlinked same-email row counts, token errors, legacy rotation/logout, and exact
self-response JSON across default/local/prod and enabled/disabled combinations.

## Observed real integration

Used #25 PR #30 commit `5d74a866978ba62753f244f255bc746b79b3d977`, its Compose file,
realm import and documented Code + S256 client contract. New Compose project
`bapsang-issue26-20261209` used fresh credentials/volumes: MySQL 23326, Redis 26327,
Keycloak 28026, backend 28028, callback 28029, all on loopback. Profile `local`,
`bapsang.auth.keycloak.enabled=true`, issuer
`http://localhost:28026/realms/bapsang-local`, audience `bapsang-api`.
The backend used explicit isolated datasource/Redis settings and synthetic AWS
signing credentials; no S3 object or external cloud request was made.

1. Start that Compose project with its own env file, then the backend bootJar with
   the profile/flag/issuer above. MySQL created the binary composite primary key
   and users FK from `db/local/user-identity-links.sql`.
2. Sign up synthetic A/B through the unchanged legacy API and retain their ULIDs.
   Obtain A via Code + S256: before linking, same-email A receives 401 T004 and
   users/user_auths/user_identity_links counts remain unchanged.
3. Restart once per explicit seed triple from [identity-links.md](identity-links.md).
   MySQL contains exactly two links; the stored issuer exactly matches discovery.
4. Obtain fresh A/B access via Code + S256. Both `/users/me` IDs match their existing
   ULIDs; A's own PATCH is 200, A's PATCH of B's post is 401 E401-1, B's title unchanged.
5. Keycloak logout is 204 and refresh afterwards is 400; the issued access still
   receives 200. Its observed `exp - iat` equals the realm's **300 seconds**.
   At 08:07:34 UTC, the same access after natural expiry received **401 T002**.

Only owned backend processes and Compose resources are stopped after verification;
volumes are preserved. Raw tokens stay in process memory, credentials remain in an
ignored local env file, and neither is included in this record. Local sanitized
run report: `.token-usage/integration-report.json` (not committed).
