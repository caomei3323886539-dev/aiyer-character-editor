import battle from '../../astral-portrait-team.js';

// The caller must load this snapshot from server-owned battle state.
// Only commands come from the player: no stats, seed or claimed outcome.
export function replayBountyState(snapshot, commands) {
  if (!Number.isInteger(snapshot.seed) || snapshot.seed < 1 || snapshot.seed > 0xffffffff) {
    throw new Error('BOUNTY_INVALID_SEED');
  }
  if (!Array.isArray(commands) || commands.length > 200) throw new Error('BOUNTY_INVALID_COMMANDS');
  let state = battle.create(snapshot.allies, snapshot.enemies, { seed: snapshot.seed });
  const advanceEnemies = () => {
    while (!state.result && battle.actor(state) === 'enemy') state = battle.step(state, 0);
  };
  advanceEnemies();
  for (const command of commands) {
    if (state.result) throw new Error('BOUNTY_COMMAND_AFTER_END');
    if (!command || !Number.isInteger(command.slot) || command.slot < -1 || command.slot > 3) {
      throw new Error('BOUNTY_INVALID_COMMAND');
    }
    if (command.target !== undefined) {
      if (!state.enemies.some(enemy => enemy.id === command.target && enemy.hp > 0)) {
        throw new Error('BOUNTY_INVALID_TARGET');
      }
      state = battle.selectTarget(state, command.target);
    }
    if (!battle.available(state, command.slot)) throw new Error('BOUNTY_SKILL_UNAVAILABLE');
    state = battle.step(state, command.slot);
    advanceEnemies();
  }
  return state;
}

export function replayBounty(snapshot, commands) {
  const state = replayBountyState(snapshot, commands);
  return { result: state.result, turns: state.turn };
}
