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
  function mount(panel,{version,run,details}){
    const head=node(panel,'header','atm-head');
    const group=node(head,'div');
    node(group,'div','atm-overline','ASTRAL ARCHIVE / MENU');
    const heading=node(group,'h1','atm-heading','标题菜单');heading.id='astralTitlePanelHeading';
    const close=button(head,'atm-close','×',()=>panel.close());
    close.setAttribute('aria-label','关闭菜单');
    const back=button(head,'atm-back astral-back-button',null,()=>show('main'));
    back.setAttribute('aria-label','返回标题菜单');
    const main=node(panel,'div','atm-content');
    const tools=node(panel,'div','atm-content');
    const about=node(panel,'div','atm-content atm-about');
    const views={main,tools,about};
    const titles={main:'标题菜单',tools:'更多工具',about:'版本与存储'};
    const actions=[];
    let current='main',from=null;
    function show(name,opener){
      if(opener)from=opener;
      const returning=name==='main'&&current!=='main';
      current=name;
      for(const [key,view] of Object.entries(views))view.hidden=key!==name;
      heading.textContent=titles[name];
      close.hidden=name!=='main';back.hidden=name==='main';
      panel.scrollTop=0;
      if(returning)(from||close).focus({preventScroll:true});
      else if(name!=='main')back.focus({preventScroll:true});
    }
    function summary(parent,label,withVersion=true){
      const row=node(parent,'div','atm-summary');node(row,'span',null,label);
      if(withVersion)node(row,'b','atm-version','客户端 '+version);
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
    summary(main,'更新与本地工具');
    action(main,'atm-primary','all','检查全部更新','统一检查客户端、资源与公告','scan');
    node(main,'div','atm-section-label','单独检查');
    const tiles=node(main,'div','atm-twocol');
    action(tiles,'atm-tile','client','客户端更新','检查新版安装包','phone');
    action(tiles,'atm-tile','resource','资源更新','无需重装客户端','cube');
    node(main,'div','atm-section-label','离线安装');
    action(main,'atm-strip','local','本地安装包更新','从设备选择 APK','package');
    const footer=node(main,'footer','atm-footer');
    button(footer,'','版本与存储　›',e=>show('about',e.currentTarget));
    button(footer,'','更多工具　›',e=>show('tools',e.currentTarget));
    summary(tools,'不影响现有档案',false);
    const toolList=node(tools,'div','atm-list');
    action(toolList,'atm-strip','announcement','检查公告更新','刷新公告内容','bell');
    action(toolList,'atm-strip','share','分享当前安装包','分享本机已安装版本','package');
    action(toolList,'atm-strip','cache','清理临时内存缓存','不清除本地档案','tool');
    action(toolList,'atm-strip','badge','更新角标诊断','排查角标提示','info');
    summary(about,'版本与资源状态');
    about.append(details);
    const status=node(panel,'div','atm-running');
    status.hidden=true;
    node(status,'span','atm-running-text','正在处理资源');
    const cancel=button(status,'atm-stop','停止资源下载',()=>run('cancel'));
    show('main');
    return {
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
