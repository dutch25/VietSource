import * as cheerio from 'cheerio';
import { HentaiFoxTop as LegacyHentaiFoxTop, HentaiFoxTopInfo } from './HentaiFoxTop';
import { wrap08Extension } from '../compat08';

export const HentaiFoxTop = wrap08Extension(
    HentaiFoxTopInfo,
    new LegacyHentaiFoxTop(cheerio as any)
);