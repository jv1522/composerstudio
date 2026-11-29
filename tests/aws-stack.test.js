import test from 'node:test';
import assert from 'node:assert/strict';
import {template} from '../aws/stack.mjs';
const stack=template(),r=stack.Resources;
test('every application route requires a scoped JWT and the browser has no secret',()=>{
 const routes=Object.values(r).filter(x=>x.Type==='AWS::ApiGatewayV2::Route'),open=routes.filter(x=>x.Properties.AuthorizationType==='NONE'),secured=routes.filter(x=>x.Properties.AuthorizationType==='JWT');
 assert.equal(secured.length,8);assert.equal(routes.length,10);
 for(const route of secured)assert.deepEqual(route.Properties.AuthorizationScopes,['composer/api']);
 assert.deepEqual(open.map(x=>x.Properties.RouteKey).sort(),['GET /public/{username}','GET /public/{username}/{id}']);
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
test('a custom domain is optional and only adds exact HTTPS origins for sign-in and the API',()=>{
 assert.equal(stack.Parameters.CustomDomain.Default,'');assert.match('example.net',new RegExp(`^(?:${stack.Parameters.CustomDomain.AllowedPattern})$`));assert.doesNotMatch('evil.net/path',new RegExp(`^(?:${stack.Parameters.CustomDomain.AllowedPattern})$`));
 for(const urls of [r.BrowserClient.Properties.CallbackURLs,r.BrowserClient.Properties.LogoutURLs])assert.equal(urls[1]['Fn::If'][0],'HasCustomDomain');
 assert.equal(r.HttpApi.Properties.CorsConfiguration.AllowOrigins[1]['Fn::If'][0],'HasCustomDomain');
});
