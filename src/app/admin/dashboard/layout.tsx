import { redirect } from 'next/navigation';
import { createServerClient } from '@/lib/supabase/server';

export default async function AdminDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createServerClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user?.email_confirmed_at) {
    redirect('/auth/login?redirectTo=%2Fadmin%2Fdashboard');
  }
  if (user.app_metadata.role !== 'admin') {
    redirect('/');
  }

  return children;
}
