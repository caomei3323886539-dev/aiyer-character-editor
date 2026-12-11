(()=>{'use strict';
const icons={character:'assets/navigation/character.png',backpack:'assets/navigation/backpack.png',weapon:'assets/navigation/weapon.png',contract:'assets/navigation/contract.png',recruit:'assets/recruitment/invitation.png'};
function image(src){const i=document.createElement('img');i.src=src;i.alt='';i.draggable=false;return i}
function title(el,system){if(!el||!icons[system])return;el.classList.add('asu-title');el.prepend(image(icons[system]));return el}
function home(head,action){const b=document.createElement('button');b.type='button';b.className='asu-home';b.setAttribute('aria-label','返回星辉大厅');b.append(image('assets/system-ui-v2/home.png'));b.onclick=action;head.append(b);return b}
window.AstralSystemUI=Object.freeze({title,home});
})();
