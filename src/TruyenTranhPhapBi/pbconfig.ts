import { ContentRating, SourceIntents, type ExtensionInfo } from '@paperback/types';

const info: ExtensionInfo = {
    version: '1.1.10',
    name: 'TruyenTranhPhapBi',
    icon: 'icon.png',
    description: 'Extension for truyentranhphapbi.blogspot.com',
    contentRating: ContentRating.EVERYONE,
    developers: [{ name: 'Dutch25' }],
    language: 'vi',
    badges: [
        { label: 'Vietnamese', backgroundColor: '#1E40AF', textColor: '#ffffff' },
        { label: 'Comics', backgroundColor: '#15803d', textColor: '#ffffff' },
    ],
    capabilities: [
        SourceIntents.CHAPTER_PROVIDING,
        SourceIntents.DISCOVER_SECTION_PROVIDING,
        SourceIntents.SEARCH_RESULT_PROVIDING,
    ],
};
export default info;
