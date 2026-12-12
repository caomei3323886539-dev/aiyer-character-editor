/* Read-only inventory view: existing archive records, never a separate item store. */
(() => {
  'use strict';
  const base='assets/backpack-v1/';
  const tabs=['全部','材料','消耗品','任务物品'];
  const tabIcons=['all','material','consumable','quest'];
  const aliases=new Map([['材料','材料'],['material','材料'],['materials','材料'],['消耗品','消耗品'],['consumable','消耗品'],['consumables','消耗品'],['任务道具','任务物品'],['任务物品','任务物品'],['quest','任务物品']]);
  const art={材料:'item-material',消耗品:'item-consumable',任务物品:'item-quest',全部:'item-general'};
  const tones={材料:'blue',消耗品:'violet',任务物品:'teal',全部:'blue'};
  const scalar=v=>typeof v==='string'||typeof v==='number'?String(v).trim():'';
  const record=v=>v!=null&&typeof v==='object'&&!Array.isArray(v);
  const imageSrc=v=>typeof v==='string'&&/^data:image\/(?:png|webp|jpeg|gif);base64,[a-z0-9+/=]+$/i.test(v)?v:'';
  function inventory(profile){
    const bag=profile?.backpack??profile?.inventory??profile?.resources??profile?.equipment?.inventory;
    const items=[];
    const add=(row,group='',key='')=>{
      if(!record(row)&&!scalar(row))return;
      if(!record(row))row=key?{name:key,qty:row}:{name:row};
      const category=scalar(row.category??row.type)||group;
      const label=scalar(row.name??row.title??row.label)||key;
      const qty=scalar(row.qty??row.quantity??row.count??row.amount);
      const note=scalar(row.note??row.description??row.use);
      if(!label&&!qty&&!note)return;
      items.push({name:label||'未命名物品',category:aliases.get(category)??category,tab:aliases.get(category)??'全部',qty,note,image:imageSrc(row.image??row.icon)});
    };
    const read=(data,group='')=>{
      if(Array.isArray(data)){data.forEach(row=>add(row,group));return;}
      if(!record(data))return;
      if('name' in data||'title' in data||'label' in data){add(data,group);return;}
      for(const [key,value] of Object.entries(data)){
        if(['currency','categories','items'].includes(key))continue;
        if(Array.isArray(value))value.forEach(row=>add(row,key));
        else if(record(value)&&aliases.has(key)&&!['name','title','label','qty','quantity','count','amount'].some(field=>field in value))read(value,key);
        else add(value,group,key);
      }
    };
    read(record(bag)?bag.categories??bag.items??bag:bag);
    return {items,currency:scalar(bag?.currency)};
  }
  function mount(root,{read,leave,preferred}){
    root.classList.add('abp-workspace');
    const {list,active}=read();
    const profiles=list.filter(record);
    let profile=profiles.find(c=>preferred!=null&&String(c.id)===String(preferred))??profiles.find(c=>active!=null&&String(c.id)===String(active))??profiles[0];
    let data={items:[],currency:''},tab='全部',selected=null,loading=true,failed=false,disposed=false;
    const node=(tag,cls,txt,parent)=>{const el=document.createElement(tag);el.className=cls;if(txt!=null)el.textContent=txt;parent?.append(el);return el;};
    const button=(cls,label,parent,click)=>{const el=node('button',cls,label,parent);el.type='button';el.onclick=click;return el;};
    const icon=(item,parent,cls)=>{
      const fallback=base+art[item.tab]+'.png',img=node('img',cls,null,parent);
      img.alt='';img.draggable=false;
      if(item.catalogOnly){img.onerror=()=>{img.hidden=true;img.parentElement?.setAttribute('data-image-error','资源缺失');};}else if(item.image)img.onerror=()=>{img.onerror=null;img.src=fallback;};
      img.src=item.image||fallback;
    };
    const stage=node('section','abp-stage',null,root);stage.setAttribute('aria-label','背包');
    const head=node('header','abp-head',null,stage);
    const back=button('abp-back astral-back-button',null,head,leave);back.setAttribute('aria-label','返回星辉大厅');
    node('h1','abp-title','背包',head);
    const currency=node('span','abp-currency',null,head);
    node('span','abp-catalog-status','材料图鉴 · 库存暂未接入',head);
    const body=node('div','abp-body',null,stage);
    const left=node('section','abp-panel abp-left',null,body);
    const filters=node('div','abp-tabs',null,left);filters.setAttribute('aria-label','物品分类');
    const grid=node('div','abp-grid',null,left);grid.setAttribute('aria-label','物品列表');
    const detail=node('section','abp-panel abp-detail',null,body);detail.setAttribute('aria-label','物品详情');
    const controls=tabs.map((label,i)=>{
      const control=button('abp-tab',null,filters,()=>{tab=label;render(true);});
      const img=node('img','abp-tab-icon',null,control);
      img.alt=''; img.draggable=false; img.src=base+'category-'+tabIcons[i]+'.png';
      node('span','abp-tab-label',label,control);
      return control;
    });
    function showDetail(){
      detail.replaceChildren();
      if(!selected){
        const empty=node('div','abp-empty',null,detail);
        icon({tab:'全部'},empty,'abp-empty-art');
        node('h2','',loading?'正在读取材料图鉴':failed?'材料资源读取失败':tab==='全部'||tab==='材料'?'暂无材料资料':'此分类暂无可展示资料',empty);
        return;
      }
      const hero=node('div','abp-hero',null,detail);icon(selected,hero,'abp-hero-icon');
      node('h2','abp-name',selected.name,detail);
      node('span','abp-type',selected.quality+' · '+selected.category,detail);
      const stock=node('div','abp-stock',null,detail);
      node('span','','持有数量',stock);node('strong','',selected.catalogOnly?'未同步':selected.qty||'未记录',stock);
      if(selected.kind==='reserved-cap')node('p','abp-reserved','等级扩展功能暂未开放；保留原始物品说明。',detail);
      node('p','abp-note',selected.note||'暂无用途说明',detail);
    }
    function select(item){
      selected=item;
      for(const el of grid.querySelectorAll('button'))el.setAttribute('aria-pressed',String(el.inventoryItem===item));
      showDetail();
    }
    function render(reset){
      currency.hidden=!data.currency;currency.textContent=data.currency?'货币 '+data.currency:'';
      controls.forEach((control,i)=>control.setAttribute('aria-pressed',String(tabs[i]===tab)));
      const visible=data.items.filter(i=>tab==='全部'||i.tab===tab);
      if(!visible.includes(selected))selected=visible[0]??null;
      grid.replaceChildren();
      for(const item of visible){
        const cell=button('abp-cell abp-'+(item.quality?.startsWith('紫')?'violet':item.quality?.startsWith('金')?'gold':item.quality?.startsWith('红')?'red':tones[item.tab]),null,grid,()=>select(item));
        cell.inventoryItem=item;cell.title=item.name;
        cell.setAttribute('aria-label',item.qty?item.name+'，数量 '+item.qty:item.name);
        icon(item,cell,'abp-cell-icon');
        if(item.qty)node('span','abp-qty',item.qty,cell);if(item.catalogOnly)node('span','abp-quality',item.quality,cell);
        node('span','abp-cell-caption',item.name,cell);
      }
      for(let i=visible.length;i<15;i++){const cell=node('div','abp-cell abp-slot-empty',null,grid);cell.setAttribute('aria-hidden','true');}
      if(reset)grid.scrollTop=0;
      select(selected);
    }
    render(true);
    window.AstralMaterials.load().then(rows=>{if(!stage.isConnected||disposed)return;loading=false;data={items:window.AstralMaterials.catalogItems(rows),currency:''};render(true);}).catch(()=>{if(!stage.isConnected||disposed)return;loading=false;failed=true;render(true);});
  }
  window.AstralBackpack=Object.freeze({mount,inventory});
})();
