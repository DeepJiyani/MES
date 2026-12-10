"use client";

import { useAuth } from '@/lib/auth/AuthContext';
import Link from 'next/link';
import { Users, Database, Settings, Palette, Zap, Wrench, Factory, FlaskConical } from 'lucide-react';
import { hueVars, SPECTRUM, SPECTRUM_SWATCH, type HueName } from '@/lib/module-colors';

export default function DashboardPage() {
  const { user } = useAuth();

  // Each master has its own colour, like swatches on a dye card. Colors gets the full spectrum.
  const cards: { title: string; href: string; icon: typeof Users; roles: string[]; hue: HueName; spectrum?: boolean }[] = [
    { title: 'Customers', href: '/customers', icon: Database, roles: ['MILL_MASTER', 'GATE_CLERK'], hue: 'sky' },
    { title: 'Weavers', href: '/weavers', icon: Factory, roles: ['MILL_MASTER', 'GATE_CLERK'], hue: 'violet' },
    { title: 'Qualities', href: '/qualities', icon: Settings, roles: ['MILL_MASTER'], hue: 'fuchsia' },
    { title: 'Colors', href: '/colors', icon: Palette, roles: ['MILL_MASTER'], hue: 'rose', spectrum: true },
    { title: 'Machines', href: '/machines', icon: Wrench, roles: ['MILL_MASTER'], hue: 'orange' },
    { title: 'Processes', href: '/processes', icon: Zap, roles: ['MILL_MASTER'], hue: 'teal' },
    { title: 'Chemicals', href: '/chemicals', icon: FlaskConical, roles: ['MILL_MASTER'], hue: 'lime' },
    { title: 'User Management', href: '/users', icon: Users, roles: ['MILL_MASTER'], hue: 'indigo' },
  ];

  return (
    <div className="p-4 sm:p-6 md:p-8">
      <div className="mb-6 sm:mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Welcome to Mill Master MES</h1>
        {user && (
          <p className="text-gray-600 mt-2">
            Logged in as <span className="font-semibold text-blue-600">{user.username}</span> ({user.role})
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        {cards
          .filter((card) => user && card.roles.includes(user.role))
          .map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.href}
                href={card.href}
                style={hueVars(card.hue)}
                className="dash-tile relative overflow-hidden p-5 sm:p-6 bg-white rounded-xl shadow-sm border border-gray-200 group"
              >
                <div className="flex items-center justify-between mb-4">
                  {card.spectrum ? (
                    <div className="p-3 rounded-lg text-white shadow-xs" style={{ background: SPECTRUM_SWATCH }}>
                      <Icon className="w-6 h-6 drop-shadow-sm" />
                    </div>
                  ) : (
                    <div className="dash-tile-icon p-3 rounded-lg bg-[var(--hue-soft)] text-[var(--hue)]">
                      <Icon className="w-6 h-6" />
                    </div>
                  )}
                </div>
                <h2 className="text-lg font-semibold text-gray-800">{card.title}</h2>
                <p className="text-xs text-gray-500 mt-1">Manage {card.title.toLowerCase()}</p>
                <span
                  aria-hidden="true"
                  className="dash-tile-bar absolute inset-x-0 bottom-0 h-1"
                  style={{ background: card.spectrum ? SPECTRUM : 'var(--hue)' }}
                />
              </Link>
            );
          })}
      </div>
    </div>
  );
}
