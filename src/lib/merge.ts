import type { AppData } from '../types';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// Missing records are deletions. A concurrent delete and edit needs user input.
export function mergeData(base: AppData, local: AppData, cloud: AppData): AppData | null {
  const result = { ...local, settings: { ...local.settings } };
  for (const key of Object.keys(local.settings) as (keyof AppData['settings'])[]) {
    if (same(local.settings[key], base.settings[key])) Object.assign(result.settings, { [key]: cloud.settings[key] });
    else if (!same(cloud.settings[key], base.settings[key]) && !same(local.settings[key], cloud.settings[key])) return null;
  }
  for (const key of ['tasks','events','lists','tags','goals','focusSessions','trash','habits','dailyPicks'] as const) {
    const index = (d: AppData) => new Map((d[key] || []).map(row => [row.id, row] as const));
    const b = index(base), l = index(local), r = index(cloud);
    if ([base, local, cloud].some(d => (d[key]?.length || 0) !== index(d).size)) return null;
    const rows = [];
    for (const id of new Set([...l.keys(), ...r.keys()])) {
      const before = b.get(id), left = l.get(id), right = r.get(id);
      if (!same(left, right) && !same(before, left) && !same(before, right)) return null;
      const chosen = same(before, left) ? right : left;
      if (chosen) rows.push(chosen);
    }
    Object.assign(result, { [key]: rows });
  }
  if (result.tasks.some(t => !result.lists.some(l => l.id === t.listId) ||
      (t.goalId && !result.goals.some(g => g.id === t.goalId)))) return null;
  if (result.events.some(e => e.goalId && !result.goals.some(g => g.id === e.goalId)) ||
      result.goals.some(g => g.parentId && !result.goals.some(p => p.id === g.parentId))) return null;
  return result;
}
