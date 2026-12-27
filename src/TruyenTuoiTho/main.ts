import * as cheerio from 'cheerio';
import { TruyenTuoiTho as LegacyTruyenTuoiTho, TruyenTuoiThoInfo } from './TruyenTuoiTho';
import { wrap08Extension } from '../compat08';

export const TruyenTuoiTho = wrap08Extension(
    TruyenTuoiThoInfo,
    new LegacyTruyenTuoiTho(cheerio as any)
);