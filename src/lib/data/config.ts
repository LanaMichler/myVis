import { getFirstAppleMonth, getLatestYear } from './aggregate';
import { plays } from './loadData';

export const YEAR = getLatestYear(plays) || new Date().getFullYear();
export const SWITCH_MONTH = getFirstAppleMonth(plays, YEAR);
