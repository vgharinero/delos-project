import { redirect } from 'next/navigation';

export default function LegacyGameAdminRedirectPage() {
  redirect('/admin');
}
