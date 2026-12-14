import { OperatorPage } from '@/features/operator/components/OperatorPage';
export default async function IncidentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OperatorPage screen="detail" incidentId={id} />;
}
