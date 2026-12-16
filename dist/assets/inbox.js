'use strict';
(() => {
  const cfg=window.PS_FEEDBACK;
  const live=location.origin==='https://xiaolan-kong.github.io'&&location.pathname.startsWith('/probably-stolen-tools/')&&
    cfg?.apiBase==='https://qeidtbijsdfbkcpwxmfa.supabase.co/functions/v1/feedback';
  const preview=cfg?.local&&location.protocol==='http:'&&['127.0.0.1','localhost'].includes(location.hostname)&&
    cfg.apiBase===location.origin+'/functions/v1/feedback';
  if(!(live||preview)||typeof feedbackRequest!=='function')return;
  const {data,esc,answers,answerLink,topics}=window.PSL;
  const categories=new Set([...data.articles.map(t=>t.group),'物品图鉴','其他机制','网站使用']);
  const token=()=>[...crypto.getRandomValues(new Uint8Array(32))].map(n=>n.toString(16).padStart(2,'0')).join('');
  const post=(path,payload)=>feedbackRequest('/questions'+path,{method:'POST',cache:'no-store',credentials:'omit',
    headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  function attach(root,inbox){
    const $=s=>inbox.querySelector(s);
    const submit=root.querySelector('#qa-form button[type=submit]'),only=root.querySelector('#qa-private-mode');
    const notice=root.querySelector('#qa-notice'),lookupButton=root.querySelector('[data-qa-receipt]');
    const mode=()=>{
      submit.textContent=only.checked?'查答案':'提问并查答案';
      notice.textContent=only.checked?'只查站内资料。本次问题不会提交。':
        '点击提问或按 Enter，网站后台会保存原问题、分类、游戏版本和匹配结果。请勿填写隐私信息。';
    };
    mode();only.addEventListener('change',mode);
    let pending=null,active=false;
    function lock(value){
      active=value;
      submit.disabled=lookupButton.disabled=value;
    }
    const close=()=>{
      inbox.replaceChildren();inbox.hidden=true;pending=null;lock(false);
    };
    const panel=(body,focus=false)=>{
      inbox.innerHTML=`<section class="ls-paper qa-private" aria-label="问题回执">
        ${body}<p role="status" id="qa-status"></p></section>`;
      inbox.hidden=false;
      if(focus){inbox.focus({preventScroll:true});inbox.scrollIntoView({block:'start'});}
    };
    const dismiss='<button class="qa-plain" data-qa-close type="button">关闭并清空回执</button>';
    const follow='<button type="button" id="qa-follow" class="ls-button">仍未解决，转人工</button>';
    function bindFollow(credentials,onDone){
      const button=$('#qa-follow');
      if(!button)return;
      button.onclick=async()=>{
        const info=$('#qa-status');
        button.disabled=true;info.textContent='正在提交人工核实请求…';
        try{
          const r=await post('/follow',credentials);
          if(!r.ok)throw Error('未确认转交，请重试。');
          if(button.isConnected)onDone();
        }catch(error){info.textContent=error.message;}
        finally{button.disabled=false;}
      };
    }
    function enableCopy(button,field,receipt){
      button.onclick=async()=>{
        const info=$('#qa-status');
        try{await navigator.clipboard.writeText(receipt);info.textContent='已复制，请保存在私人位置。';}
        catch{
          const details=field.closest('details');
          if(details)details.open=true;
          if(field.type==='password'){
            field.type='text';
            field.addEventListener('blur',()=>{field.type='password';},{once:true});
          }
          field.focus();field.select();info.textContent='请手动复制选中的完整回执。';
        }
      };
    }
    function showReceipt({id,token,matched,message}){
      const receipt=id+'.'+token;
      panel(`<div class="qa-actions"><strong role="status">${matched?'已收件 · 已匹配站内答案':'已收件 · 等待人工核实'}</strong>
        <button class="ls-button ls-primary" type="button" id="qa-copy">复制回执码</button>
        <button class="qa-plain" type="button" id="qa-view">查看进度</button>${matched?follow:''}</div>
        <p class="qa-submitted">原问题　${esc(message)}</p>
        <details><summary>离开前请保存回执，凭码查看原问题和回复</summary>
          <label for="qa-code">回执码仅供本人使用，请勿公开</label>
          <textarea readonly autocomplete="off" spellcheck="false" id="qa-code">${esc(receipt)}</textarea>
          ${dismiss}</details>`);
      enableCopy($('#qa-copy'),$('#qa-code'),receipt);
      $('#qa-view').onclick=()=>lookup(receipt);
      bindFollow({id,token},()=>lookup(receipt));
    }
    async function deliver(payload){
      lock(true);
      panel('<strong role="status">正在提交问题…</strong>',true);
      const owner=$('section');
      try{
        const ack=await post('',payload);
        if(!ack.ok)throw Error('请稍后重试。');
        if(!owner.isConnected)return;
        pending=null;
        showReceipt(payload);
      }catch(error){
        if(!owner.isConnected)return;
        panel(`<strong>未确认收件</strong><p>${esc(error.message)} 下面的站内查询结果仍可查看。</p>
          <p class="qa-submitted">原问题　${esc(payload.message)}</p>
          <div class="qa-actions"><button class="ls-button" id="qa-retry" type="button">用原编号重试</button>${dismiss}</div>`);
        $('#qa-retry').onclick=()=>deliver(payload);
      }finally{lock(false);}
    }
    function send(message,result){
      const matched=!['unknown','clarify','choice','branch'].includes(result.type);
      const group=[result.group,topics.get(result.topics?.[0])?.group,
        result.type==='item'?'物品图鉴':result.visitor?'人物剧情':null].find(g=>categories.has(g));
      // A lost response can follow a committed insert. Retry the identical request, including its receipt.
      if(!pending||pending.message!==message)pending={id:crypto.randomUUID(),token:token(),
        category:group||'待归类',message,build:data.build,matched};
      return deliver(pending);
    }
    function lookup(value=''){
      panel(`<div class="ls-back"><strong>凭回执查进度</strong>${dismiss}</div>
        <form id="qa-lookup" autocomplete="off">
          <label>回执码<input id="qa-key" type="password" minlength="101" maxlength="101" autocomplete="off" spellcheck="false" required></label>
          <button type="submit" class="ls-button ls-primary">查询进度</button>
        </form><div id="qa-history"></div>`,true);
      const keyInput=$('#qa-key'),form=$('#qa-lookup');
      keyInput.oninput=()=>{$('#qa-history').replaceChildren();$('#qa-status').textContent='';};
      form.onsubmit=async e=>{
        e.preventDefault();
        const info=$('#qa-status'),history=$('#qa-history'),key=keyInput.value.trim();
        history.replaceChildren();
        if(!/^[0-9a-f-]{36}\.[0-9a-f]{64}$/.test(key)){info.textContent='请粘贴完整回执码。';return;}
        form.inert=true;info.textContent='正在核对回执…';
        const [id,token]=key.split('.');
        try{
          const row=await post('/status',{id,token});
          if(!form.isConnected||keyInput.value.trim()!==key)return;
          history.innerHTML=`<button id="qa-copy" class="qa-plain" type="button">复制回执码</button><div class="ls-copy"><h3>原问题 · Build ${esc(row.build)}</h3><p>${esc(row.message)}</p></div>
            ${row.updates[0].state==='已匹配'?follow:''}
            ${row.updates.map((event,i)=>`<section class="ls-copy"><h3>${i?'历史':'当前'} · ${esc(event.state)}</h3>
            <small>${esc(event.category)} · 第 ${esc(event.rev)} 版 · ${esc(new Date(event.created).toLocaleString('zh-CN'))}</small>
            ${event.reply?`<p>${esc(event.reply)}</p>`:''}
            ${answers.has(event.article)?`<p>相关公开条目　${answerLink(event.article)}</p>`:''}</section>`).join('')}`;
          enableCopy($('#qa-copy'),keyInput,key);
          bindFollow({id,token},()=>form.requestSubmit());
          info.textContent='已更新。请保管好回执。';
        }catch(error){info.textContent=error.message;}
        finally{form.inert=false;}
      };
      if(value){keyInput.value=value;form.requestSubmit();}
      else keyInput.focus({preventScroll:true});
    }
    lookupButton.addEventListener('click',()=>lookup());
    root.addEventListener('click',e=>{
      if(e.target.closest('[data-qa-close]')){close();root.querySelector('#ask').focus();}
    });
    window.addEventListener('pagehide',()=>{close();root.querySelector('#ask').value='';});
    return {send,busy:()=>active};
  }
  window.PSInbox={attach};
})();
