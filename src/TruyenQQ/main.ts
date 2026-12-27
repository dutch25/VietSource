import * as cheerio from 'cheerio';
import { TruyenQQ as LegacyTruyenQQ, TruyenQQInfo } from './TruyenQQ';
import { wrap08Extension } from '../compat08';

export const TruyenQQ = wrap08Extension(
    TruyenQQInfo,
    new LegacyTruyenQQ(cheerio as any)
);