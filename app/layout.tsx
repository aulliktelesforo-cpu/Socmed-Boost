import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'Socmed-Boost | SMM Dashboard', description: 'Socmed-Boost social media marketing dashboard starter' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
