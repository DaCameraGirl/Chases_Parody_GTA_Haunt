// Browser-native adaptations of Midnight Run and Getaway from the Godot game.
// The original Godot scripts are not loaded into the Three.js runtime.
export const RECOVERED_JOBS = Object.freeze([
  {
    id: 'midnight_run',
    title: 'Midnight Run',
    source: 'haunt-city-halloween-heat/data/missions.json',
    story: 'Rook needs a ward relay carried across the haunted block. No-Face is already out.',
    seconds: 150,
    reward: 500,
    steps: [
      { kind: 'reach', x: -2, z: -29, radius: 4, text: 'Collect the relay at Hex Market.' },
      { kind: 'reach', x: 33, z: -13, radius: 4, text: 'Deliver the relay to Hearse Garage.' },
      { kind: 'reach', x: -18, z: 38.3, radius: 4, text: 'Escape to the safehouse.' }
    ]
  },
  {
    id: 'getaway',
    title: 'Getaway',
    source: 'haunt-city-halloween-heat/data/missions.json',
    story: 'The carnival is hot. Take a car past its gate and bring the route back to Rook.',
    seconds: 180,
    reward: 650,
    steps: [
      { kind: 'drive', text: 'Get into any parked car.' },
      { kind: 'driveReach', x: 60, z: 34, radius: 8, text: 'Drive through the carnival gate.' },
      { kind: 'driveReach', x: 33, z: -13, radius: 6, text: 'Return to Hearse Garage without leaving the car.' }
    ]
  }
]);

export function createRecoveredJobs({ storage, onReward = () => {}, onChange = () => {} } = {}) {
  const key = 'chase-after-dark-recovered-jobs-v1';
  let saved = { completed: [], earnedCash: 0 };
  try {
    const parsed = JSON.parse(storage?.getItem(key) || 'null');
    if (parsed && Array.isArray(parsed.completed) && Number.isFinite(parsed.earnedCash)) {
      saved = { completed: [...new Set(parsed.completed.filter(id => RECOVERED_JOBS.some(job => job.id === id)))], earnedCash: Math.max(0, parsed.earnedCash) };
    }
  } catch { /* A corrupt save should not prevent gameplay. */ }
  let active = null;
  let status = 'idle';
  let lastFailure = null;
  const persist = () => { try { storage?.setItem(key, JSON.stringify(saved)); } catch { /* Private mode may block storage. */ } };
  const changed = () => onChange(snapshot());
  const snapshot = () => ({ status, activeId: active?.job.id || null, title: active?.job.title || null, step: active?.step || 0, objective: active?.job.steps[active.step]?.text || null, remaining: active ? Math.max(0, Math.ceil(active.remaining)) : null, completed: [...saved.completed], earnedCash: saved.earnedCash, lastFailure });
  function start(id) {
    const job = RECOVERED_JOBS.find(item => item.id === id);
    if (!job || status === 'active') return false;
    active = { job, step: 0, remaining: job.seconds };
    status = 'active'; lastFailure = null; changed();
    return true;
  }
  function fail(reason = 'time') {
    if (status !== 'active') return false;
    status = 'failed'; lastFailure = reason; changed();
    return true;
  }
  function retry() { return status === 'failed' && active ? start(active.job.id) : false; }
  function update(dt, player) {
    if (status !== 'active' || !player?.started) return;
    if (player.ended) { fail('caught'); return; }
    if (player.health <= 0 || player.fear >= 100) { fail('caught'); return; }
    active.remaining -= Math.max(0, Math.min(dt, 0.1));
    if (active.remaining <= 0) { fail('time'); return; }
    const step = active.job.steps[active.step];
    const close = step.x === undefined || Math.hypot(player.x - step.x, player.z - step.z) <= step.radius;
    const passed = step.kind === 'drive' ? player.driving : step.kind === 'driveReach' ? player.driving && close : close && !player.driving;
    if (!passed) return;
    active.step++;
    if (active.step < active.job.steps.length) { changed(); return; }
    const first = !saved.completed.includes(active.job.id);
    const reward = first ? active.job.reward : Math.floor(active.job.reward / 2);
    if (first) saved.completed.push(active.job.id);
    saved.earnedCash += reward;
    persist();
    status = 'complete';
    onReward({ job: active.job, reward, first });
    changed();
  }
  return { start, fail, retry, update, snapshot };
}
