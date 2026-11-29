import test from 'node:test';
import assert from 'node:assert/strict';
import {template} from '../aws/stack.mjs';
const stack=template(),r=stack.Resources;
test('every application route requires a scoped JWT and the browser has no secret',()=>{
 const routes=Object.values(r).filter(x=>x.Type==='AWS::ApiGatewayV2::Route');assert.equal(routes.length,8);
 for(const route of routes){assert.equal(route.Properties.AuthorizationType,'JWT');assert.deepEqual(route.Properties.AuthorizationScopes,['composer/api']);}
 assert.equal(r.BrowserClient.Properties.GenerateSecret,false);assert.deepEqual(r.BrowserClient.Properties.SupportedIdentityProviders,['Google']);assert.deepEqual(r.BrowserClient.Properties.AllowedOAuthFlows,['code']);
 assert.match(r.Google.Properties.ProviderDetails.client_secret['Fn::Sub'],/resolve:secretsmanager/);
});
test('data resources are encrypted, private, and retained on stack removal',()=>{
 assert.equal(r.Lake.DeletionPolicy,'Retain');assert.equal(r.Table.DeletionPolicy,'Retain');assert.equal(r.UserPool.DeletionPolicy,'Retain');
 assert.ok(Object.values(r.Lake.Properties.PublicAccessBlockConfiguration).every(Boolean));assert.ok(r.Table.Properties.PointInTimeRecoverySpecification.PointInTimeRecoveryEnabled);assert.ok(r.Events.Properties.SqsManagedSseEnabled);
 assert.deepEqual(r.IngestRole.Properties.Policies[0].PolicyDocument.Statement.at(-1).Resource,{'Fn::Sub':'${Lake.Arn}/raw/events/*'});
});
test('ingestion retries partial batches, routes poison records to DLQ, and bounds Athena scans',()=>{
 assert.deepEqual(r.EventMapping.Properties.FunctionResponseTypes,['ReportBatchItemFailures']);assert.equal(r.Events.Properties.RedrivePolicy.maxReceiveCount,5);
 assert.equal(r.Athena.Properties.WorkGroupConfiguration.BytesScannedCutoffPerQuery,104857600);assert.ok(r.DeadLetterAlarm);assert.ok(r.Budget);
 assert.equal(Object.values(r).filter(x=>x.Type==='AWS::Glue::Job').length,0);
});
