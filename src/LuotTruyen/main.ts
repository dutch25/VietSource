import * as cheerio from 'cheerio';
import { LuotTruyen as LegacyLuotTruyen, LuotTruyenInfo } from './LuotTruyen';
import { wrap08Extension } from '../compat08';

export const LuotTruyen = wrap08Extension(
    LuotTruyenInfo,
    new LegacyLuotTruyen(cheerio as any)
);