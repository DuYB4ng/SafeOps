import { IncidentDetailScreen } from '@/features/incidents/components/IncidentDetailScreen';

export default async function IncidentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <IncidentDetailScreen id={id} />;
}
