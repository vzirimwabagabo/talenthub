import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adminDeleteUser, adminUpdateUser } from '../worker/api.js';

function setup(target, otherActiveAdmins = 1) {
  const state = { target: { ...target }, otherActiveAdmins, deleted: false, sessionRevoked: false, audits: [] };
  const env = {
    DB: {
      prepare(query) {
        return {
          bind(...values) {
            return {
              async first() {
                if (query.includes('SELECT id, role, is_active FROM users')) {
                  return state.deleted ? null : { ...state.target };
                }
                if (query.includes('SELECT COUNT(*) AS c FROM users')) return { c: state.otherActiveAdmins };
                return null;
              },
              async run() {
                if (query.startsWith('UPDATE users SET role')) {
                  [state.target.role, state.target.is_active] = values;
                } else if (query.startsWith('DELETE FROM sessions')) {
                  state.sessionRevoked = true;
                } else if (query.startsWith('DELETE FROM users')) {
                  state.deleted = true;
                } else if (query.startsWith('INSERT INTO audit_logs')) {
                  state.audits.push({ action: values[3], metadata: values[6] });
                }
                return { success: true };
              },
            };
          },
        };
      },
    },
  };
  return { state, env };
}

const admin = { id: 'admin-1', role: 'admin' };
function request(body = {}) {
  return new Request('https://talenthub.test/api/admin/users/person-1', {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('suspending a person revokes sessions and records an audit action', async () => {
  const { env, state } = setup({ id: 'person-1', role: 'candidate', is_active: 1 });
  const response = await adminUpdateUser({ request: request({ isActive: false }), env, params: { id: 'person-1' }, user: admin });
  assert.equal(response.status, 200);
  assert.equal(state.target.is_active, 0);
  assert.equal(state.sessionRevoked, true);
  assert.equal(state.audits[0].action, 'admin.user_suspended');
});

test('reactivating a person restores sign-in without changing their role', async () => {
  const { env, state } = setup({ id: 'person-1', role: 'candidate', is_active: 0 });
  const response = await adminUpdateUser({ request: request({ isActive: true }), env, params: { id: 'person-1' }, user: admin });
  assert.equal(response.status, 200);
  assert.equal(state.target.role, 'candidate');
  assert.equal(state.target.is_active, 1);
  assert.equal(state.audits[0].action, 'admin.user_reactivated');
});

test('an administrator cannot suspend their own account', async () => {
  const { env, state } = setup({ id: 'admin-1', role: 'admin', is_active: 1 });
  const response = await adminUpdateUser({ request: request({ isActive: false }), env, params: { id: 'admin-1' }, user: admin });
  assert.equal(response.status, 400);
  assert.equal(state.target.is_active, 1);
});

test('the last active administrator cannot be suspended or deleted', async () => {
  const target = { id: 'person-1', role: 'admin', is_active: 1 };
  const suspended = setup(target, 0);
  const suspendResponse = await adminUpdateUser({ request: request({ isActive: false }), env: suspended.env, params: { id: 'person-1' }, user: admin });
  assert.equal(suspendResponse.status, 400);
  assert.equal(suspended.state.target.is_active, 1);

  const deleted = setup(target, 0);
  const deleteResponse = await adminDeleteUser({ env: deleted.env, params: { id: 'person-1' }, user: admin });
  assert.equal(deleteResponse.status, 400);
  assert.equal(deleted.state.deleted, false);
});

test('deleting a person revokes sessions and records an audit action', async () => {
  const { env, state } = setup({ id: 'person-1', role: 'candidate', is_active: 1 });
  const response = await adminDeleteUser({ env, params: { id: 'person-1' }, user: admin });
  assert.equal(response.status, 200);
  assert.equal(state.sessionRevoked, true);
  assert.equal(state.deleted, true);
  assert.equal(state.audits[0].action, 'admin.user_deleted');
});
