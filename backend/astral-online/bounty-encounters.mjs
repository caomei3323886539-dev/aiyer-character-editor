import hunt from '../../astral-hunt-progress.js';
import elements from '../../astral-portrait-elements.js';
import { replayBounty } from './bounty-replay.mjs';

const stages = ['01-01', '01-02', '01-03'];
const attack = (name, percent, cost, cooldown) => ({
  name, enabled: true, cost, cooldown, minAction: 1,
  effects: [{ type: 'damage', stat: 'attack', percent, element: 'innate' }]
});

// The tier comes from the persisted challenge, never from the submitted replay.
export function bountyEncounter(tier) {
  const stage = Number.isInteger(tier) && hunt.find(stages[tier - 1]);
  if (!stage) throw new Error('BOUNTY_INVALID_TIER');
  return stage.enemies.map(enemy => ({
    name: enemy.name,
    base: { ...enemy.base },
    boss: enemy.boss,
    enemyAI: !stage.training,
    elemental: elements.encounter(enemy.element, enemy.resistance),
    config: stage.training ? null : {
      regen: 10,
      skills: [
        attack('晶刃冲击', 100, 0, 0),
        attack('冰晶突袭', 170, 20, 2),
        { enabled: false, issues: ['未配置'] },
        attack('星轨崩鸣', 250, 40, 3)
      ]
    }
  }));
}

export function replayRegisteredBounty({ tier, allies, seed }, commands) {
  return replayBounty({ allies, seed, enemies: bountyEncounter(tier) }, commands);
}
