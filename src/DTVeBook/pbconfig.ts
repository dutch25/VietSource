import { ContentRating, SourceIntents, type ExtensionInfo } from '@paperback/types';

const info: ExtensionInfo = {
    version: '1.0.11',
    name: 'DTVeBook',
    icon: 'icon.png',
    description: 'Kho sách & tiểu thuyết dịch tiếng Việt từ dtv-ebook.com.vn (giải nén EPUB sang HTML)',
    contentRating: ContentRating.MATURE,
    developers: [{ name: 'Dutch25' }],
    language: 'vi',
    badges: [
        { label: 'Novel', backgroundColor: '#15803d', textColor: '#ffffff' },
        { label: 'EPUB->HTML', backgroundColor: '#1E40AF', textColor: '#ffffff' },
    ],
    capabilities: [
        SourceIntents.CHAPTER_PROVIDING,
        SourceIntents.DISCOVER_SECTION_PROVIDING,
        SourceIntents.SEARCH_RESULT_PROVIDING,
        SourceIntents.CLOUDFLARE_BYPASS_PROVIDING,
    ],
};
export default info;
