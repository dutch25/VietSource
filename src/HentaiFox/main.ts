import * as cheerio from 'cheerio';
import { HentaiFox as LegacyHentaiFox, HentaiFoxInfo } from './HentaiFox';
import { wrap08Extension } from '../compat08';

export const HentaiFox = wrap08Extension(
    HentaiFoxInfo,
    new LegacyHentaiFox(cheerio as any)
);