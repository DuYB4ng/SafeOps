import { ErrorState } from '@/components/common/ErrorState';

export default function NotFoundPage() {
  return <ErrorState code={404} />;
}
