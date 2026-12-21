import type { Metadata } from "next";

import { Sidebar } from "./_components/side-bar";
import { NotificationToasts } from "./_components/notification-toasts";
import "./globals.css";


export const metadata: Metadata = {
  title: "Assistance Médicale MS",
  description: "Système de gestion de l'assistance médicale pour les intermédiaires en assurance.",
};


export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body className="bg-gray-50 text-gray-900 antialiased border-box">
        <div className="flex min-h-screen">
          <Sidebar />

          <main className="min-w-0 flex-1 h-screen overflow-y-auto">
            {children}
          </main>
        </div>
        <NotificationToasts />
      </body>
    </html>
  );
}