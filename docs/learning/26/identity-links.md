# #26: local identity storage (AI implementation notes)

Base: `00da133`; mode: portfolio. Owner decision D1 is recorded in
[#24](https://github.com/SuperSon7/Bapsang/issues/24#issuecomment-7544116259).
It authorizes local `user_identity_links`, explicit `(issuer, subject)` to existing
`users.id`, and uniqueness; it excludes email auto-linking and production migration.
The owner has not yet supplied the failure-experiment interpretation or final explanation.

The table is deliberately JDBC-only, outside JPA entity scanning. Its DDL is run only
with profile `local`, without `prod`, and `bapsang.auth.keycloak.enabled=true`.
Default, flag-off, and production startup neither create nor validate this table.
Use an isolated local database containing synthetic users. The foreign key rejects
unknown user IDs; the primary key rejects duplicate links, including reassignment.
`VARBINARY` compares UTF-8 bytes, avoiding MySQL case/trailing-space collation matches.
Issuer and subject limits are 512 and 255 bytes. No existing credential schema changes.

Explicit seed: start the local backend with the flag above and all three properties:

```text
--bapsang.auth.keycloak.seed.issuer=http://localhost:18080/realms/bapsang-local
--bapsang.auth.keycloak.seed.subject=00000000-0000-4000-8000-000000000025
--bapsang.auth.keycloak.seed.user-id=<existing synthetic A ULID>
```

Repeat for B with subject `00000000-0000-4000-8000-000000000026` and B's existing ID.
Remove seed arguments after insertion; rerunning a duplicate intentionally fails,
so a stale seed cannot silently redirect an identity. Port overrides must use the
actual issuer. No email lookup, signup, credential creation, or network call occurs.

Experiment: `./gradlew test --tests '*LocalIdentityLinksTest'` checks exact lookup,
duplicate rejection, foreign keys, complete seed tuples, and the profile/flag matrix.
The initial compile failed because the implementation did not exist (TDD preparation).
Owner prompt pending: explain why the same email or subject from another issuer must
not establish an identity, and compare the credential-table alternative to D1.
