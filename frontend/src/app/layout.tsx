import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { getSettingsSafe } from '@/lib/api';
import { Analytics } from '@vercel/analytics/next';
import TrackView from '@/components/public/TrackView';

const inter = Inter({ subsets: ['latin', 'cyrillic'], variable: '--font-inter' });

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSettingsSafe();
  return {
    title: {
      default: settings.companyName,
      template: `%s | ${settings.companyName}`,
    },
    description: 'Чанартай хэрэглээний машины каталог',
    /**
     * No icons here on purpose, so that icon.png and apple-icon.png in
     * this folder are used. The tab icon used to be the settings logo
     * shrunk to 64px — but that logo is the round banner with the cars,
     * the mountain and the phone number on it, and at the size of a tab
     * it was a dark smudge. The mark alone is legible that small.
     */
  };
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="mn" className={inter.variable}>
      <body className="min-h-screen bg-gray-50 text-gray-900">
        {children}
        {/* Vercel Web Analytics. The dashboard counts nothing until this
            script is on the page — which is why it read zero while the site
            was plainly being visited. */}
        <Analytics />
        <TrackView />
      </body>
    </html>
  );
}
