import {SQSClient,SendMessageCommand} from '@aws-sdk/client-sqs';
import {S3Client,PutObjectCommand} from '@aws-sdk/client-s3';
import {createService,createPublicService,ApiError} from './domain.mjs';
import {createStore} from './store.mjs';
import {createIngest} from './ingest.mjs';
const sqs=new SQSClient({}),s3=new S3Client({});
const store=createStore(process.env.TABLE_NAME),publicService=createPublicService({store});
const service=createService({store,emit:event=>sqs.send(new SendMessageCommand({QueueUrl:process.env.EVENT_QUEUE_URL,MessageBody:JSON.stringify(event)}))});
export async function api(event){
  const headers={'Content-Type':'application/json','Cache-Control':'no-store'};
  try{
    if(event.rawPath?.startsWith('/public/'))return {statusCode:200,headers,body:JSON.stringify(await publicService({method:event.requestContext.http.method,path:event.rawPath,cursor:event.queryStringParameters?.cursor}))};
    // API Gateway validates issuer, audience, signature, expiry, and required OAuth scope.
    const userId=event.requestContext?.authorizer?.jwt?.claims?.sub;
    if(!userId)throw new ApiError(401,'Sign in to continue.');
    let body={};if(event.body){if(Buffer.byteLength(event.body)>360000)throw new ApiError(413,'Request too large.');try{body=JSON.parse(event.isBase64Encoded?Buffer.from(event.body,'base64').toString():event.body);}catch{throw new ApiError(400,'Invalid JSON.');}if(!body||typeof body!=='object'||Array.isArray(body))throw new ApiError(400,'Invalid request body.');}
    const result=await service({userId,method:event.requestContext.http.method,path:event.rawPath,body,cursor:event.queryStringParameters?.cursor});
    return {statusCode:200,headers,body:JSON.stringify(result)};
  }catch(error){const status=error instanceof ApiError?error.status:500;if(status===500)console.error(JSON.stringify({code:'API_FAILURE',request_id:event.requestContext?.requestId,error_type:error.name}));return {statusCode:status,headers,body:JSON.stringify({error:status===500?'Cloud saving is temporarily unavailable. Your draft is kept on this device.':error.message})};}
}
export const ingest=createIngest({bucket:process.env.LAKE_BUCKET,put:input=>s3.send(new PutObjectCommand(input))});
