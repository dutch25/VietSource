import * as cheerio from 'cheerio';
import { DragonBallWiki as LegacyDragonBallWiki, DragonBallWikiInfo } from './DragonBallWiki';
import { wrap08Extension } from '../compat08';

export const DragonBallWiki = wrap08Extension(
    DragonBallWikiInfo,
    new LegacyDragonBallWiki(cheerio as any)
);