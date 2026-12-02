import { ErrorState } from '@/components/common/ErrorState';

export default function ForbiddenPage() {
  return <ErrorState code={403} />;
}
