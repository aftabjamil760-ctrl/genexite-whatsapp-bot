import './globals.css';

export const metadata = { title: 'Genexite WhatsApp Bot' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body><main>{children}</main></body>
    </html>
  );
}
