import * as cheerio from 'cheerio';
import { BaoTangTruyen as LegacyBaoTangTruyen, BaoTangTruyenInfo } from './BaoTangTruyen';
import { wrap08Extension } from '../compat08';

export const BaoTangTruyen = wrap08Extension(
    BaoTangTruyenInfo,
    new LegacyBaoTangTruyen(cheerio as any)
);
