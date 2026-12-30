import { ContentRating, SourceIntents, type ExtensionInfo } from '@paperback/types';

const info: ExtensionInfo = {
    version: '1.0.5',
    name: 'HoaPhungLieuNguyen',
    icon: 'icon.png',
    description: 'Extension đọc Hỏa Phụng Liêu Nguyên full HD, cập nhật liên tục từ hoaphunglieunguyen.com',
    contentRating: ContentRating.EVERYONE,
    developers: [{ name: 'Dutch25' }],
    language: 'vi',
    badges: [
        { label: 'Vietnamese', backgroundColor: '#1E40AF', textColor: '#ffffff' },
        { label: 'Manga', backgroundColor: '#15803d', textColor: '#ffffff' },
    ],
    capabilities: [
        SourceIntents.CHAPTER_PROVIDING,
        SourceIntents.DISCOVER_SECTION_PROVIDING,
        SourceIntents.SEARCH_RESULT_PROVIDING,
        SourceIntents.SETTINGS_FORM_PROVIDING,
    ],
};
export default info;
