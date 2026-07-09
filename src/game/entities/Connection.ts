import type { Owner } from '../types';

let nextId = 1;

export interface Connection {
  id: number;
  fromBaseId: number;
  toBaseId: number;
  owner: Owner;
  enemyColorIndex: number;
  path: { x: number; y: number }[];
  sendTimer: number;
}

export function createConnection(params: {
  fromBaseId: number;
  toBaseId: number;
  owner: Owner;
  enemyColorIndex: number;
  path: { x: number; y: number }[];
}): Connection {
  return {
    id: nextId++,
    fromBaseId: params.fromBaseId,
    toBaseId: params.toBaseId,
    owner: params.owner,
    enemyColorIndex: params.enemyColorIndex,
    path: params.path,
    sendTimer: Math.random() * 0.5,
  };
}

export function connectionKey(fromId: number, toId: number): string {
  return `${fromId}->${toId}`;
}
