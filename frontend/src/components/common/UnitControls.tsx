'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { UnitRecord } from '@/types/units';
import { useUnitMutations } from '@/hooks/useUnits';
import { UnitEditor } from './UnitEditor';

export function UnitControls({ unit }: { unit: UnitRecord }) {
  const [editor, setEditor] = useState<'edit' | 'location' | null>(null);
  const [error, setError] = useState('');
  const mutations = useUnitMutations();
  async function status(next: 'AVAILABLE' | 'OFFLINE') {
    setError('');
    try {
      await mutations.status.mutateAsync({ id: unit.id, status: next, version: unit.version });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không đổi được ca trực.');
    }
  }
  return (
    <div className="flex flex-wrap gap-2">
      {unit.allowedActions.includes('UPDATE') && (
        <Button size="sm" variant="outline" onClick={() => setEditor('edit')}>
          Chỉnh sửa
        </Button>
      )}
      {unit.allowedActions.includes('UPDATE_LOCATION') && (
        <Button size="sm" variant="outline" onClick={() => setEditor('location')}>
          Vị trí
        </Button>
      )}
      {(['AVAILABLE', 'OFFLINE'] as const).map(
        (next) =>
          unit.allowedActions.includes(next === 'AVAILABLE' ? 'SET_AVAILABLE' : 'SET_OFFLINE') && (
            <Button
              key={next}
              size="sm"
              disabled={mutations.status.isPending}
              onClick={() => void status(next)}
            >
              {next === 'AVAILABLE' ? 'Vào ca' : 'Kết thúc ca'}
            </Button>
          ),
      )}
      {error && (
        <p className="w-full text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
      {editor && <UnitEditor unit={unit} mode={editor} onClose={() => setEditor(null)} />}
    </div>
  );
}
