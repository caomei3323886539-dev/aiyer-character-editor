(()=>{'use strict';
function parse(raw){
  if(raw&&typeof raw==='object')return raw;
  try{return JSON.parse(String(raw||'{}'))}catch{return null}
}
function reply(id,ok){
  try{window.AstralUpdater?.nativeConfirmResult(Number(id)||0,!!ok)}catch{}
}
function show(raw){
  const opts=parse(raw);
  if(!opts||!window.AstralMessage)return false;
  const payload={title:opts.title||'星界档案',ok:opts.ok||'确定'};
  const task=opts.notice
    ? window.AstralMessage.notice(opts.message||'',payload)
    : window.AstralMessage.confirm(opts.message||'',payload);
  Promise.resolve(task).then(ok=>reply(opts.id,ok===true),()=>reply(opts.id,false));
  return true;
}
window.AstralNativeConfirm=Object.freeze({show});
})();
