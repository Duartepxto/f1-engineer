import type { ComponentType } from 'react';
import type { WidgetType } from '../../shared/types';
import type { WidgetProps } from '../components/common';
import { WLaps, WDelta, WSession, WCompare, WCorners, WPace, WGaps } from './timing';
import { WTower, WDash, WMap, WStrategy, WRadio, WWeather } from './race';
import { WTyres, WTyreWear, WTyreTemp, WBrakeTemp, WEnergy, WFuel, WERSLap, WPU, WDamage, WTyreSets, WGForce, WTrace, WSlip, WAero } from './car';

export const WIDGETS: Record<WidgetType, ComponentType<WidgetProps>> = {
  tower: WTower, dash: WDash, delta: WDelta, map: WMap, laps: WLaps, tyres: WTyres, tyreWear: WTyreWear, tyreTemp: WTyreTemp,
  energy: WEnergy, fuel: WFuel, strategy: WStrategy, radio: WRadio, session: WSession, compare: WCompare, corners: WCorners,
  gaps: WGaps, pace: WPace, weather: WWeather, damage: WDamage, brakeTemp: WBrakeTemp, aero: WAero, ersLap: WERSLap,
  gforce: WGForce, pu: WPU, slip: WSlip, trace: WTrace, tyreSets: WTyreSets,
};
