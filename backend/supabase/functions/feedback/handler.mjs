const MAX_BODY = 16 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TOKEN = /^[0-9a-f]{64}$/;
const categories = ['计算结果不符','页面使用问题','功能建议','其他'];
const sha = async value => [...new Uint8Array(await crypto.subtle.digest('SHA-256',typeof value==='string'?new TextEncoder().encode(value):value))].map(x=>x.toString(16).padStart(2,'0')).join('');
const fail = (status,message) => {throw Object.assign(new Error(message),{status});};
async function bodyBytes(request,limit=MAX_BODY) {
  if (Number(request.headers.get('content-length')) > limit) fail(413,'内容过大。');
  const reader=request.body?.getReader(), chunks=[];let size=0;
  if(!reader)fail(400,'没有提交内容。');
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit){await reader.cancel();fail(413,'内容过大。');}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const part of chunks){bytes.set(part,offset);offset+=part.length;}return bytes;
}
async function jsonBody(request,limit=20000) {
  try{return JSON.parse(new TextDecoder().decode(await bodyBytes(request,limit)));}catch(e){if(e.status)throw e;fail(400,'请求格式错误。');}
}
function imageType(bytes) {
  const prefix=Array.from(bytes.slice(0,12));
  if([137,80,78,71,13,10,26,10].every((x,i)=>prefix[i]===x))return ['image/png','png'];
  if(prefix[0]===255&&prefix[1]===216&&prefix[2]===255)return ['image/jpeg','jpg'];
  if(new TextDecoder().decode(bytes.slice(0,4))==='RIFF'&&new TextDecoder().decode(bytes.slice(8,12))==='WEBP')return ['image/webp','webp'];
  fail(400,'图片格式不正确，请使用 JPG、PNG 或 WebP。');
}
// Question records, ordinary feedback and page counters use separate storage.
// A caller-supplied article is a local FAQ identifier, never a URL.
const QUESTION_BUILD=27316719;
const questionGroups=['待归类','水务','机器与模组','经营交易','治安记录','养殖与水培','搜寻与收藏','人物剧情','物品图鉴','其他机制','网站使用'];
const validShape=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>keys.includes(k));
const questionText=(s,n)=>typeof s==='string'&&s.length<=n&&s.isWellFormed()&&
  !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/.test(s);
const idOK=id=>typeof id==='string'&&id===id.toLowerCase()&&UUID.test(id);
const revOK=rev=>Number.isSafeInteger(rev)&&rev>=1&&rev<2147483647;
const project=(row,fields)=>Object.fromEntries(fields.map(name=>[name,row[name]]));
const summaryFields=['id','build','created','rev','category','state','updated'];
function questionDetail(record,admin=false) {
  const item=project(record,['message','build','created']);
  const fields=['rev','state','category','reply','article','created'];
  if(admin)fields.push('evidence');
  item.updates=record.updates.map(row=>project(row,fields));
  return item;
}
function answerFields(value) {
  const {reply='',evidence='',article='',category,state}=value;
  const final=state==='已答复'||state==='已修订';
  if(!revOK(value.rev)||!questionText(reply,3000)||!questionText(evidence,4000)||
      typeof article!=='string'||(article&&!/^[a-zA-Z0-9_-]{1,96}$/.test(article)))fail(400,'请检查修订号、答复、依据和条目编号。');
  if(!['待核实','研究中','待实测','已答复','已修订'].includes(state)||
     (category!==undefined&&!questionGroups.includes(category))||(article&&!final))fail(400,'请检查状态、分类或条目编号。');
  if(final&&category==='待归类')fail(400,'正式答复需要具体分类。');
  if((final||state==='待实测')&&!reply.trim())fail(400,'请写答复或实测条件。');
  if(final&&!evidence.trim())fail(400,'答复需要私有核验依据。');
  return {p_rev:value.rev,p_build:QUESTION_BUILD,p_reply:reply.trim(),p_evidence:evidence.trim(),p_article:article};
}
export function createHandler(config,fetcher=fetch) {
  const {url,key,origins=[],adminIds=[]}=config;
  async function api(route,{method='GET',body,token=key,headers={}}={}) {
    const response=await fetcher(url+route,{method,headers:{apikey:key,Authorization:`Bearer ${token}`,...(body!==undefined?{'Content-Type':'application/json'}:{}),...headers},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(25000)});
    const text=await response.text();let data;try{data=text?JSON.parse(text):null;}catch{fail(502,'后台暂时不可用，请稍后重试。');}
    if(!response.ok){
      if(route.startsWith('/auth/v1/token') && response.status===400)fail(401,'账号或密码不正确。');
      if(response.status===429)fail(429,'请求过于频繁，请稍后再试。');
      if(route.startsWith('/rest/v1/rpc/question_')){
        if(data?.message==='question_missing')fail(404,'问题不存在或回执无效。');
        if(data?.message==='question_conflict')fail(409,'问题已更新、已处理或无权处理。请重新读取。');
        if(data?.message==='question_invalid')fail(400,'请检查状态、分类和修订内容。');
        if(data?.message==='question_daily_limit')fail(429,'今天的问题接收量已满，请稍后再试。');
      }
      if(data?.message?.includes('feedback_conflict'))fail(409,'此提交编号已被使用，请重新打开反馈。');
      if(data?.message?.includes('feedback_daily_limit'))fail(429,'今天的反馈接收量已满，请明天再试。');
      if(data?.message?.includes('feedback_storage_limit'))fail(503,'反馈存储暂满，请稍后再试。');
      if(response.status===401||response.status===403)fail(401,'登录失效或无权访问。');
      fail(502,'后台暂时不可用，内容已保留，请重试。');
    }return data;
  }
  async function admin(request) {
    const token=request.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
    if(!token||token===key)fail(401,'请先登录管理后台。');
    const user=await api('/auth/v1/user',{token});
    if(!adminIds.includes(user.id))fail(403,'此账号不是反馈管理员。');
  }
  const questions=(name,body)=>api('/rest/v1/rpc/question_'+name,{method:'POST',body});
  async function playerQuestion(request,route) {
    const value=await jsonBody(request);
    const submit=route==='/questions',follow=route==='/questions/follow';
    const fields=submit?['id','token','message','category','build','matched']:['id','token'];
    if(!validShape(value,fields)||!idOK(value.id)||typeof value.token!=='string'||!TOKEN.test(value.token))
      fail(submit?400:404,submit?'请重新打开提问表单。':'问题不存在或回执无效。');
    const receipt={p_id:value.id,p_token_hash:await sha(value.token)};
    if(!submit&&!follow)return questionDetail(await questions('record',{...receipt,p_admin:false}));
    if(follow){
      await questions('follow',{...receipt,p_build:QUESTION_BUILD});
      return {ok:true};
    }
    if(value.build!==QUESTION_BUILD)fail(409,'游戏版本不匹配，请刷新页面后再提交。');
    if(!questionGroups.includes(value.category)||!questionText(value.message,1500)||!value.message.trim()||
        typeof value.matched!=='boolean')fail(400,'请检查分类和问题内容，最多 1500 字。');
    const {category,build,matched}=value,message=value.message.trim();
    const limit=Number(config.questionDailyLimit||300);
    if(!Number.isSafeInteger(limit)||limit<1||limit>100000)fail(503,'提问额度配置错误。');
    await questions('submit',{...receipt,p_payload_hash:await sha(JSON.stringify([category,message,build,matched])),
      p_message:message,p_category:category,p_build:build,p_matched:matched,p_limit:limit});
    return {ok:true};
  }
  async function adminQuestion(request,route,search) {
    if(route==='/admin/questions'&&request.method==='GET'){
      const scope=search.get('scope')??'waiting',page=search.get('page')??'0';
      if([...search.keys()].some(k=>!['page','scope'].includes(k)||search.getAll(k).length>1)||
        !['waiting','matched','all'].includes(scope)||!/^(?:0|[1-9]\d{0,3}|10000)$/.test(page))fail(400,'请检查范围和页码。');
      return (await questions('index',{p_page:Number(page),p_scope:scope})).map(row=>project(row,summaryFields));
    }
    const id=route.slice('/admin/questions/'.length);
    if(!idOK(id)||search.size)fail(404,'无此问题。');
    if(request.method==='GET')return questionDetail(await questions('record',{p_id:id,p_admin:true,p_token_hash:null}),true);
    if(request.method!=='PATCH')fail(404,'接口不存在。');
    const value=await jsonBody(request,40000);
    if(!validShape(value,['rev','state','category','article','reply','evidence']))fail(400,'请检查修订字段。');
    await questions('review',{p_id:id,p_state:value.state,p_category:value.category??null,...answerFields(value)});
    return {ok:true};
  }
  async function ticket(id,request,isAdmin) {
    if(!UUID.test(id))fail(404,'找不到这条反馈。');
    const rows=await api(`/rest/v1/feedback_tickets?id=eq.${id}&upload_state=eq.ready&select=*`);
    const row=rows?.[0];
    const token=request.headers.get('x-feedback-token')||'';
    if(!row || (!isAdmin&&(!TOKEN.test(token)||await sha(token)!==row.token_hash)))fail(404,'反馈不存在或查看凭证不正确。');
    const attachments=[];
    for(const image of row.attachments){
      const result=await api(`/storage/v1/object/sign/feedback-images/${image.path}`,{method:'POST',body:{expiresIn:60}});
      const signed=result.signedURL||result.signedUrl;
      if(typeof signed!=='string'||!signed.startsWith('/object/sign/'))fail(502,'图片暂时无法加载。');
      attachments.push({url:url+'/storage/v1'+signed,name:image.name});
    }
    return {id:row.id,category:row.category,message:row.message,context:row.context,status:row.status,reply:row.reply,createdAt:row.created_at,attachments};
  }
  return async request => {
    const origin=request.headers.get('origin')||'';
    const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin'};
    if(origins.includes(origin))Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET,POST,PATCH,OPTIONS','Access-Control-Allow-Headers':'Content-Type,Authorization,X-Feedback-Token','Access-Control-Max-Age':'600'});
    const respond=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
    try {
      if(!url||!key||!origins.length||!adminIds.length)fail(503,'反馈后台尚未完成配置。');
      const pathname=new URL(request.url).pathname.replace(/^.*\/feedback(?=\/|$)/,'').replace(/\/$/,'')||'/';
      if(!origins.includes(origin))fail(403,'请求来源未获允许。');
      if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
      if(['/questions','/questions/status','/questions/follow'].includes(pathname)){
        if(request.method!=='POST'||new URL(request.url).search)fail(404,'接口不存在。');
        return respond(await playerQuestion(request,pathname),pathname==='/questions'?201:200);
      }
      if(pathname==='/page-view'&&request.method==='POST'){
        const body=await jsonBody(request);
        if(!body||Object.keys(body).length!==1||!['calculator','assembler','feedback','guides'].includes(body.page))fail(400,'页面类型无效。');
        await api('/rest/v1/rpc/record_page_view',{method:'POST',body:{p_page:body.page}});
        return respond({ok:true});
      }
      if(pathname==='/tickets'&&request.method==='POST'){
        let form;try{form=await new Request('https://local.invalid',{method:'POST',headers:{'content-type':request.headers.get('content-type')||''},body:await bodyBytes(request)}).formData();}catch(e){if(e.status)throw e;fail(400,'提交格式错误。');}
        const id=form.get('id'),token=form.get('token'),category=form.get('category'),message=form.get('message'),context=form.get('context')||'';
        if(form.get('website'))fail(400,'提交未通过检查。');
        if(typeof id!=='string'||!UUID.test(id)||typeof token!=='string'||!TOKEN.test(token))fail(400,'提交编号不正确，请重新打开页面。');
        if(!categories.includes(category)||typeof message!=='string'||!message.trim()||message.length>3000||typeof context!=='string'||context.length>12000)fail(400,'请检查问题类型和文字长度。');
        const files=form.getAll('images');if(files.length>3)fail(400,'最多3张图片。');
        const images=[];
        for(const file of files){
          if(!(file instanceof File)||!file.size||file.size>5*1024*1024)fail(400,'单张图片须在5 MB以内且不能为空。');
          const bytes=new Uint8Array(await file.arrayBuffer()),[type,ext]=imageType(bytes);
          if(file.type!==type)fail(400,'图片内容与格式不一致。');
          images.push({bytes,type,path:`${id}/${images.length}.${ext}`,name:`截图${images.length+1}.${ext}`,hash:await sha(bytes)});
        }
        const tokenHash=await sha(token),payloadHash=await sha(JSON.stringify([category,message.trim(),context,images.map(x=>x.hash)]));
        const reservation=await api('/rest/v1/rpc/reserve_feedback',{method:'POST',body:{p_id:id,p_token_hash:tokenHash,p_payload_hash:payloadHash,p_category:category,p_message:message.trim(),p_context:context,p_image_bytes:images.reduce((n,x)=>n+x.bytes.length,0)}});
        if(reservation.state!=='ready'){
          // A failed/unknown upload retries the same paths and payload; it never creates a second ticket.
          for(const image of images){
            const result=await fetcher(`${url}/storage/v1/object/feedback-images/${image.path}`,{method:'POST',headers:{apikey:key,Authorization:`Bearer ${key}`,'Content-Type':image.type,'x-upsert':'true'},body:image.bytes,signal:AbortSignal.timeout(25000)});
            if(!result.ok)fail(502,'图片上传未完成，内容已保留，请重试。');
          }
          await api(`/rest/v1/feedback_tickets?id=eq.${id}&payload_hash=eq.${payloadHash}`,{method:'PATCH',body:{upload_state:'ready',attachments:images.map(({path,name})=>({path,name})),updated_at:new Date().toISOString()}});
        }
        return respond({id,status:'已收到'},201);
      }
      if(pathname==='/admin/login'&&request.method==='POST'){
        const body=await jsonBody(request);
        if(typeof body.email!=='string'||body.email.length>254||typeof body.password!=='string'||body.password.length>256)fail(400,'请填写登录账号和密码。');
        const session=await api('/auth/v1/token?grant_type=password',{method:'POST',body:{email:body.email,password:body.password}});
        if(!adminIds.includes(session.user?.id))fail(403,'此账号不是反馈管理员。');
        return respond({accessToken:session.access_token,expiresIn:session.expires_in});
      }
      if(pathname.startsWith('/admin/')){
        await admin(request);
        if(pathname==='/admin/questions'||pathname.startsWith('/admin/questions/'))
          return respond(await adminQuestion(request,pathname,new URL(request.url).searchParams));
        if(pathname==='/admin/analytics'&&request.method==='GET'){
          const since=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(Date.now()-29*86400000));
          return respond(await api(`/rest/v1/page_views_daily?day=gte.${since}&select=day,page,views&order=day.desc,page.asc&limit=120`));
        }
        if(pathname==='/admin/tickets'&&request.method==='GET'){
          const page=Number(new URL(request.url).searchParams.get('page')||'0');if(!Number.isInteger(page)||page<0||page>10000)fail(400,'页码无效。');
          return respond(await api(`/rest/v1/feedback_tickets?upload_state=eq.ready&select=id,category,message,status,created_at&order=created_at.desc,id.desc&limit=50&offset=${page*50}`));
        }
        const id=pathname.match(/^\/admin\/tickets\/([^/]+)$/)?.[1];
        if(id&&request.method==='GET')return respond(await ticket(id,request,true));
        if(id&&request.method==='PATCH'){
          if(!UUID.test(id))fail(404,'找不到这条反馈。');
          const body=await jsonBody(request);if(!['待处理','处理中','已解决'].includes(body.status)||typeof body.reply!=='string'||body.reply.length>3000)fail(400,'请检查状态和回复文字。');
          const rows=await api(`/rest/v1/feedback_tickets?id=eq.${id}&upload_state=eq.ready`,{method:'PATCH',headers:{Prefer:'return=representation'},body:{status:body.status,reply:body.reply,updated_at:new Date().toISOString()}});
          if(!rows?.length)fail(404,'找不到这条反馈。');return respond({ok:true});
        }
      }
      const id=pathname.match(/^\/tickets\/([^/]+)$/)?.[1];
      if(id&&request.method==='GET')return respond(await ticket(id,request,false));
      fail(404,'接口不存在。');
    }catch(error){return respond({error:error.status?error.message:'反馈服务暂时不可用，内容已保留，请稍后重试。'},error.status||503);}
  };
}
