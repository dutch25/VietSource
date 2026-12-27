import * as cheerio from 'cheerio';
import { VinaHentai as LegacyVinaHentai, VinaHentaiInfo } from './VinaHentai';
import { wrap08Extension } from '../compat08';

export const VinaHentai = wrap08Extension(
    VinaHentaiInfo,
    new LegacyVinaHentai(cheerio as any)
);