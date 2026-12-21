/* Presentation and navigation only. The Android updater owns all update actions. */
(() => {
  'use strict';
  const ART='assets/title-menu-v1/';
  function node(parent,tag,cls,text){
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text!=null)el.textContent=text;
    parent.append(el);return el;
  }
  function button(parent,cls,label,fn){
    const b=node(parent,'button',cls,label);
    b.type='button';b.onclick=fn;return b;
  }
  function img(parent,icon,cls){
    const im=node(parent,'img',cls);
    im.src=ART+icon+'.png';im.alt='';im.draggable=false;
    return im;
  }
  function mount(panel,{version,buildCode,run,details}){
    const label=typeof version==='string'&&/^\d+\.\d+\.\d+$/.test(version)?'v'+version:'—';
    const build=Number.isSafeInteger(buildCode)&&buildCode>0?' · 构建 '+buildCode:'';
    const head=node(panel,'header','atm-head');
    const group=node(head,'div');
    node(group,'div','atm-overline','ASTRAL ARCHIVE / MENU');
    const heading=node(group,'h1','atm-heading','标题菜单');heading.id='astralTitlePanelHeading';
    const close=button(head,'atm-close','×',()=>panel.close());
    close.setAttribute('aria-label','关闭菜单');
    const back=button(head,'atm-back astral-back-button',null,()=>show('main'));
    back.setAttribute('aria-label','返回标题菜单');
    const main=node(panel,'div','atm-content');
    const about=node(panel,'div','atm-content atm-about');
    const views={main,about};
    const titles={main:'标题菜单',about:'资源中心'};
    const actions=[];
    let current='main',from=null;
    function show(name,opener){
      if(opener)from=opener;
      const returning=name==='main'&&current!=='main';
      current=name;
      for(const [key,view] of Object.entries(views))view.hidden=key!==name;
      heading.textContent=titles[name];
      close.hidden=name!=='main';back.hidden=name==='main';
      views[name].scrollTop=0;
      if(returning)(from||close).focus({preventScroll:true});
      else if(name!=='main')back.focus({preventScroll:true});
    }
    function action(parent,cls,key,name,caption,icon){
      const b=button(parent,'atm-action '+cls,null,()=>run(key));
      b.dataset.action=key;
      img(b,icon,'atm-icon');
      const copy=node(b,'span','atm-copy');node(copy,'strong',null,name);
      node(cls==='atm-strip'?b:copy,'small',null,caption);
      node(b,'span','atm-arrow','›').setAttribute('aria-hidden','true');
      actions.push(b);return b;
    }
    action(main,'atm-primary','all','检查更新','客户端、资源与公告','scan');
    const footer=node(main,'footer','atm-footer');
    button(footer,'','资源中心 · 版本与存储　›',e=>show('about',e.currentTarget));
    node(main,'small','atm-build','客户端 '+label);
    node(about,'p','atm-detail-build','客户端 '+label+build);
    about.append(details);
    action(about,'atm-check','all','检查更新','客户端、资源与公告','scan');
    const maintenance=node(about,'details','atm-maintenance');
    node(maintenance,'summary',null,'维护工具');
    action(maintenance,'atm-strip','local','本地安装包更新','从设备选择 APK','package');
    const status=node(panel,'div','atm-running');
    status.hidden=true;
    node(status,'span','atm-running-text','正在处理资源');
    const cancel=button(status,'atm-stop','停止资源下载',()=>run('cancel'));
    show('main');
    return {
      resources(){show('about')},
      back(){if(current==='main')return false;show('main');return true;},
      running(active,canCancel,label){
        for(const a of actions)a.disabled=active;
        status.hidden=!active;
        cancel.hidden=!canCancel;
        const text=status.firstElementChild;
        if(text.textContent!==label)text.textContent=label;
      }
    };
  }
  window.AstralTitleMenu=Object.freeze({mount});
})();
