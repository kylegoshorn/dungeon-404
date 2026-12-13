import {AccessError,api,config,failure,validate} from '../server/backend.js';
import {execute,view} from '../public/engine.js';
export default async function game(req,res){try{const body=validate(req,res),c=config(),token=req.headers.authorization?.replace(/^Bearer /,'');if(!token)throw new AccessError(401,'Sign in first.');
 const u=await api(c,'/auth/v1/user',{token,key:c.key});if(!u.ok)throw new AccessError(401,'Session expired. Sign in again.');const {id}=await u.json();
 const mr=await api(c,'/rest/v1/d404_members?user_id=eq.'+encodeURIComponent(id)+'&select=workspace,role,crawler,classes',{key:c.key,token});if(!mr.ok)throw Error();const [m]=await mr.json();if(!m)throw new AccessError(403,'No authorized fictional workspace.');
 const actor={role:m.role,id:m.crawler,classes:m.classes};const path='/rest/v1/d404_workspaces?id=eq.'+encodeURIComponent(m.workspace);
 for(let attempt=0;attempt<4;attempt++){const read=await api(c,path+'&select=revision,document');if(!read.ok)throw Error();const [row]=await read.json();if(!row)throw new AccessError(404,'Workspace unavailable.');let message='';if(body.action){if(body.action.kind==='reset')throw new AccessError(403,'Device-demo reset only.');try{message=execute(row.document,actor,body.action)}catch(err){throw new AccessError(400,err.message)}
 const commit=await api(c,path+'&revision=eq.'+row.revision,{method:'PATCH',prefer:'return=representation',body:{document:row.document,revision:row.revision+1}});if(!commit.ok)throw Error();if(!(await commit.json()).length)continue}
 return res.json({actor,state:view(row.document,actor),message})}
 throw new AccessError(409,'Another change was saved first. Refresh and try again.')}catch(err){return failure(res,err)}}
