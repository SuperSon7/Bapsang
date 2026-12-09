# #26: local JWT validation (AI implementation notes)

`spring-security-oauth2-jose` uses the Boot-managed Spring Security version and
Nimbus RS256/JWKS verification. The full resource-server starter would install a
second security filter chain in this servlet-filter application; using its JOSE
decoder directly preserves the existing route exclusions, cookie/header selection,
request attributes, and legacy defaults. No token may select its own key endpoint.
See [Spring JWT decoder documentation](https://docs.spring.io/spring-security/reference/6.3/servlet/oauth2/resource-server/jwt.html).

The optional authenticator requires `local`, excludes `prod`, and requires
`bapsang.auth.keycloak.enabled=true`. Set `bapsang.auth.keycloak.issuer` to the exact
realm issuer including its overridden port (default `http://localhost:18080/realms/bapsang-local`).
Audience defaults to `bapsang-api`; override with `bapsang.auth.keycloak.audience`.
JWKS uses that issuer plus `/protocol/openid-connect/certs`; startup needs no realm call.

Validation requires a valid RS256 signature, exact issuer, matching audience, nonempty
string subject, `typ=Bearer`, and an `exp` in the future; future `nbf` is rejected.
Clock skew is zero for this local experiment. A missing `exp` is invalid. Validation
precedes database access, and internal roles come from the linked active user.
There is no fallback from a rejected Keycloak token to legacy HS256 authentication.

Failure codes: `T001` missing token, `T002` validly signed but expired access,
`T003` other validation failure, `T004` missing link or unavailable/inactive internal user.
The decoder does not introspect sessions or blacklist tokens. A session logout therefore
does not revoke an issued access token before `exp`; the real #25 lifespan/observation
will be recorded separately after integration, not inferred from the RSA fixture.

`LocalKeycloakAuthenticatorTest` uses a fresh in-process loopback JWKS and RSA keys.
It checks missing/invalid claims, issuer/audience, expiry, future `nbf`, bad signature,
malformed tokens, and linked internal role versus realm ADMIN. A failing experiment
revealed Nimbus coerces numeric subjects to strings; the validator now checks the
already verified raw payload as well. Owner interpretation remains pending.
