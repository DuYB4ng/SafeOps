import { IncidentOverview } from '@/features/incidents/components/IncidentOverview';
export default async function IncidentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <IncidentOverview id={id} />;
}
