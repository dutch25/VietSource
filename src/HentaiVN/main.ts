import * as cheerio from 'cheerio';
import { HentaiVN as LegacyHentaiVN, HentaiVNInfo } from './HentaiVN';
import { wrap08Extension } from '../compat08';

export const HentaiVN = wrap08Extension(
    HentaiVNInfo,
    new LegacyHentaiVN(cheerio as any)
);