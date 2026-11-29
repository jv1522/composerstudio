import test from 'node:test';
import assert from 'node:assert/strict';
import {changeSetTypeFor} from '../aws/deployment-state.mjs';
test('a first deployment remains CREATE after a plan-only review stack is created',()=>{
  assert.equal(changeSetTypeFor(undefined),'CREATE');
  assert.equal(changeSetTypeFor('REVIEW_IN_PROGRESS'),'CREATE');
});
test('an existing completed deployment uses UPDATE rather than replacing its stack',()=>{
  for(const state of ['CREATE_COMPLETE','UPDATE_COMPLETE','UPDATE_ROLLBACK_COMPLETE'])assert.equal(changeSetTypeFor(state),'UPDATE');
});
test('a failed or changing stack is inspected rather than automatically deleted or redeployed',()=>{
  for(const state of ['ROLLBACK_COMPLETE','UPDATE_IN_PROGRESS','DELETE_FAILED','CREATE_FAILED'])assert.throws(()=>changeSetTypeFor(state),/Inspect it/);
});
