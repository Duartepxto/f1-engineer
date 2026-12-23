import { describe, expect, it } from 'vitest';
import { driverIdentity } from '../src/shared/f1';

const p = (name: string, raceNumber: number, teamId = 1) => ({ name, raceNumber, teamId });

describe('nomes dos pilotos', () => {
  it('mantém os nomes que o jogo envia', () => {
    expect(driverIdentity([p('Max Verstappen', 1)], 0, 5)).toEqual({ code: 'VER', name: 'Max Verstappen' });
    expect(driverIdentity([p('PlayerOne', 1)], 0, 5).code).toBe('PLA');
  });
  it('distingue pelo número quem esconde o nome online', () => {
    const list = [p('Player', 44), p('Player', 7), p('', 63), p('Player', 0)];
    expect([0, 1, 2, 3].map((i) => driverIdentity(list, i, 3).code)).toEqual(['#44', '#7', '#63', 'EU']);
  });
  it('usa o lugar na lista se o número faltar ou se repetir', () => {
    const list = [p('Player', 2), p('Player', 2), p('Player', 0)];
    expect([0, 1, 2].map((i) => driverIdentity(list, i, 9).code)).toEqual(['C1', 'C2', 'C3']);
  });
  it('não rebenta sem participantes', () => expect(driverIdentity([], 3, 0).code).toBe('---'));
});
