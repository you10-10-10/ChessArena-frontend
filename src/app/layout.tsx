import './globals.css';
import { Inter } from 'next/font/google';
import SidebarNavigation from '@/components/SidebarNavigation';
import GlobalFooter from '@/components/GlobalFooter';
import { AuthProvider } from '@/lib/auth';
import { I18nProvider } from '@/lib/i18n/context';
import { NotificationProvider } from '@/lib/notifications/NotificationContext';
import { NotificationToasts } from '@/components/NotificationCenter';

const inter = Inter({ subsets: ['latin'] });

export const metadata = {
  title: 'ChessArena — Pro Chess Platform',
  description: 'Play chess online, analyze your games, solve puzzles, and learn in Arabic, English, and French.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark" data-scroll-behavior="smooth" suppressHydrationWarning>
      <body suppressHydrationWarning className={`${inter.className} flex min-h-screen min-w-0 flex-col bg-background text-text-primary`}>
        <AuthProvider>
          <I18nProvider>
            <NotificationProvider>
              <SidebarNavigation />
              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                <main className="mx-auto w-full max-w-7xl min-w-0 flex-1 px-4 py-5 sm:px-6 md:px-8 md:py-7">
                  {children}
                </main>
                <GlobalFooter />
              </div>
              <NotificationToasts />
            </NotificationProvider>
          </I18nProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
