import { MiMi as LegacyMiMi, MiMiInfo } from './MiMi';
import { wrap08Extension } from '../compat08';

export const MiMi = wrap08Extension(
    MiMiInfo,
    new LegacyMiMi()
);