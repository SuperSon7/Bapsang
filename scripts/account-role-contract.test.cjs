const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const file = 'infra/keycloak/bapsang-local-realm.json';
const realm = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
// Reviewed #34 head: all changes outside the approved user mapping are rejected.
const baseline = JSON.parse(execFileSync('git', ['show', `30fbec2:${file}`], { cwd: root, encoding: 'utf8' }));

test('only fixed synthetic A/B receive the account client role', () => {
    const approved = new Map([
        ['00000000-0000-4000-8000-000000000025', 'synthetic-a'],
        ['00000000-0000-4000-8000-000000000026', 'synthetic-b']
    ]);
    assert.equal(realm.users.length, 2);
    for (const user of realm.users) {
        assert.equal(approved.get(user.id), user.username);
        assert.deepEqual(user.clientRoles, { account: ['manage-account'] });
        assert.deepEqual(user.credentials, []);
    }
});

test('global defaults, service privileges and exact client contracts match #34', () => {
    const withoutApprovedMapping = structuredClone(realm);
    for (const user of withoutApprovedMapping.users) delete user.clientRoles;
    assert.deepEqual(withoutApprovedMapping, baseline);
});
