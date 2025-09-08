export const metadata = { title: "Loyalty Admin", description: "MVP admin console" };
import "../styles/globals.css";
export default function RootLayout({ children }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}