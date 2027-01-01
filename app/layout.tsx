import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource/bowlby-one/400.css';
import '@fontsource-variable/hanken-grotesk';
import '@fontsource/tinos/700.css';
import '@fontsource/zilla-slab/500.css';
import '@fontsource/zilla-slab/700.css';
import './globals.css';
import { App } from '@/components/App';

export const metadata: Metadata = { title: 'Church Roster', description: 'Monthly ministers’ rosters for your church.', robots: { index: false } };
export const viewport: Viewport = { themeColor: '#17235c' };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body><App>{children}</App></body></html>;
}
