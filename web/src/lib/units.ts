import type { AppConfig } from '../api';
import { useQuery } from './query';

/** The server sends temperatures in °F; show them in the household's unit (TEMP_UNIT). */
export function useTemp() {
  const { data: config } = useQuery<AppConfig>('/config');
  const unit = config?.tempUnit ?? 'F';
  return (f: number) => `${Math.round(unit === 'C' ? ((f - 32) * 5) / 9 : f)}°${unit}`;
}
