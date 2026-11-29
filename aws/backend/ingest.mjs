import {gzipSync} from 'node:zlib';
export function createIngest({put,bucket}){
  return async event=>{
    const failures=[];
    for(const record of event.Records??[]){
      try{
        const data=JSON.parse(record.body);
        if(data.schema_version!==1||!/^[0-9a-f-]{36}$/.test(data.event_id)||!/^[0-9a-f]{64}$/.test(data.actor_id)||!/^\d{4}-\d{2}-\d{2}T/.test(data.received_at))throw new Error('Invalid analytics envelope');
        const day=data.received_at.slice(0,10),key=`raw/events/dt=${day}/${data.event_id}.json.gz`;
        try{await put({Bucket:bucket,Key:key,Body:gzipSync(JSON.stringify(data)+'\n'),ContentType:'application/x-ndjson',ContentEncoding:'gzip',IfNoneMatch:'*'});}catch(error){if(error.name!=='PreconditionFailed'&&error.$metadata?.httpStatusCode!==412)throw error;}
      }catch{console.error(JSON.stringify({code:'ANALYTICS_RECORD_FAILED',message_id:record.messageId}));failures.push({itemIdentifier:record.messageId});}
    }
    return {batchItemFailures:failures};
  };
}
