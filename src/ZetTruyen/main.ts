import * as cheerio from 'cheerio';
import { ZetTruyen as LegacyZetTruyen, ZetTruyenInfo } from './ZetTruyen';
import { wrap08Extension } from '../compat08';

export const ZetTruyen = wrap08Extension(
    ZetTruyenInfo,
    new LegacyZetTruyen(cheerio as any)
);