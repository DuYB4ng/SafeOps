import { z } from 'zod';

export const resultNoteSchema = z.string().trim().min(1, 'Vui lòng nhập kết quả xử lý.');
