import * as cheerio from 'cheerio';
import { BatCave as LegacyBatCave, BatCaveInfo } from './BatCave';
import { wrap08Extension } from '../compat08';

export const BatCave = wrap08Extension(
    BatCaveInfo,
    new LegacyBatCave(cheerio as any)
);