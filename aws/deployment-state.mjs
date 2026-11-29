export function changeSetTypeFor(status){
  // A plan-only CREATE leaves a shell stack in REVIEW_IN_PROGRESS. It still
  // needs a CREATE change set when the owner later executes the deployment.
  if(!status||status==='REVIEW_IN_PROGRESS')return 'CREATE';
  if(['CREATE_COMPLETE','UPDATE_COMPLETE','UPDATE_ROLLBACK_COMPLETE','IMPORT_COMPLETE','IMPORT_ROLLBACK_COMPLETE'].includes(status))return 'UPDATE';
  throw new Error(`CloudFormation stack is ${status}. Inspect it before deploying; no stack or data will be deleted automatically.`);
}
