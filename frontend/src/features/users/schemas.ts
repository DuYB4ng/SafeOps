import { z } from 'zod';
import type { UserRole } from '@/types/enums';

export const USER_ROLES: readonly UserRole[] = [
  'REPORTER',
  'OPERATOR',
  'RESPONDER',
  'COMMANDER',
  'ADMIN',
];

const PHONE_REGEX = /^\+?[0-9 ()-]{3,20}$/;

function utf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

export const createUserSchema = z
  .object({
    email: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập địa chỉ email.')
      .email('Địa chỉ email không đúng định dạng.')
      .max(255, 'Email tối đa 255 ký tự.'),
    password: z
      .string()
      .min(8, 'Mật khẩu phải có ít nhất 8 ký tự.')
      .refine((val) => utf8ByteLength(val) <= 72, 'Mật khẩu không được vượt quá 72 byte UTF-8.'),
    fullName: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập họ và tên.')
      .max(255, 'Họ và tên tối đa 255 ký tự.'),
    phone: z
      .string()
      .trim()
      .max(20, 'Số điện thoại tối đa 20 ký tự.')
      .refine((val) => val === '' || PHONE_REGEX.test(val), 'Số điện thoại không hợp lệ.'),
    role: z.enum(['REPORTER', 'OPERATOR', 'RESPONDER', 'COMMANDER', 'ADMIN']),
    unitId: z.string().trim(),
  })
  .superRefine((values, ctx) => {
    if (values.role === 'RESPONDER' && !values.unitId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['unitId'],
        message: 'Bắt buộc chọn đơn vị lực lượng cho vai trò RESPONDER.',
      });
    }
  });

export const editUserSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập họ và tên.')
      .max(255, 'Họ và tên tối đa 255 ký tự.'),
    phone: z
      .string()
      .trim()
      .max(20, 'Số điện thoại tối đa 20 ký tự.')
      .refine((val) => val === '' || PHONE_REGEX.test(val), 'Số điện thoại không hợp lệ.'),
    role: z.enum(['REPORTER', 'OPERATOR', 'RESPONDER', 'COMMANDER', 'ADMIN']),
    unitId: z.string().trim(),
  })
  .superRefine((values, ctx) => {
    if (values.role === 'RESPONDER' && !values.unitId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['unitId'],
        message: 'Bắt buộc chọn đơn vị lực lượng cho vai trò RESPONDER.',
      });
    }
  });

export type CreateUserFormValues = z.infer<typeof createUserSchema>;
export type EditUserFormValues = z.infer<typeof editUserSchema>;
