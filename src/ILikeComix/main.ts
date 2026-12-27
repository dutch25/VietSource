import * as cheerio from 'cheerio';
import { ILikeComix as LegacyILikeComix, ILikeComixInfo } from './ILikeComix';
import { wrap08Extension } from '../compat08';

export const ILikeComix = wrap08Extension(
    ILikeComixInfo,
    new LegacyILikeComix(cheerio as any)
);