/* U Terminal's data view is intentionally read only: no selection writes to the archive store. */
(() => {
  'use strict';
  const ART = 'assets/data-management-v1/';
  const FILTERS = [['all','全部'],['general','通用档案'],['companion','伴生器档案']];
  const PAGE_SIZE = 3;
  const typeOf = record => record.characterType === 'companion' ? 'companion' : 'general';
  const labelOf = type => type === 'companion' ? '伴生器档案' : '通用档案';
  const textValue = value => typeof value === 'string' ? value.trim() : '';
  const nameOf = record => (typeOf(record) === 'companion' && textValue(record.companionProfile472?.name)) || textValue(record.name) || '未命名角色';
  const number = n => String(n).padStart(2, '0');
  function add(parent, tag, className, value) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (value != null) element.textContent = value;
    parent.append(element);
    return element;
  }
  function button(parent, className, text, action, accessibleName) {
    const result = add(parent, 'button', className, text);
    result.type = 'button';
    if (accessibleName) result.setAttribute('aria-label', accessibleName);
    result.addEventListener('click', action);
    return result;
  }
  function art(parent, path) {
    const image = add(parent, 'img');
    image.alt = '';
    image.draggable = false;
    image.src = path;
    return image;
  }
  function badge(parent, type) {
    return add(parent, 'span', 'adm-tag adm-' + type, labelOf(type));
  }

  function mount(root, {read, leave, home=leave}) {
    root.classList.add('adm-workspace');
    root.replaceChildren();
    const stage = add(root, 'section', 'adm-stage');
    stage.setAttribute('aria-label', '数据管理');
    const header = add(stage, 'header', 'adm-head');
    button(header, 'adm-back astral-back-button', null, leave, '返回');
    const heading = add(header, 'div', 'adm-heading');
    add(heading, 'h1', null, '数据管理');

    window.AstralFourChrome?.enhance(header,home);

    const tools=add(stage,'div','adm-tools');
    const tabs=add(tools,'div','adm-tabs');
    const backupGroup=add(tools,'div','adm-save-tools');
    add(backupGroup,'span','adm-local','本地存档　·　只读');
    const columns = add(stage, 'div', 'adm-columns');
    const listPanel = add(columns, 'section', 'adm-panel adm-list');
    const listTitle = add(listPanel, 'div', 'adm-title');
    add(listTitle, 'h2', null, '本地档案');
    const count = add(listTitle, 'span', 'adm-count');
    count.setAttribute('aria-live', 'polite');

    tabs.setAttribute('role', 'group');
    tabs.setAttribute('aria-label', '档案类型');
    const rows = add(listPanel, 'div', 'adm-rows');
    const listFooter = add(listPanel, 'div', 'adm-list-footer');

    const pager = add(listFooter, 'div', 'adm-pager');
    const previous = button(pager, null, '‹', () => showPage(page - 1, 'previous'), '上一页');
    const position = add(pager, 'span', 'adm-page');
    const next = button(pager, null, '›', () => showPage(page + 1, 'next'), '下一页');

    const detail = add(columns, 'section', 'adm-panel adm-detail');
    detail.setAttribute('aria-label', '档案摘要');
    const details = add(detail, 'div', 'adm-details');
    details.setAttribute('aria-live', 'polite');


    let archive, unreadable = false;
    try { archive = read(); }
    catch { archive = {list:[], active:''}; unreadable = true; }
    let filter = 'all', page = 0;
    let selected = archive.list.find(record => record.id === archive.active) || archive.list[0];
    const visibleRecords = () => filter === 'all' ? archive.list : archive.list.filter(record => typeOf(record) === filter);
    if (selected) page = Math.floor(archive.list.indexOf(selected) / PAGE_SIZE);
    const tabButtons = FILTERS.map(([key, title]) => [key, button(tabs, null, title, () => {
      filter = key;
      const visible = visibleRecords();
      const current = visible.indexOf(selected);
      selected = current >= 0 ? selected : visible[0];
      page = current >= 0 ? Math.floor(current / PAGE_SIZE) : 0;
      render();
    })]);

    for(const [key,control] of tabButtons){
      art(control,key==='all'?'assets/world-v1/category-all.png':ART+key+'.png');
    }
    let backingUp=false;
    const backup=button(backupGroup,'adm-backup','导出 JSON 备份',async()=>{
      if(!selected||backingUp)return;
      const record=selected;backingUp=true;backup.disabled=true;
      const report=message=>{if(selected===record){const status=details.querySelector('.adm-export-status');if(status)status.textContent=message}};
      try{
        const copy=structuredClone(record);
        await window.AstralPortraitVault.restore(copy);
        const text=JSON.stringify(copy,null,2);
        const filename=nameOf(record).replace(/[\\/:*?"<>|]/g,'_')+'.json';
        const native=window.AstralSaveBackup;
        if(native?.postMessage){
          const result=await new Promise((resolve,reject)=>{
            native.onmessage=({data})=>{native.onmessage=null;resolve(data)};
            try{native.postMessage(JSON.stringify({text,filename}))}catch(e){native.onmessage=null;reject(e)}
          });
          if(result==='error')throw Error('未能保存备份，请重试。');
          report(result==='ok'?'备份已保存。':'已取消保存，原存档未更改。');
        }else if(window.AstralDevice){
          throw Error('当前系统 WebView 不支持保存此备份。');
        }else{
          const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
          const link=document.createElement('a');link.href=url;link.download=filename;link.click();
          setTimeout(()=>URL.revokeObjectURL(url),30000);
          report('已请求下载备份，原存档未更改。');
        }

      }catch(e){report(e.message||'备份失败，请重试。')}
      finally{backingUp=false;backup.disabled=!selected}
    });
    function summary() {
      backup.disabled=backingUp||!selected;
      details.replaceChildren();
      const hero=add(details,'div','adm-visual');
      add(hero, 'div', 'adm-minor', '档案摘要');
      if (!selected) {
        add(hero, 'h2', null, unreadable ? '无法读取档案' : '暂无档案');
      } else {
        const name = add(hero, 'div', 'adm-charhead');
        add(name, 'h2', null, nameOf(selected)).title = nameOf(selected);
        add(name,'span','adm-tag','本地存档');
        const metadata = add(details, 'dl', 'adm-meta');
        for (const [field, value] of [['档案类型',labelOf(typeOf(selected))], ['档案编号', selected.id || '未记录'], ['存储位置','当前设备']]) {
          const row = add(metadata, 'div');
          add(row, 'dt', null, field);
          add(row, 'dd', field === '档案编号' ? 'adm-id' : null, value).title = value;
        }
      }
      const notice = add(details, 'p', 'adm-notice');
      art(notice,ART+'archive-core.png');
      add(notice, 'span', 'adm-export-status', unreadable ? '本地存档未被修改。' : '此页面仅查看档案，不会修改存档。');
    }
    function showPage(target, direction) {
      const visible = visibleRecords();
      if (target < 0 || target >= Math.ceil(visible.length / PAGE_SIZE)) return;
      page = target;
      selected = visible[page * PAGE_SIZE];
      render();
      const control = direction === 'next' ? next : previous;
      if (control.disabled) rows.querySelector('button')?.focus({preventScroll:true});
    }
    function render() {
      const visible = visibleRecords();
      const pages = Math.ceil(visible.length / PAGE_SIZE);
      count.replaceChildren();
      if (!unreadable) {
        add(count, 'b', null, number(visible.length));
        add(count, 'span', null, '份档案');
      }
      for (const [key, control] of tabButtons) control.setAttribute('aria-pressed', String(key === filter));
      rows.replaceChildren();
      const rowButtons = [];
      for (const record of visible.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)) {
        const type = typeOf(record), title = nameOf(record);
        const row = button(rows, 'adm-row', null, () => {
          selected = record;
          for (const [candidate, control] of rowButtons) control.setAttribute('aria-pressed', String(candidate === selected));
          summary();
        });
        rowButtons.push([record, row]);
        row.setAttribute('aria-pressed', String(record === selected));
        const icon=add(row,'span','adm-icon adm-'+type);
        const p=type==='companion'?record.companionProfile472:null;
        const avatar=[p?.avatar,record.avatar,p?.portrait,record.portrait].find(src=>
          typeof src==='string'&&/^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(src));
        const fallback=ART+type+'.png';
        const image=art(icon,avatar||fallback);
        if(avatar)image.onerror=()=>{image.onerror=null;image.src=fallback;};
        const identity = add(row, 'span', 'adm-identity');
        add(identity, 'strong', null, title).title = title;
        add(identity, 'small', 'adm-id', record.id || '未记录').title = record.id;
        badge(row, type);
        add(row, 'span', 'adm-chevron', '›').setAttribute('aria-hidden', 'true');
      }
      if (!visible.length) add(rows, 'p', 'adm-empty', unreadable ? '无法读取本地档案，请返回后重试。' : (filter === 'all' ? '当前设备还没有已保存的档案。' : '此分类暂无档案。'));
      previous.hidden = next.hidden = !pages;
      previous.disabled = page === 0;
      next.disabled = page + 1 >= pages;
      position.textContent = pages ? number(page + 1) + ' / ' + number(pages) : '';
      summary();
    }
    render();
  }
  window.AstralDataManagement = {mount};
})();
