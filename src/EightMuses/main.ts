import * as cheerio from 'cheerio';
import { EightMuses as LegacyEightMuses, EightMusesInfo } from './EightMuses';
import { wrap08Extension } from '../compat08';

export const EightMuses = wrap08Extension(
    EightMusesInfo,
    new LegacyEightMuses(cheerio as any)
);