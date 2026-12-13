import {seed,execute,view} from './engine.js';
let database;
async function db(){return database??=new Promise((ok,fail)=>{const req=indexedDB.open('understudy-orbital-d404-v1',1);req.onupgradeneeded=()=>req.result.createObjectStore('demo');req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error)})}
async function transaction(actor,action){
 const conn=await db();return new Promise((ok,fail)=>{const tx=conn.transaction('demo','readwrite'),table=tx.objectStore('demo'),request=table.get('booth');let result,reason;
 request.onsuccess=()=>{try{const state=request.result??seed();let message='';if(action)message=execute(state,actor,action);if(action||!request.result)table.put(state,'booth');result={state:view(state,actor),message}}catch(e){reason=e;tx.abort()}};tx.oncomplete=()=>ok(result);tx.onerror=tx.onabort=()=>fail(reason??tx.error??Error('Could not save this action.'))})
}
export const saved=transaction;
