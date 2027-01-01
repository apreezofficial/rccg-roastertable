import './globals.css';

export const metadata = {
  title: 'Service Roster | RCCG',
  description: 'Find upcoming RCCG service assignments and team schedules.',
};

export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
