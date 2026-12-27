import * as cheerio from 'cheerio';
import { TopTruyen as LegacyTopTruyen, TopTruyenInfo } from './TopTruyen';
import { wrap08Extension } from '../compat08';

export const TopTruyen = wrap08Extension(
    TopTruyenInfo,
    new LegacyTopTruyen(cheerio as any)
);