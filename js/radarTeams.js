// Shared by the relay and the browser. Only match-start rosters define sides.
export const isTeamMode = type => type === 'tdm' || type === 'dom';
export const canTeamPing = (mode, team) => isTeamMode(mode?.type) && !mode.ffa &&
  !mode.over && typeof team === 'string' && team.length > 0;

export function pingTeams(cfg) {
  if (!isTeamMode(cfg?.mode) || !Array.isArray(cfg.roster)) return null;
  const teams = new Map();
  for (const row of cfg.roster) {
    if (!Number.isInteger(row?.c) || typeof row.t !== 'string' || !row.t || teams.has(row.c)) return null;
    teams.set(row.c, row.t);
  }
  return teams;
}

export function allowPing(teams, from, to, packet) {
  if (packet.k !== 'team') return true;
  const team = teams?.get(from);
  return !!team && team === teams.get(to) && from !== to && packet.botCid == null &&
    Array.isArray(packet.p) && packet.p.length === 3 && packet.p.every(Number.isFinite);
}
