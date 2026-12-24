import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const get=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const surfaces={
 'android-four-chrome.css':['system-header','currency-holder','small-button'],
 'android-lobby-orbit.css':['nav-rail'],
 'android-backpack.css':['item-slot','tab-selected','button-primary','dialog-panel'],
 'android-weapon-roster.css':['item-slot','tab-selected','content-panel'],
 'android-contract-box.css':['content-panel','dialog-panel','tab-selected','button-primary'],
 'android-character-selector.css':['dialog-panel','item-slot','button-primary'],
 'character-player.css':['content-panel','system-header','button-primary','button-disabled','tab-selected'],
 'character-glass.css':['nav-rail','content-panel','button-primary'],
 'roster-glass.css':['content-panel','button-secondary'],
 'astral-character-atlas.css':['button-secondary','tab-selected'],
 'android-terminal.css':['content-panel','button-secondary','button-disabled','tab-selected'],
 'android-world.css':['content-panel','tab-selected'],
 'android-account-profile.css':['system-header','dialog-panel','button-secondary','small-button'],
 'android-account-qa.css':['dialog-panel','system-header','button-primary'],
 'android-entry.css':['dialog-panel','button-primary'],
 'android-title-menu.css':['dialog-panel','system-header','button-primary'],
 'android-title-news-update.css':['dialog-panel','tab-selected','button-primary'],
 'android-settings.css':['dialog-panel','progress-full','close-button'],
 'android-mailbox.css':['system-header','button-primary','tab-selected'],
 'android-wallet.css':['dialog-panel','content-panel','button-primary'],
 'astral-recruit.css':['nav-rail','progress-empty','progress-full','button-primary'],
 'android-hunt-stages.css':['content-panel','button-secondary','button-primary'],
 'android-hunt-intel.css':['content-panel','tab-selected'],
 'android-hunt-team.css':['content-panel','system-header','button-secondary'],
 'android-hunt-sortie.css':['content-panel','button-primary','button-disabled'],
 'android-portrait-battle.css':['button-secondary'],
 'android-battle-cinematic.css':['button-secondary']
};
for(const [file,roles] of Object.entries(surfaces)) test(file+' uses common master art tokens',()=>{
 const s=get(file);
 for(const token of roles)assert.ok(s.includes('var(--aum-'+token+')'),file+': '+token);
});
test('published character/recruitment art, battle roles, and common back/home keys are not redrawn',()=>{
 const css=get('android-four-chrome.css')+get('android-back-button.css');
 assert.match(css,/assets\/shared-ui\/universal-back\.png/);
 assert.match(css,/assets\/suntrack-profile\/home\.png/);
 const roster=get('roster-glass.css');
 for(const asset of ['card/frame.png','card/locked.png','card/selected.png'])assert.ok(roster.includes(asset));
 const battle=get('android-hunt-sortie.css');
 assert.ok(battle.includes('hunt-ally-card.png')&&battle.includes('hunt-enemy-card.png'));
 const recruit=get('astral-recruit.html');
 assert.match(recruit,/slaytia\.webp/);assert.match(recruit,/felicia\.webp/);
 assert.ok(get('astral-recruit.html').includes('envelope-double.png'));
});
