import * as cheerio from 'cheerio';
import { GocTruyenTranh as LegacyGocTruyenTranh, GocTruyenTranhInfo } from './GocTruyenTranh';
import { wrap08Extension } from '../compat08';

export const GocTruyenTranh = wrap08Extension(
    GocTruyenTranhInfo,
    new LegacyGocTruyenTranh(cheerio as any)
);