import * as cheerio from 'cheerio';
import { VietManhwa as LegacyVietManhwa, VietManhwaInfo } from './VietManhwa';
import { wrap08Extension } from '../compat08';

export const VietManhwa = wrap08Extension(
    VietManhwaInfo,
    new LegacyVietManhwa(cheerio as any)
);