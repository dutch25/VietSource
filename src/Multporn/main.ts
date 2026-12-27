import * as cheerio from 'cheerio';
import { Multporn as LegacyMultporn, MultpornInfo } from './Multporn';
import { wrap08Extension } from '../compat08';

export const Multporn = wrap08Extension(
    MultpornInfo,
    new LegacyMultporn(cheerio as any)
);