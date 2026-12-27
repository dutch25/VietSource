import * as cheerio from 'cheerio';
import { HoaPhungLieuNguyen as LegacyHoaPhungLieuNguyen, HoaPhungLieuNguyenInfo } from './HoaPhungLieuNguyen';
import { wrap08Extension } from '../compat08';

export const HoaPhungLieuNguyen = wrap08Extension(
    HoaPhungLieuNguyenInfo,
    new LegacyHoaPhungLieuNguyen(cheerio as any)
);