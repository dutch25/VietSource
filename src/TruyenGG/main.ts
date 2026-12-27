import * as cheerio from 'cheerio';
import { TruyenGG as LegacyTruyenGG, TruyenGGInfo } from './TruyenGG';
import { wrap08Extension } from '../compat08';

export const TruyenGG = wrap08Extension(
    TruyenGGInfo,
    new LegacyTruyenGG(cheerio as any)
);