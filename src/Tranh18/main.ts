import * as cheerio from 'cheerio';
import { Tranh18 as LegacyTranh18, Tranh18Info } from './Tranh18';
import { wrap08Extension } from '../compat08';

export const Tranh18 = wrap08Extension(
    Tranh18Info,
    new LegacyTranh18(cheerio as any)
);