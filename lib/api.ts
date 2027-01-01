import type { RosterDoc, TemplateDoc } from './roster';

export type Service = { id: number; name: string };
export type Me = {
  csrf: string;
  needsSetup: boolean;
  ai: boolean;
  user: { id: number; name: string; login: string; role: 'super' | 'admin' } | null;
  services: Service[];
};
export type Roster = { id: number; serviceId: number; version: number; updatedBy: string; updatedAt: number; doc: RosterDoc; people?: string[] };
export type Template = { id: number; name: string; isDefault: boolean; version: number; doc: TemplateDoc };
export type Team = {
  services: (Service & { rosters: number })[];
  users: { id: number; name: string; login: string; role: 'super' | 'admin'; services: number[] }[];
};

let csrf = '';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/${path}`, {
      method,
      credentials: 'same-origin',
      headers: { 'X-CSRF': csrf, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'No connection. Check your internet and try again.');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) throw new ApiError(response.status, data?.error ?? 'The server sent something unexpected.');
  if (typeof data.csrf === 'string') csrf = data.csrf;
  return data as T;
}

export const message = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong.');
