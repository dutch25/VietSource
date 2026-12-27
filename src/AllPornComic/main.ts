import * as cheerio from 'cheerio';
import { AllPornComic as LegacyAllPornComic, AllPornComicInfo } from './AllPornComic';
import { wrap08Extension } from '../compat08';

export const AllPornComic = wrap08Extension(
    AllPornComicInfo,
    new LegacyAllPornComic(cheerio as any)
);