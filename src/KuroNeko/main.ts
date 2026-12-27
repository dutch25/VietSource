import * as cheerio from 'cheerio';
import { KuroNeko as LegacyKuroNeko, KuroNekoInfo } from './KuroNeko';
import { wrap08Extension } from '../compat08';

export const KuroNeko = wrap08Extension(
    KuroNekoInfo,
    new LegacyKuroNeko(cheerio as any)
);