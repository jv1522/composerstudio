import {DynamoDBClient} from '@aws-sdk/client-dynamodb';
import {DynamoDBDocumentClient,GetCommand,PutCommand,QueryCommand,TransactWriteCommand,DeleteCommand} from '@aws-sdk/lib-dynamodb';
import {ApiError} from './domain.mjs';
export function createStore(tableName,client=DynamoDBDocumentClient.from(new DynamoDBClient({}),{marshallOptions:{removeUndefinedValues:true}})){
  const key=(user,sk)=>({PK:`USER#${user}`,SK:sk});
  const conflict=()=>new ApiError(409,'This composition changed in another tab or device. Reopen it or save a new copy.');
  return {
    async get(user,sk){return (await client.send(new GetCommand({TableName:tableName,Key:key(user,sk),ConsistentRead:true}))).Item?.data??null;},
    async owner(username){return (await client.send(new GetCommand({TableName:tableName,Key:{PK:`HANDLE#${username}`,SK:'CLAIM'}}))).Item?.userId??null;},
    async list(user,cursor){
      let start;
      if(cursor){try{start=JSON.parse(Buffer.from(cursor,'base64url').toString());}catch{throw new ApiError(400,'Invalid page cursor.');}if(start?.PK!==`USER#${user}`||typeof start?.SK!=='string')throw new ApiError(400,'Invalid page cursor.');}
      const page=await client.send(new QueryCommand({TableName:tableName,KeyConditionExpression:'PK = :pk',ExpressionAttributeValues:{':pk':`USER#${user}`},ConsistentRead:true,Limit:50,ExclusiveStartKey:start}));
      return {items:page.Items??[],cursor:page.LastEvaluatedKey?Buffer.from(JSON.stringify(page.LastEvaluatedKey)).toString('base64url'):null};
    },
    async put(user,sk,data,kind,expected){
      const condition=expected===0?'attribute_not_exists(PK)':expected===null?'attribute_exists(PK)':'#data.revision = :revision';
      try{await client.send(new PutCommand({TableName:tableName,Item:{...key(user,sk),kind,data},ConditionExpression:condition,...(expected>0?{ExpressionAttributeNames:{'#data':'data'},ExpressionAttributeValues:{':revision':expected}}:{})}));}catch(error){if(error.name==='ConditionalCheckFailedException')throw conflict();throw error;}
    },
    async remove(user,sk){await client.send(new DeleteCommand({TableName:tableName,Key:key(user,sk)}));},
    async claimUsername(user,username,profile){
      try{await client.send(new TransactWriteCommand({TransactItems:[
        {Put:{TableName:tableName,Item:{PK:`HANDLE#${username}`,SK:'CLAIM',userId:user},ConditionExpression:'attribute_not_exists(PK)'}},
        {Put:{TableName:tableName,Item:{...key(user,'PROFILE'),data:profile},ConditionExpression:'attribute_not_exists(PK)'}}
      ]}));}catch(error){if(error.name==='TransactionCanceledException')throw new ApiError(409,'This username is already taken, or your profile was created in another tab. Refresh and try again.');throw error;}
    }
  };
}
