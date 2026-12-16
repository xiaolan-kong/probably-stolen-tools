'use strict';
const adminEl=id=>document.getElementById(id),adminStatus=adminEl('admin-status');
let adminToken='',listPage=0,selectedTicket='',adminSession=0;
if(globalThis.PS_FEEDBACK?.local){
  const note=document.createElement('p');
  note.textContent='仅本机预览。请勿使用正式账号。使用 --admin 启动后，以 preview@local.invalid 和本机临时口令测试。';
  adminEl('admin-login').prepend(note);
}
function setAdminPvExclusion(expiresIn=0){
  try{
    const seconds=Number(expiresIn);
    if(Number.isFinite(seconds)&&seconds>0){localStorage.setItem('ps-tools-admin-pv-until',String(Date.now()+seconds*1000));adminEl('admin-pv-status').textContent='本浏览器在本次登录有效期内使用工具、阅读攻略不计入访问统计；退出或到期后恢复。';}
    else{localStorage.removeItem('ps-tools-admin-pv-until');adminEl('admin-pv-status').textContent='已恢复本浏览器的访问计数。';}
  }catch{adminEl('admin-pv-status').textContent='浏览器阻止了本地存储，无法排除自己的访问；工具仍可正常使用。';}
}
function logout(){
  adminSession++;setAdminPvExclusion();adminToken='';selectedTicket='';
  adminEl('admin-login').hidden=false;adminEl('admin-workspace').hidden=true;
  adminEl('ticket-list').replaceChildren();adminEl('ticket-detail').replaceChildren();
  adminEl('reply-form').hidden=true;adminEl('ticket-reply').value='';adminEl('admin-password').value='';
  adminEl('analytics-rows').replaceChildren();adminEl('analytics-status').textContent='';
  clearQuestions();
}
async function adminRequest(path,options={}){
  const session=adminSession;
  try{
    const result=await feedbackRequest('/admin'+path,{...options,headers:{Authorization:'Bearer '+adminToken,...options.headers}});
    if(session!==adminSession)throw Error();
    return result;
  }catch(error){
    if(session!==adminSession)throw Error('登录状态已变更。');
    if(error.status===401||error.status===403){logout();adminStatus.textContent='登录已失效，请重新登录。';}
    throw error;
  }
}
async function openTicket(id){
  selectedTicket=id;adminEl('reply-form').hidden=true;adminStatus.textContent='正在读取反馈…';
  try{const ticket=await adminRequest('/tickets/'+id);if(selectedTicket!==id)return;showFeedbackDetail(adminEl('ticket-detail'),ticket);adminEl('ticket-state').value=ticket.status;adminEl('ticket-reply').value=ticket.reply;adminEl('reply-form').hidden=false;adminStatus.textContent='';}
  catch(error){adminStatus.textContent=error.message;}
}
async function loadTickets(){
  adminStatus.textContent='正在读取…';
  try{const rows=await adminRequest('/tickets?page='+listPage);adminEl('ticket-list').replaceChildren();
    for(const row of rows){const button=document.createElement('button');button.className='ticket-row';const label=document.createElement('strong'),excerpt=document.createElement('span');label.textContent=`${row.status} · ${row.category}`;excerpt.textContent=row.message.slice(0,90);button.append(label,excerpt);button.addEventListener('click',()=>openTicket(row.id));adminEl('ticket-list').append(button);}
    adminEl('previous').disabled=listPage===0;adminEl('next').disabled=rows.length<50;adminStatus.textContent=rows.length?`第 ${listPage+1} 页 · ${rows.length} 条反馈`:'暂无反馈。';
  }catch(error){adminStatus.textContent=error.message;}
}
async function loadAnalytics(){
  const status=adminEl('analytics-status');status.textContent='正在读取访问统计…';
  try {
    const rows=await adminRequest('/analytics');
    const days=new Map();let total=0;
    for(const row of rows){const value=Number(row.views);total+=value;const counts=days.get(row.day)||{calculator:0,assembler:0,feedback:0,guides:0};counts[row.page]=value;days.set(row.day,counts);}
    adminEl('analytics-rows').replaceChildren();
    for(const [day,counts] of days){
      const tr=document.createElement('tr');
      for(const value of [day,counts.calculator+counts.assembler+counts.feedback+counts.guides,counts.calculator,counts.assembler,counts.feedback,counts.guides]){const td=document.createElement('td');td.textContent=typeof value==='number'?value.toLocaleString('zh-CN'):value;tr.append(td);}
      adminEl('analytics-rows').append(tr);
    }
    status.textContent=`近30天共 ${total.toLocaleString('zh-CN')} 次页面访问。${rows.length?'':'接入后开始统计。'}`;
  } catch(error){status.textContent=error.message;}
}
adminEl('admin-login').addEventListener('submit',async event=>{
  event.preventDefault();const form=event.currentTarget;form.inert=true;adminStatus.textContent='正在登录…';
  try{const result=await feedbackRequest('/admin/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:adminEl('admin-email').value,password:adminEl('admin-password').value})});adminToken=result.accessToken;setAdminPvExclusion(result.expiresIn);adminEl('admin-password').value='';form.hidden=true;adminEl('admin-workspace').hidden=false;listPage=0;await Promise.all([loadTickets(),loadAnalytics()]);}
  catch(error){adminStatus.textContent=error.message;}finally{form.inert=false;}
});
adminEl('reply-form').addEventListener('submit',async event=>{
  event.preventDefault();const form=event.currentTarget,id=selectedTicket;form.inert=true;
  try{await adminRequest('/tickets/'+id,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:adminEl('ticket-state').value,reply:adminEl('ticket-reply').value})});await loadTickets();if(selectedTicket===id)await openTicket(id);adminStatus.textContent='状态和回复已保存，玩家可以在查询页看到。';}
  catch(error){adminStatus.textContent=error.message;}finally{form.inert=false;}
});
adminEl('admin-logout').addEventListener('click',()=>{logout();adminStatus.textContent='已退出登录。';});
adminEl('reload-list').addEventListener('click',loadTickets);
adminEl('reload-analytics').addEventListener('click',loadAnalytics);
adminEl('previous').addEventListener('click',()=>{listPage=Math.max(0,listPage-1);loadTickets();});
adminEl('next').addEventListener('click',()=>{listPage++;loadTickets();});
if(!feedbackBase)adminStatus.textContent='反馈后台尚未完成配置。';

// Questions share authentication with feedback. Nothing is requested until the administrator opens this panel.
const clearQuestions=(()=>{
  const q=name=>adminEl('question-'+name);
  const transitions={
    '待核实':['待核实','研究中','待实测','已答复'],
    '已匹配':['研究中','待实测','已答复'],
    '研究中':['研究中','待实测','已答复'],
    '待实测':['待实测','研究中','已答复'],
    '已答复':['已修订','研究中','待实测'],
    '已修订':['已修订','研究中','待实测']
  };
  const filters={
    waiting:'待处理包括待核实、研究中和待实测。已匹配的问题单独列出。',
    matched:'已匹配本站问答，默认无需处理。如有遗漏，可转入人工跟进。',
    all:'包括已匹配、已答复和已修订的问题。'
  };
  let loaded=false,scope='waiting',page=0,sequence=0,current=null,dirty=false,preview=null;
  function tab(questions){
    adminEl('feedback-panel').hidden=questions;
    adminStatus.hidden=questions;
    q('panel').hidden=!questions;
    adminEl('admin-feedback').setAttribute('aria-pressed',String(!questions));
    adminEl('admin-questions').setAttribute('aria-pressed',String(questions));
  }
  function discard(){return !dirty||window.confirm('切换后会丢弃尚未提交的编辑。继续吗？');}
  function clearPreview(){
    preview=null;
    if(q('preview').open)q('preview').close();
    q('preview-id').textContent='';
    q('preview-content').replaceChildren();
    q('checked').checked=false;q('confirm').disabled=true;
  }
  function clearEditor(){
    sequence++;current=null;dirty=false;
    clearPreview();
    q('detail').replaceChildren();
    q('form').reset();q('form').hidden=q('article-wrap').hidden=true;
    q('state').replaceChildren();q('review').disabled=false;
    q('status').textContent=q('hint').textContent=q('error').textContent='';
    for(const button of q('list').children)button.removeAttribute('aria-current');
  }
  function clear(){
    if(!loaded)return;
    clearEditor();tab(false);
    loaded=false;scope='waiting';page=0;
    q('panel').inert=false;q('scope').value=scope;
    q('list').replaceChildren();q('count').textContent='';
  }
  function time(value){
    const date=new Date(value);
    return Number.isNaN(date.getTime())?'':date.toLocaleString('zh-CN',{hour12:false});
  }
  function line(container,tag,text){
    const el=document.createElement(tag);el.textContent=text;container.append(el);return el;
  }
  function content(container,record,internal){
    if(record.reply)line(container,'p',record.reply);
    if(record.article){
      const text=line(container,'p','关联问答 · ');
      if(/^[a-z0-9][a-z0-9_-]{0,95}$/.test(record.article)){
        const link=line(text,'a',record.article);
        link.href='questions.html?id='+encodeURIComponent(record.article);
        link.target='_blank';link.rel='noopener noreferrer';
      }else text.append(String(record.article));
    }
    if(internal&&record.evidence)line(container,'p','后台依据 · '+record.evidence).className='question-private';
  }
  async function list(target=0,filter=scope,notice=''){
    clearEditor();
    const request=sequence;
    page=target;scope=filter;
    q('scope').value=scope;q('scope-note').textContent=filters[scope];
    q('list').replaceChildren();
    q('count').textContent='正在读取问题…';
    q('previous').disabled=q('next').disabled=true;
    q('status').textContent=notice;
    try{
      const rows=await adminRequest('/questions?page='+page+'&scope='+scope);
      if(request!==sequence)return;
      for(const row of rows){
        const button=document.createElement('button');
        button.type='button';button.dataset.questionId=row.id;
        line(button,'strong',row.category+' · '+row.state);
        line(button,'span',time(row.updated)+' · '+row.id.slice(0,8));
        button.addEventListener('click',()=>{if(discard())open(row.id,button);});
        q('list').append(button);
      }
      q('previous').disabled=page===0;q('next').disabled=rows.length<50;
      q('count').textContent='第 '+(page+1)+' 页 · '+rows.length+' 条';
      if(!notice)q('status').textContent=rows.length?'选择一条问题，查看原文和处理记录。':'本页暂无问题。';
    }catch(error){if(request===sequence)q('count').textContent=error.message;}
  }
  async function open(id,button){
    clearEditor();
    const request=sequence;
    button.setAttribute('aria-current','true');
    q('status').textContent='正在读取问题…';
    try{
      const record=await adminRequest('/questions/'+encodeURIComponent(id));
      if(request!==sequence)return;
      const last=record.updates[0],states=transitions[last.state];
      if(!Array.isArray(states)||!Number.isSafeInteger(last.rev))throw Error('无法确认当前状态，请刷新列表。');
      current={id,rev:last.rev,button};
      const detail=q('detail');
      line(detail,'h3',last.category+' · '+last.state);
      line(detail,'p',record.message).className='question-message';
      line(detail,'p',time(record.created)+' · Build '+record.build).className='question-meta';
      line(detail,'p',id).className='question-meta';
      const logs=document.createElement('details');
      line(logs,'summary','处理记录 · '+record.updates.length);
      for(const update of record.updates){
        line(logs,'h4','第 '+update.rev+' 版 · '+update.state+' · '+update.category+' · '+time(update.created));
        content(logs,update,true);
      }
      logs.open=!!(last.reply||last.article);
      detail.append(logs);
      q('category').value=last.category;
      q('state').append(new Option('请选择状态',''),...states.map(s=>new Option(s,s)));
      fields();
      q('form').hidden=false;
      q('status').textContent='';
      if(!q('panel').hidden){
        q('editor').focus({preventScroll:true});
        q('editor').scrollIntoView({block:'start'});
      }
    }catch(error){if(request===sequence)q('status').textContent=error.message;}
  }
  function isAnswer(){return ['已答复','已修订'].includes(q('state').value);}
  function fields(){
    const final=isAnswer();
    q('article-wrap').hidden=q('article').disabled=!final;
    q('evidence').required=final;
    q('reply').required=final||q('state').value==='待实测';
    q('hint').textContent=final?'答复需要明确分类、回复和核验依据。':
      q('state').value==='待实测'?'请在回复中说明需要核对哪些游戏内条件。':'更新后，玩家可凭回执查看状态和本次回复。';
  }
  function body(){
    return {rev:current.rev,state:q('state').value,category:q('category').value,
      reply:q('reply').value.trim(),evidence:q('evidence').value.trim(),
      article:isAnswer()?q('article').value.trim():''};
  }
  function review(event){
    event.preventDefault();
    if(!current||q('review').disabled||q('panel').inert||q('panel').hidden)return;
    const update=body();
    if(isAnswer()&&update.category==='待归类'){q('error').textContent='请先选择具体分类。';q('category').focus();return;}
    if(!update.reply&&q('reply').required){q('error').textContent='请填写回复内容。';q('reply').focus();return;}
    if(isAnswer()&&!update.evidence){q('error').textContent='请填写仅后台可见的核验依据。';q('evidence').focus();return;}
    clearPreview();
    q('error').textContent='';
    const display=q('preview-content');
    q('preview-id').textContent='问题 '+current.id.slice(0,8)+' · '+q('detail').querySelector('.question-message').textContent.slice(0,90);
    line(display,'strong',update.category+' · '+update.state);
    content(display,update,false);
    if(!update.reply)line(display,'p','仅更新处理进度，未填写回复。');
    q('confirm').textContent=update.reply?'确认发送回复':'确认更新进度';
    preview={item:current,update};
    q('preview').showModal();
  }
  async function submit(){
    if(!preview||!q('preview').open||!q('checked').checked||q('panel').inert||q('panel').hidden)return;
    const {item,update}=preview;
    clearPreview();
    if(item!==current||JSON.stringify(update)!==JSON.stringify(body())){
      q('error').textContent='内容有变化，请重新预览。';return;
    }
    q('panel').inert=true;
    q('error').textContent='正在更新回执…';
    try{
      const result=await adminRequest('/questions/'+encodeURIComponent(item.id),{
        method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(update)
      });
      if(current!==item)return;
      if(!result?.ok)throw Error('未确认保存结果，请重新读取当前问题。');
      await list(page,scope,'问题 '+item.id.slice(0,8)+' 已更新为「'+update.state+'」，玩家可凭回执查看。');
    }catch(error){
      if(current!==item)return;
      q('error').textContent=error.message;
      if(error.status===409)q('review').disabled=true;
    }finally{q('panel').inert=false;}
  }
  adminEl('admin-feedback').addEventListener('click',()=>tab(false));
  adminEl('admin-questions').addEventListener('click',()=>{
    if(!adminToken)return;
    tab(true);
    if(!loaded){loaded=true;list();}
  });
  q('scope').addEventListener('change',()=>{if(discard())list(0,q('scope').value);else q('scope').value=scope;});
  q('previous').addEventListener('click',()=>{if(discard())list(page-1);});
  q('next').addEventListener('click',()=>{if(discard())list(page+1);});
  q('refresh').addEventListener('click',()=>{if(discard())list(page);});
  q('reload').addEventListener('click',()=>{if(current&&discard())open(current.id,current.button);});
  q('back').addEventListener('click',()=>{q('queue').focus();q('queue').scrollIntoView({block:'start'});});
  q('state').addEventListener('change',fields);
  q('form').addEventListener('input',()=>{dirty=true;});
  q('form').addEventListener('submit',review);
  q('checked').addEventListener('change',()=>{q('confirm').disabled=!q('checked').checked;});
  q('cancel').addEventListener('click',clearPreview);
  q('preview').addEventListener('cancel',clearPreview);
  q('confirm').addEventListener('click',submit);
  return clear;
})();
