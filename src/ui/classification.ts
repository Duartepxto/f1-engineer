import type { CarRow } from '../shared/types';

const states = {
  run: ['', 'Em pista'], in: ['IN', 'Volta de entrada'], out: ['OUT', 'Volta de saída'],
  garage: ['GAR', 'Na garagem'], fin: ['FIN', 'Terminou'], dnf: ['DNF', 'Não terminou'],
  dsq: ['DSQ', 'Desqualificado'], nc: ['NC', 'Não classificado'], ret: ['RET', 'Retirado'],
};

export function driverState(car: CarRow) {
  const [code, label] = states[car.status];
  if (car.pit) return { code: car.pit, label: car.pit === 'BOX' ? 'Na box' : 'Via das boxes' };
  return { code, label };
}
