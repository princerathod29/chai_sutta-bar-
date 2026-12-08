import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Chai & Co. | QR Table Ordering & KDS',
  description: '2-Floor Cafe QR Table Ordering, Kitchen Display System, and Admin Panel',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans text-stone-900 bg-stone-50">{children}</body>
    </html>
  );
}
