'use client';

import { PhoneInput } from '@/components/common/PhoneInput';

import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ROLE_LABELS } from '@/lib/permissions';
import { UNIT_TYPE_LABELS } from '@/lib/unit-labels';
import { ApiError } from '@/services/api-client';
import type {
  AdminUser,
  ChangeAdminUserRoleInput,
  CreateAdminUserInput,
  UnitOption,
  UpdateAdminUserProfileInput,
} from '@/types/admin';
import type { UserRole } from '@/types/enums';
import { createUserSchema, editUserSchema, USER_ROLES } from '../schemas';

type UserFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'create' | 'edit';
  initialUser?: AdminUser | null;
  currentAdminId?: string | null;
  unitOptions: readonly UnitOption[];
  onCreate: (input: CreateAdminUserInput) => Promise<void>;
  onUpdate: (params: {
    id: string;
    roleChange?: ChangeAdminUserRoleInput;
    profileChange?: UpdateAdminUserProfileInput;
  }) => Promise<void>;
};

type FieldErrors = Partial<
  Record<'email' | 'password' | 'fullName' | 'phone' | 'role' | 'unitId', string>
>;

function UserFormBody({
  mode,
  initialUser,
  currentAdminId,
  unitOptions,
  onCreate,
  onUpdate,
  onOpenChange,
}: Omit<UserFormDialogProps, 'open'>) {
  const formId = useId();
  const isSelf = Boolean(mode === 'edit' && initialUser && initialUser.id === currentAdminId);

  const [email, setEmail] = useState(initialUser?.email ?? '');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState(initialUser?.fullName ?? '');
  const [phone, setPhone] = useState(initialUser?.phone ?? '');
  const [role, setRole] = useState<UserRole>(initialUser?.role ?? 'OPERATOR');
  const [unitId, setUnitId] = useState(initialUser?.unitId ?? '');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState('');
  const [pending, setPending] = useState(false);

  function handleRoleChange(nextRole: UserRole) {
    setRole(nextRole);
    if (nextRole !== 'RESPONDER') {
      setUnitId('');
    } else if (!unitId && unitOptions.length > 0) {
      setUnitId(unitOptions[0].id);
    }
    setErrors((prev) => ({ ...prev, role: undefined, unitId: undefined }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setErrors({});
    setSubmitError('');

    if (mode === 'create') {
      const parsed = createUserSchema.safeParse({
        email,
        password,
        fullName,
        phone,
        role,
        unitId,
      });
      if (!parsed.success) {
        const nextErrors: FieldErrors = {};
        for (const issue of parsed.error.issues) {
          const key = issue.path[0] as keyof FieldErrors | undefined;
          if (key && !nextErrors[key]) nextErrors[key] = issue.message;
        }
        setErrors(nextErrors);
        return;
      }

      setPending(true);
      try {
        const values = parsed.data;
        await onCreate({
          email: values.email,
          password: values.password,
          fullName: values.fullName,
          ...(values.phone ? { phone: values.phone } : {}),
          role: values.role,
          ...(values.role === 'RESPONDER' ? { unitId: values.unitId } : {}),
        });
        onOpenChange(false);
      } catch (cause) {
        if (cause instanceof ApiError && cause.code === 'EMAIL_ALREADY_EXISTS') {
          setErrors({ email: 'Email này đã được sử dụng trong hệ thống.' });
        } else {
          setSubmitError(
            cause instanceof Error ? cause.message : 'Chưa thể tạo tài khoản người dùng.',
          );
        }
      } finally {
        setPending(false);
      }
      return;
    }

    if (!initialUser) return;
    const parsed = editUserSchema.safeParse({ fullName, phone, role, unitId });
    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof FieldErrors | undefined;
        if (key && !nextErrors[key]) nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      return;
    }

    const values = parsed.data;
    const normalizedPhone = values.phone ? values.phone : null;
    const targetUnitId = values.role === 'RESPONDER' ? values.unitId : null;

    const roleChanged = values.role !== initialUser.role;
    const unitChangedInSameResponder =
      !roleChanged && values.role === 'RESPONDER' && targetUnitId !== (initialUser.unitId ?? null);

    const roleChange: ChangeAdminUserRoleInput | undefined = roleChanged
      ? {
          role: values.role,
          unitId: targetUnitId,
        }
      : undefined;

    const profilePatch: UpdateAdminUserProfileInput = {};
    if (values.fullName !== initialUser.fullName) profilePatch.fullName = values.fullName;
    if (normalizedPhone !== (initialUser.phone ?? null)) profilePatch.phone = normalizedPhone;
    if (unitChangedInSameResponder) profilePatch.unitId = targetUnitId;

    const hasProfileChange = Object.keys(profilePatch).length > 0;
    if (!roleChange && !hasProfileChange) {
      onOpenChange(false);
      return;
    }

    setPending(true);
    try {
      await onUpdate({
        id: initialUser.id,
        roleChange,
        profileChange: hasProfileChange ? profilePatch : undefined,
      });
      onOpenChange(false);
    } catch (cause) {
      setSubmitError(
        cause instanceof Error ? cause.message : 'Chưa thể cập nhật tài khoản người dùng.',
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${formId}-email`}>Địa chỉ email {mode === 'create' && '*'}</Label>
        <Input
          id={`${formId}-email`}
          type="email"
          value={email}
          disabled={mode === 'edit' || pending}
          onChange={(event) => {
            setEmail(event.target.value);
            if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
          }}
          placeholder="operator@safeops.local"
          aria-invalid={Boolean(errors.email)}
        />
        {errors.email && (
          <p role="alert" className="text-xs font-medium text-destructive">
            {errors.email}
          </p>
        )}
      </div>

      {mode === 'create' && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${formId}-password`}>Mật khẩu khởi tạo *</Label>
          <Input
            id={`${formId}-password`}
            type="password"
            value={password}
            disabled={pending}
            onChange={(event) => {
              setPassword(event.target.value);
              if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
            }}
            placeholder="Tối thiểu 8 ký tự (tối đa 72 byte)"
            aria-invalid={Boolean(errors.password)}
          />
          {errors.password && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {errors.password}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${formId}-fullName`}>Họ và tên *</Label>
        <Input
          id={`${formId}-fullName`}
          value={fullName}
          disabled={pending}
          onChange={(event) => {
            setFullName(event.target.value);
            if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: undefined }));
          }}
          placeholder="Nguyễn Văn A"
          aria-invalid={Boolean(errors.fullName)}
        />
        {errors.fullName && (
          <p role="alert" className="text-xs font-medium text-destructive">
            {errors.fullName}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${formId}-phone`}>Số điện thoại</Label>
        <PhoneInput
          id={`${formId}-phone`}
          value={phone}
          disabled={pending}
          onValueChange={(next) => {
            setPhone(next);
            if (errors.phone) setErrors((prev) => ({ ...prev, phone: undefined }));
          }}
          placeholder="0901234567"
          aria-invalid={Boolean(errors.phone)}
        />
        {errors.phone && (
          <p role="alert" className="text-xs font-medium text-destructive">
            {errors.phone}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${formId}-role`}>Vai trò hệ thống *</Label>
        <Select
          value={role}
          onValueChange={(value) => handleRoleChange(value as UserRole)}
          disabled={pending || isSelf}
        >
          <SelectTrigger id={`${formId}-role`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {USER_ROLES.map((item) => (
              <SelectItem key={item} value={item}>
                {ROLE_LABELS[item]} ({item})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {isSelf && (
          <p className="text-xs text-muted-foreground">
            Không thể tự đổi vai trò quản trị của chính bạn.
          </p>
        )}
      </div>

      {role === 'RESPONDER' && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${formId}-unit`}>Đơn vị lực lượng trực thuộc *</Label>
          {unitOptions.length > 0 ? (
            <Select
              value={unitId}
              onValueChange={(value) => {
                setUnitId(value);
                if (errors.unitId) setErrors((prev) => ({ ...prev, unitId: undefined }));
              }}
              disabled={pending}
            >
              <SelectTrigger id={`${formId}-unit`} aria-invalid={Boolean(errors.unitId)}>
                <SelectValue placeholder="Chọn đơn vị lực lượng" />
              </SelectTrigger>
              <SelectContent>
                {unitOptions.map((unit) => (
                  <SelectItem key={unit.id} value={unit.id}>
                    {unit.name} · {UNIT_TYPE_LABELS[unit.type]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <p className="rounded-md border border-border bg-secondary/50 px-3 py-2 text-xs text-muted-foreground">
              Chưa có đơn vị lực lượng khả dụng để gán cho RESPONDER.
            </p>
          )}
          {errors.unitId && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {errors.unitId}
            </p>
          )}
        </div>
      )}

      {submitError && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {submitError}
        </p>
      )}

      <DialogFooter className="mt-2">
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => onOpenChange(false)}
        >
          Hủy
        </Button>
        <Button
          type="submit"
          disabled={pending || (role === 'RESPONDER' && unitOptions.length === 0)}
        >
          {pending ? 'Đang lưu...' : mode === 'create' ? 'Tạo tài khoản' : 'Lưu thay đổi'}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function UserFormDialog(props: UserFormDialogProps) {
  const isCreate = props.mode === 'create';
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-[30rem]">
        <DialogHeader>
          <DialogTitle>
            {isCreate ? 'Tạo tài khoản nội bộ' : 'Cập nhật người dùng & phân quyền'}
          </DialogTitle>
          <DialogDescription>
            {isCreate
              ? 'Cấp tài khoản mới và gán đúng một vai trò. Vai trò RESPONDER bắt buộc gắn đơn vị lực lượng.'
              : 'Thay đổi vai trò hoặc đơn vị trực thuộc sẽ thu hồi phiên đăng nhập hiện tại của người dùng.'}
          </DialogDescription>
        </DialogHeader>
        {props.open && (
          <UserFormBody
            key={props.initialUser?.id ?? 'create'}
            mode={props.mode}
            initialUser={props.initialUser}
            currentAdminId={props.currentAdminId}
            unitOptions={props.unitOptions}
            onCreate={props.onCreate}
            onUpdate={props.onUpdate}
            onOpenChange={props.onOpenChange}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
