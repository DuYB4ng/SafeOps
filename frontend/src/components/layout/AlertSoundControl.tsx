'use client';

import { useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { disableAlertSound, enableAlertSound } from '@/lib/realtime/alert-sound';
import { useUiStore } from '@/stores/ui.store';

export function AlertSoundControl() {
  const enabled = useUiStore((state) => state.alertSoundEnabled);
  const [pending, setPending] = useState(false);
  const label = enabled ? 'Tắt âm báo SLA và nguy cấp' : 'Bật âm báo SLA và nguy cấp';
  return (
    <Button
      type="button"
      size="icon-sm"
      variant="ghost"
      aria-label={label}
      title={label}
      aria-pressed={enabled}
      disabled={pending}
      onClick={async () => {
        if (enabled) {
          disableAlertSound();
          return;
        }
        setPending(true);
        try {
          await enableAlertSound();
        } catch (error) {
          toast.error(error instanceof Error ? error.message : 'Không thể bật âm báo.');
        } finally {
          setPending(false);
        }
      }}
    >
      {enabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
    </Button>
  );
}
