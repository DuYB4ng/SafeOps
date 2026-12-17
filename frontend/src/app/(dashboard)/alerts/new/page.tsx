import { redirect } from 'next/navigation';

export default function ManualAlertPage() {
  redirect('/alerts?manual=1');
}
