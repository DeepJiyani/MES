"use client";

import Sidebar from '@/components/ui/Sidebar';
import { SPECTRUM, moduleStyleForPath } from '@/lib/module-colors';
import { useAuth } from '@/lib/auth/AuthContext';
import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { Menu } from 'lucide-react';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
    }
  }, [user, loading, router]);

  // Close mobile drawer whenever route changes
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-gray-50">
        <div className="text-blue-600 font-medium">Loading session...</div>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Mobile Top Navigation Header */}
      <header className="md:hidden flex items-center justify-between bg-ink-900 text-white px-4 py-3 border-b border-ink-800 sticky top-0 z-30 flex-shrink-0">
        <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1" style={{ background: SPECTRUM }} />
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="p-1.5 rounded-md text-gray-300 hover:text-white hover:bg-ink-800 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500 cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-bold tracking-tight text-white text-base">Mill Master MES</span>
        </div>
        {user && (
          <span className="px-2 py-0.5 rounded bg-ink-800 text-blue-300 font-semibold uppercase tracking-wider text-[10px]">
            {user.role}
          </span>
        )}
      </header>

      {/* Responsive Sidebar */}
      <Sidebar
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />

      {/* Main Content Viewport: carries the current module's colour (see globals.css) */}
      <main data-module-scope="" style={moduleStyleForPath(pathname)} className="flex-1 min-w-0 overflow-x-hidden overflow-y-auto">
        {children}
      </main>
    </div>
  );
}
