import * as cheerio from 'cheerio';
import { TruyenTranhPhapBi as LegacyTruyenTranhPhapBi, TruyenTranhPhapBiInfo } from './TruyenTranhPhapBi';
import { wrap08Extension } from '../compat08';

export const TruyenTranhPhapBi = wrap08Extension(
    TruyenTranhPhapBiInfo,
    new LegacyTruyenTranhPhapBi(cheerio as any)
);