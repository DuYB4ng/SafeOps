import { z } from 'zod';

const CODE_REGEX = /^[A-Z0-9_]{1,50}$/;

export const incidentTypeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập mã loại sự cố.')
    .max(50, 'Mã loại sự cố tối đa 50 ký tự.')
    .regex(CODE_REGEX, 'Mã chỉ gồm chữ in hoa A–Z, chữ số 0–9 và dấu gạch dưới (_).'),
  name: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập tên loại sự cố.')
    .max(100, 'Tên loại sự cố tối đa 100 ký tự.')
    .refine((val) => !val.includes('\u0000'), 'Tên không chứa ký tự không hợp lệ.'),
  description: z
    .string()
    .max(10000, 'Mô tả tối đa 10.000 ký tự.')
    .refine((val) => !val.includes('\u0000'), 'Mô tả không chứa ký tự không hợp lệ.'),
  displayOrder: z
    .number({ message: 'Thứ tự hiển thị phải là số nguyên không âm.' })
    .int('Thứ tự hiển thị phải là số nguyên.')
    .min(0, 'Thứ tự hiển thị không được nhỏ hơn 0.')
    .max(2147483647, 'Thứ tự hiển thị vượt quá giới hạn.'),
  suggestedUnitTypes: z
    .array(z.enum(['SECURITY', 'FIRE_FIGHTING', 'MEDICAL', 'TECHNICAL']))
    .max(4, 'Tối đa 4 nhóm lực lượng gợi ý.')
    .refine(
      (items) => new Set(items).size === items.length,
      'Danh sách nhóm lực lượng gợi ý không được trùng lặp.',
    ),
});

export type IncidentTypeFormValues = z.infer<typeof incidentTypeSchema>;
