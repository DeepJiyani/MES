import { redirect } from 'next/navigation';

export default function OutwardPage() {
  redirect('/inward');
}
