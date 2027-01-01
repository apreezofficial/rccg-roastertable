type Assignment = {
  team: string;
  role: string;
  name: string;
};

type Service = {
  title: string;
  startsAt: string;
  assignments: Assignment[];
};

export type RosterData = {
  serverTime: number;
  timezone: string;
  services: Service[];
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isAssignment(value: unknown): value is Assignment {
  return isObject(value) && typeof value.team === 'string'
    && typeof value.role === 'string' && typeof value.name === 'string';
}

function isService(value: unknown): value is Service {
  return isObject(value) && typeof value.title === 'string'
    && typeof value.startsAt === 'string' && Number.isFinite(Date.parse(value.startsAt))
    && Array.isArray(value.assignments) && value.assignments.every(isAssignment);
}

export function isRosterData(value: unknown): value is RosterData {
  return isObject(value) && typeof value.serverTime === 'number' && Number.isFinite(value.serverTime)
    && typeof value.timezone === 'string'
    && Array.isArray(value.services) && value.services.every(isService);
}
