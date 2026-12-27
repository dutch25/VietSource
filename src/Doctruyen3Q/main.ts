import * as cheerio from 'cheerio';
import { Doctruyen3Q as LegacyDoctruyen3Q, Doctruyen3QInfo } from './Doctruyen3Q';
import { wrap08Extension } from '../compat08';

export const Doctruyen3Q = wrap08Extension(
    Doctruyen3QInfo,
    new LegacyDoctruyen3Q(cheerio as any)
);
