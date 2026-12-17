import test from 'node:test';
import assert from 'node:assert/strict';
import { replayBounty } from '../backend/astral-online/bounty-replay.mjs';

const unit = (hp, speed) => ({ base: { hp, speed, mp: 100, attack: 9999, defense: 0 } });
const snapshot = { seed: 123, allies: [unit(100, 110)], enemies: [unit(1, 90)] };

test('only a completed server replay yields an outcome', () => {
  assert.deepEqual(replayBounty(snapshot, []), { result: null, turns: 0 });
  assert.equal(replayBounty(snapshot, [{ slot: 0, target: 'enemy0' }]).result, 'win');
  const defeat = { ...snapshot, allies: [unit(1, 10)], enemies: [unit(100, 110)] };
  assert.equal(replayBounty(defeat, []).result, 'lose');
});

test('reject invalid actions or commands after victory', () => {
  assert.throws(() => replayBounty(snapshot, [{ slot: 4 }]), /INVALID_COMMAND/);
  assert.throws(() => replayBounty(snapshot, [{ slot: 0, target: 'enemy9' }]), /INVALID_TARGET/);
  assert.throws(() => replayBounty(snapshot, [{ slot: 0 }, { slot: 0 }]), /COMMAND_AFTER_END/);
});

test('bounty tiers reuse the exact enemy stats from each corresponding hunt', async () => {
  const { bountyEncounter } = await import('../backend/astral-online/bounty-encounters.mjs');
  const { default: hunt } = await import('../astral-hunt-progress.js');
  for (const [index, stage] of hunt.STAGES.entries()) {
    const encounter = bountyEncounter(index + 1);
    assert.deepEqual(encounter.map(enemy => enemy.base), stage.enemies.map(enemy => enemy.base));
    assert.deepEqual(encounter.map(enemy => enemy.name), stage.enemies.map(enemy => enemy.name));
    assert.ok(encounter.every(enemy => enemy.enemyAI === !stage.training));
  }
  assert.throws(() => bountyEncounter(4), /INVALID_TIER/);
});
