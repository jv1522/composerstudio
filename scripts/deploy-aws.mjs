import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {STSClient,GetCallerIdentityCommand} from '@aws-sdk/client-sts';
import {CloudFormationClient,ValidateTemplateCommand,DescribeStacksCommand,CreateChangeSetCommand,DescribeChangeSetCommand,ExecuteChangeSetCommand,DescribeStackEventsCommand} from '@aws-sdk/client-cloudformation';
import {S3Client,HeadBucketCommand,CreateBucketCommand,PutPublicAccessBlockCommand,PutBucketEncryptionCommand,PutBucketVersioningCommand,PutBucketPolicyCommand,PutObjectCommand} from '@aws-sdk/client-s3';
import {AmplifyClient,CreateDeploymentCommand,StartDeploymentCommand,GetJobCommand} from '@aws-sdk/client-amplify';
import {buildAws} from './build-aws.mjs';
import {changeSetTypeFor} from '../aws/deployment-state.mjs';
const args=process.argv.slice(2),option=name=>{const index=args.indexOf(name);return index<0?undefined:args[index+1];};
if(args.includes('--help')){console.log(`Composer AWS deployment (Node 22+, AWS SSO profile)\n\nCheck identity and get Google callback URL:\n  npm run aws:deploy -- --check --profile composer-dev --region us-east-1\n\nCreate a CloudFormation change set for review:\n  npm run aws:deploy -- --profile composer-dev --region us-east-1 --google-client-id ID.apps.googleusercontent.com --google-secret-arn ARN --budget 20 --alert-email YOU@example.com [--custom-domain example.net]\n\nAdd --apply to execute the change set and deploy the site.\nNo passwords, access keys, or Google client secrets belong in these arguments.\nResources: Amplify, Cognito, DynamoDB, API Gateway, Lambda, SQS, private S3, Glue Catalog, Athena, CloudWatch, SNS and a monthly budget.\nBudget notifications are alerts, not a hard spending cap.`);process.exit(0);}
if(option('--profile'))process.env.AWS_PROFILE=option('--profile');
const region=option('--region')??process.env.AWS_REGION??'us-east-1',stackName=option('--stack')??'composer-dev';
if(!/^[a-z][a-z0-9-]{2,35}$/.test(stackName))throw new Error('Use a lowercase stack name of 3–36 letters, digits or hyphens.');
const {Account:account,Arn:principal}=await new STSClient({region}).send(new GetCallerIdentityCommand({}));
if(principal.endsWith(':root'))throw new Error('Use an IAM Identity Center or IAM role session, rather than the root account, for deployment.');
const authPrefix=`${stackName}-${account}`;
console.log(JSON.stringify({account,region,stack:stackName,googleRedirectUri:`https://${authPrefix}.auth.${region}.amazoncognito.com/oauth2/idpresponse`},null,2));
if(args.includes('--check'))process.exit(0);
const googleId=option('--google-client-id'),secretArn=option('--google-secret-arn'),budget=Number(option('--budget')),email=option('--alert-email');
if(!googleId?.endsWith('.apps.googleusercontent.com')||!secretArn?.startsWith(`arn:aws:secretsmanager:${region}:${account}:secret:`)||!Number.isFinite(budget)||budget<1||!email?.match(/^[^@ ]+@[^@ ]+\.[^@ ]+$/))throw new Error('Provide Google client ID, a Secrets Manager ARN in this account/region, monthly budget and alert email. Run with --help for details.');
await buildAws();
const cfn=new CloudFormationClient({region}),s3=new S3Client({region}),hosting=new AmplifyClient({region});
const templateBody=await readFile('.aws-build/template.json','utf8');await cfn.send(new ValidateTemplateCommand({TemplateBody:templateBody}));
const artifactBucket=`${stackName}-artifacts-${account}-${region}`;
try{await s3.send(new HeadBucketCommand({Bucket:artifactBucket}));}catch(error){if(![404].includes(error.$metadata?.httpStatusCode)&&!['NotFound','NoSuchBucket'].includes(error.name))throw error;await s3.send(new CreateBucketCommand({Bucket:artifactBucket,...(region==='us-east-1'?{}:{CreateBucketConfiguration:{LocationConstraint:region}})}));}
await s3.send(new PutPublicAccessBlockCommand({Bucket:artifactBucket,PublicAccessBlockConfiguration:{BlockPublicAcls:true,BlockPublicPolicy:true,IgnorePublicAcls:true,RestrictPublicBuckets:true}}));
await s3.send(new PutBucketEncryptionCommand({Bucket:artifactBucket,ServerSideEncryptionConfiguration:{Rules:[{ApplyServerSideEncryptionByDefault:{SSEAlgorithm:'AES256'}}]}}));
await s3.send(new PutBucketVersioningCommand({Bucket:artifactBucket,VersioningConfiguration:{Status:'Enabled'}}));
await s3.send(new PutBucketPolicyCommand({Bucket:artifactBucket,Policy:JSON.stringify({Version:'2012-10-17',Statement:[{Effect:'Deny',Principal:'*',Action:'s3:*',Resource:[`arn:aws:s3:::${artifactBucket}`,`arn:aws:s3:::${artifactBucket}/*`],Condition:{Bool:{'aws:SecureTransport':'false'}}}]})}));
const backend=await readFile('.aws-build/backend.zip'),codeKey=`lambda/${createHash('sha256').update(backend).digest('hex')}.zip`;
await s3.send(new PutObjectCommand({Bucket:artifactBucket,Key:codeKey,Body:backend,ContentType:'application/zip'}));
let exists=true,stackStatus;try{const current=await cfn.send(new DescribeStacksCommand({StackName:stackName}));stackStatus=current.Stacks[0].StackStatus;}catch(error){if(error.name==='ValidationError'&&error.message.includes('does not exist'))exists=false;else throw error;}
const values={CodeBucket:artifactBucket,CodeKey:codeKey,GoogleClientId:googleId,GoogleSecretArn:secretArn,AuthDomainPrefix:authPrefix,MonthlyBudget:String(budget),AlertEmail:email,CustomDomain:option('--custom-domain')??''};
const changeName=`composer-${Date.now()}`;
await cfn.send(new CreateChangeSetCommand({StackName:stackName,ChangeSetName:changeName,ChangeSetType:changeSetTypeFor(exists?stackStatus:undefined),TemplateBody:templateBody,Parameters:Object.entries(values).map(([ParameterKey,ParameterValue])=>({ParameterKey,ParameterValue})),Capabilities:['CAPABILITY_IAM'],Tags:[{Key:'Application',Value:'Composer'},{Key:'Environment',Value:stackName}]}));
const pause=()=>new Promise(resolve=>setTimeout(resolve,5000));
let change;do{await pause();change=await cfn.send(new DescribeChangeSetCommand({StackName:stackName,ChangeSetName:changeName}));}while(['CREATE_PENDING','CREATE_IN_PROGRESS'].includes(change.Status));
if(change.Status==='FAILED'){
  if(change.StatusReason?.includes("didn't contain changes")){console.log('Infrastructure already matches. Reusing it for the application deployment.');}
  else throw new Error(change.StatusReason);
}else{
  console.table((change.Changes??[]).map(x=>({action:x.ResourceChange.Action,resource:x.ResourceChange.LogicalResourceId,type:x.ResourceChange.ResourceType,replacement:x.ResourceChange.Replacement??'—'})));
  if(!args.includes('--apply')){console.log(`Change set prepared; no application infrastructure executed. The private artifact bucket and code ZIP were created. Review the ${changeName} change set, then rerun with --apply to deploy.`);process.exit(0);}
  await cfn.send(new ExecuteChangeSetCommand({StackName:stackName,ChangeSetName:changeName}));
  let status;do{await pause();const result=await cfn.send(new DescribeStacksCommand({StackName:stackName}));status=result.Stacks[0].StackStatus;console.log(`CloudFormation: ${status}`);}while(status.endsWith('_IN_PROGRESS'));
  if(!['CREATE_COMPLETE','UPDATE_COMPLETE'].includes(status)){const events=await cfn.send(new DescribeStackEventsCommand({StackName:stackName}));console.error((events.StackEvents??[]).filter(e=>e.ResourceStatus?.endsWith('FAILED')).map(e=>({resource:e.LogicalResourceId,reason:e.ResourceStatusReason})));throw new Error(`Deployment stopped: ${status}`);}
}
if(!args.includes('--apply')){console.log('No deployment executed. Add --apply to deploy the application.');process.exit(0);}
const deployed=await cfn.send(new DescribeStacksCommand({StackName:stackName})),outputs=Object.fromEntries(deployed.Stacks[0].Outputs.map(x=>[x.OutputKey,x.OutputValue]));
await mkdir('.aws-state',{recursive:true});await writeFile('.aws-state/outputs.json',JSON.stringify(outputs,null,2));
await buildAws(outputs);
const job=await hosting.send(new CreateDeploymentCommand({appId:outputs.AppId,branchName:'main'}));
const upload=await fetch(job.zipUploadUrl,{method:'PUT',headers:{'Content-Type':'application/zip'},body:await readFile('.aws-build/site.zip')});if(!upload.ok)throw new Error(`Hosting upload failed (${upload.status}).`);
await hosting.send(new StartDeploymentCommand({appId:outputs.AppId,branchName:'main',jobId:job.jobId}));
let result;do{await pause();result=await hosting.send(new GetJobCommand({appId:outputs.AppId,branchName:'main',jobId:job.jobId}));console.log(`Amplify: ${result.job.summary.status}`);}while(['PENDING','PROVISIONING','RUNNING'].includes(result.job.summary.status));
if(result.job.summary.status!=='SUCCEED')throw new Error('Amplify deployment failed. Inspect the job in the Amplify console.');
console.log(`Composer deployed: ${outputs.SiteUrl}\nConfirm the SNS email subscription, then complete the two-account smoke test in docs/AWS_DEPLOYMENT.md.`);
