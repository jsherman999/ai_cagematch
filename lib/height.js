// Both height modes share one scale for the axis, ticks and points. An unknown
// score retains its floor position and gets a distinct marker in the renderer.
export function heightScale(people, mode) {
  const sim = mode === 'simcluster';
  const max = sim ? 100 : Math.max(1, ...people.map(p => p.count));
  const ticks = sim ? [0, 25, 50, 75, 100] : [...new Set([0, Math.round(max / 2), max])];
  const height = value => value / max * 1.6;
  return {
    title: sim ? 'SIMCLUSTER %' : 'POSTS',
    description: sim ? 'Simcluster score (0–100%)' : 'retrieved post count',
    ticks: ticks.map(value => ({ value, height: height(value) })),
    point: p => height(sim ? p.simcluster?.percent ?? 0 : p.count)
  };
}
