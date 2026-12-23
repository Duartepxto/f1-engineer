import { MINI_COUNT, type LapState } from '../../shared/types';
import { miniBounds } from '../../shared/minis';
import type { LapDataEntry } from '../udp/packets';

type Colors = LapState['miniSectors'];
type Sample = { lap: number; distance: number; ms: number; invalid: boolean; crossings: number[] };

export class Splits {
  private cars = new Map<number, Sample>();
  private bounds: number[] = [];
  private boundsKey = '';
  private rivals = Array<number>(MINI_COUNT).fill(Infinity);
  personal = Array<number>(MINI_COUNT).fill(Infinity);
  current: Colors = Array(MINI_COUNT).fill(null);
  previous: Colors = Array(MINI_COUNT).fill(null);
  previousLap = 0;
  times: (number | null)[] = [];

  private colors(times: number[], valid: boolean): Colors {
    return times.slice(0, MINI_COUNT).map((start, i) => {
      const ms = times[i + 1] - start;
      if (!(ms > 0)) return null;
      if (!valid) return 'invalid';
      if (ms < this.personal[i] && Number.isFinite(this.rivals[i]) && ms < this.rivals[i]) return 'purple';
      if (!Number.isFinite(this.personal[i])) return 'baseline';
      return ms <= this.personal[i] ? 'green' : 'yellow';
    });
  }

  update(all: LapDataEntry[], player: number, length: number, s2 = 0, s3 = 0) {
    const key = `${length}/${s2}/${s3}`;
    if (key !== this.boundsKey) { this.boundsKey = key; this.bounds = miniBounds(length, s2, s3); }
    const bounds = this.bounds;
    const step = Math.min(...bounds.slice(1).map((b, i) => b - bounds[i]));
    const indexOf = (d: number) => {
      let i = MINI_COUNT - 1;
      while (i > 0 && d < bounds[i]) i--;
      return i;
    };
    all.forEach((car, idx) => {
      if (car.resultStatus < 2 || !car.currentLapNum) return;
      const lap = car.currentLapNum;
      const distance = car.lapDistance;
      const ms = car.currentLapTimeInMS;
      const invalid = !!car.currentLapInvalid || !!car.pitStatus;
      let prev = this.cars.get(idx);
      if (prev && lap === prev.lap + 1 && car.lastLapTimeInMS > 0) {
        const times = prev.crossings;
        if (prev.distance >= length - step) times[MINI_COUNT] = car.lastLapTimeInMS;
        if (idx === player) {
          this.previous = this.colors(times, !prev.invalid);
          this.previousLap = prev.lap;
          this.times = times.slice(0, MINI_COUNT).map((start, i) => {
            const ms = times[i + 1] - start;
            return ms > 0 ? ms : null;
          });
        }
        const best = idx === player ? this.personal : this.rivals;
        if (!prev.invalid) for (let i = 0; i < MINI_COUNT; i++) {
          const duration = times[i+1] - times[i];
          if (duration > 0) best[i] = Math.min(best[i], duration);
        }
      }
      if (!prev || prev.lap !== lap) {
        const crossings = Array<number>(MINI_COUNT + 1).fill(NaN);
        if (distance <= 100) crossings[0] = 0;
        prev = { lap, distance, ms, invalid, crossings };
        this.cars.set(idx, prev);
      }
      const times = prev.crossings;
      if (ms < prev.ms && distance < 100) times[0] = 0;
      const sector = indexOf(distance);
      if (ms < prev.ms || distance < prev.distance - 10) times.fill(NaN, sector + 1);
      if (distance - prev.distance >= step) times[sector] = NaN;
      if (distance > prev.distance && distance - prev.distance < step && ms > prev.ms) {
        const boundary = bounds[sector];
        if (sector && prev.distance < boundary) {
          times[sector] = Math.round(prev.ms + (ms - prev.ms) * (boundary - prev.distance) / (distance - prev.distance));
        }
      }
      prev.distance = distance;
      prev.invalid = invalid || (ms >= prev.ms && prev.invalid);
      prev.ms = ms;
    });
    const me = this.cars.get(player);
    if (!me) return;
    this.current = this.colors(me.crossings, !me.invalid);
    if (me.distance >= 0 && me.distance < length) this.current[indexOf(me.distance)] = 'current';
  }
}
