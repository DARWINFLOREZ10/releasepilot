import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'ReleasePilot',
  description: 'Feature flags with deterministic cohorts, a kill switch, optimistic versions, and an audit trail.',
  applicationName: 'ReleasePilot',
};

export const viewport: Viewport = {
  themeColor: '#0b1117',
  colorScheme: 'dark',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
