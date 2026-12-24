from pathlib import Path
import json,uuid
D=Path(__file__).resolve().parent.parent/'n8n'
D.mkdir(exist_ok=True)
def node(name,typ,params,xy,version=1,**kw):return {'parameters':params,'id':str(uuid.uuid5(uuid.NAMESPACE_URL,'lendloop:'+name)),'name':name,'type':'n8n-nodes-base.'+typ,'typeVersion':version,'position':xy,**kw}
def code(name,js,xy):return node(name,'code',{'jsCode':js},xy,2)
def connection(*groups):return {'main':[[{'node':dest,'type':'main','index':0} for dest in group] for group in groups]}
def write(filename,id,name,nodes,edges): (D/filename).write_text(json.dumps({'id':id,'name':name,'active':False,'nodes':nodes,'connections':edges,'settings':{'executionOrder':'v1','timezone':'UTC','saveDataErrorExecution':'all','saveDataSuccessExecution':'none','saveManualExecutions':True}},indent=2)+'\n')
sign="""const crypto=require('crypto');
function signed(method,path,body){
 const raw=body===null?'':JSON.stringify(body);
 const timestamp=String(Date.now()),nonce=crypto.randomUUID();
 const secret=$env.N8N_TO_CONVEX_SECRET;
 if(!secret||secret.length<32)throw Error('Integration secret missing');
 const signature=crypto.createHmac('sha256',secret).update([method,path,timestamp,nonce,raw].join('\\n')).digest('hex');
 return {url:$env.LENDLOOP_CONVEX_SITE_URL+path,raw,timestamp,nonce,signature};
}
"""
def request(name,method,xy):
 p={'method':method,'url':'={{ $json.url }}','sendHeaders':True,'headerParameters':{'parameters':[{'name':'X-LendLoop-Timestamp','value':'={{ $json.timestamp }}'},{'name':'X-LendLoop-Nonce','value':'={{ $json.nonce }}'},{'name':'X-LendLoop-Signature','value':'={{ $json.signature }}'}]},'options':{'timeout':10000}}
 if method=='POST': p.update(sendBody=True,contentType='raw',rawContentType='application/json',body='={{ $json.raw }}')
 return node(name,'httpRequest',p,xy,4.2)
def cond(name,expression,xy):return node(name,'if',{'conditions':{'options':{'caseSensitive':True,'leftValue':'','typeValidation':'strict','version':2},'conditions':[{'id':str(uuid.uuid5(uuid.NAMESPACE_URL,name)),'leftValue':expression,'rightValue':'','operator':{'type':'boolean','operation':'true','singleValue':True}}],'combinator':'and'},'options':{}},xy,2.2)
def response(name,body,status,xy):return node(name,'respondToWebhook',{'respondWith':'json','responseBody':body,'options':{'responseCode':status}},xy,1.4)
verify="""const crypto=require('crypto');
const i=$input.first();const headers=i.json.headers||{};
let raw='';
if(i.binary?.data)raw=(await this.helpers.getBinaryDataBuffer(0,'data')).toString('utf8');
else if(typeof i.json.body==='string')raw=i.json.body;
else if(i.json.body?.type==='Buffer')raw=Buffer.from(i.json.body.data).toString('utf8');
else if(i.json.body&&typeof i.json.body==='object')raw=JSON.stringify(i.json.body);
const t=String(headers['x-lendloop-timestamp']||''),n=String(headers['x-lendloop-nonce']||''),sig=String(headers['x-lendloop-signature']||'');
const secret=$env.CONVEX_TO_N8N_SECRET||'';
const calculated=crypto.createHmac('sha256',secret).update(['POST','/webhook/lendloop/request-notification',t,n,raw].join('\\n')).digest('hex');
let valid=secret.length>=32&&/^\\d{13}$/.test(t)&&Math.abs(Date.now()-Number(t))<=300000&&/^[0-9a-zA-Z-]{16,100}$/.test(n)&&/^[0-9a-f]{64}$/.test(sig)&&crypto.timingSafeEqual(Buffer.from(calculated),Buffer.from(sig));
let payload;try{payload=JSON.parse(raw)}catch{valid=false}
valid=Boolean(valid&&typeof payload?.eventId==='string'&&/^borrow_request\\.(created|approved|declined|cancelled)$/.test(payload.eventType)&&typeof payload?.data?.recipientRef==='string');
return [{json:{valid,eventId:valid?payload.eventId:null,sourceNonce:valid?n:null}}];
"""
nodes=[node('Request webhook','webhook',{'httpMethod':'POST','path':'lendloop/request-notification','responseMode':'responseNode','options':{'rawBody':True}},[0,0],2,webhookId='lendloop-requests'),
code('Verify exact payload',verify,[220,0]),cond('Valid signature?','={{ $json.valid }}',[440,0]),
code('Prepare mock write-back',sign+"return [{json:signed('POST','/automation/events/result',{eventId:$json.eventId,sourceNonce:$json.sourceNonce})}];",[660,-100]),
request('Record notification','POST',[880,-100]),response('Acknowledged','={{ $json }}',200,[1100,-100]),response('Rejected','={{ {error:"Unauthorized"} }}',401,[660,120])]
edges={'Request webhook':connection(['Verify exact payload']),'Verify exact payload':connection(['Valid signature?']),'Valid signature?':connection(['Prepare mock write-back'],['Rejected']),'Prepare mock write-back':connection(['Record notification']),'Record notification':connection(['Acknowledged'])}
write('request-notification.json','LendLoopReq00001','LendLoop · request notification',nodes,edges)
nodes=[node('Daily UTC','scheduleTrigger',{'rule':{'interval':[{'field':'cronExpression','expression':'0 9 * * *'}]}},[0,0],1.2),node('Manual test','manualTrigger',{},[0,180]),
code('Initialize cursor',"return [{json:{cursor:null}}];",[220,0]),code('Sign overdue page',sign+"const path='/automation/overdue-loans'+($json.cursor?'?cursor='+encodeURIComponent($json.cursor):'');return [{json:signed('GET',path,null)}];",[440,0]),request('Fetch overdue page','GET',[660,0]),cond('Page has items?','={{ $json.items.length > 0 }}',[880,0]),
code('Expand page',"return $json.items.map(i=>({json:{loanId:i.loanId,cursor:$json.cursor,done:$json.done}}));",[1100,-100]),
node('Loop loans','splitInBatches',{'batchSize':1,'options':{'reset':'={{ $prevNode.name === "Expand page" }}'}},[1320,-100],3),
code('Sign reminder claim',sign+"return [{json:signed('POST','/automation/reminders/claim',{loanId:$json.loanId})}];",[1540,20]),request('Claim daily reminder','POST',[1760,20]),cond('Claimed?','={{ $json.claimed }}',[1980,20]),code('Prepare mock reminder',sign+"return [{json:signed('POST','/automation/reminders/result',{key:$json.key,sent:true})}];",[2200,-50]),request('Record reminder','POST',[2420,-50]),
code('Next page',"const p=$('Fetch overdue page').last().json;return [{json:{cursor:p.cursor,done:p.done}}];",[1540,-280]),cond('More pages?','={{ !$json.done }}',[1760,-280]),code('Summary',"return [{json:{status:'completed'}}];",[1980,-380])]
edges={'Daily UTC':connection(['Initialize cursor']),'Manual test':connection(['Initialize cursor']),'Initialize cursor':connection(['Sign overdue page']),'Sign overdue page':connection(['Fetch overdue page']),'Fetch overdue page':connection(['Page has items?']),'Page has items?':connection(['Expand page'],['Next page']),'Expand page':connection(['Loop loans']),'Loop loans':connection(['Next page'],['Sign reminder claim']),'Sign reminder claim':connection(['Claim daily reminder']),'Claim daily reminder':connection(['Claimed?']),'Claimed?':connection(['Prepare mock reminder'],['Loop loans']),'Prepare mock reminder':connection(['Record reminder']),'Record reminder':connection(['Loop loans']),'Next page':connection(['More pages?']),'More pages?':connection(['Sign overdue page'],['Summary'])}
write('overdue-reminders.json','LendLoopDue00001','LendLoop · daily overdue reminders',nodes,edges)
nodes=[node('On workflow failure','errorTrigger',{},[0,0]),code('Sanitized error',"return [{json:{status:'failed',workflow:$json.workflow?.name||'unknown',execution:$json.execution?.id||'unknown',category:'automation_failure',timestamp:new Date().toISOString()}}];",[250,0])]
write('error-handler.json','LendLoopErr00001','LendLoop · error handler',nodes,{'On workflow failure':connection(['Sanitized error'])})
for f in ['request-notification.json','overdue-reminders.json']:
 p=D/f;d=json.loads(p.read_text());d['settings']['errorWorkflow']='LendLoopErr00001';p.write_text(json.dumps(d,indent=2)+'\n')
