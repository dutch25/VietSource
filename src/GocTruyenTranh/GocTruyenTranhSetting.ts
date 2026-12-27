import {
    DUIButton,
    DUINavigationButton,
    SourceStateManager,
} from '@paperback/types/lib/compat/0.8';

export const DEFAULT_BASE_URL = 'https://goctruyentranhvui41.com';

export const getDomain = async (stateManager: SourceStateManager): Promise<string> => {
    const saved = await stateManager.retrieve('baseUrl') as string | undefined;
    const base = (saved ?? DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
    return `${base}/`;
};

export const domainSettings = (stateManager: SourceStateManager): DUINavigationButton => {
    return App.createDUINavigationButton({
        id: 'domain_settings',
        label: 'Cài đặt nguồn',
        form: App.createDUIForm({
            sections: async () => [
                App.createDUISection({
                    isHidden: false,
                    id: 'content',
                    rows: async () => [
                        App.createDUIInputField({
                            id: 'baseUrl',
                            label: 'URL cơ sở (Domain)',
                            value: App.createDUIBinding({
                                get: async () => (await getDomain(stateManager)).replace(/\/+$/, ''),
                                set: async (value: string) => {
                                    const trimmed = value.trim().replace(/\/+$/, '');
                                    await stateManager.store('baseUrl', trimmed || DEFAULT_BASE_URL);
                                },
                            }),
                        }),
                    ],
                }),
            ],
        }),
    });
};

export function resetSettings(stateManager: SourceStateManager): DUIButton {
    return App.createDUIButton({
        id: 'reset',
        label: 'Đặt lại mặc định',
        onTap: async () => {
            await stateManager.store('baseUrl', DEFAULT_BASE_URL);
        },
    });
}
