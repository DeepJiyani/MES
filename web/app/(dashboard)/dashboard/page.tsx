"use client";

import { useAuth } from '@/lib/auth/AuthContext';
import Link from 'next/link';
import { Users, Database, Settings, Palette, Zap, Wrench, Factory } from 'lucide-react';

export default function DashboardPage() {
  const { user } = useAuth();

  const cards = [
    { title: 'Customers', href: '/customers', icon: Database, roles: ['MILL_MASTER', 'GATE_CLERK'] },
    { title: 'Weavers', href: '/weavers', icon: Factory, roles: ['MILL_MASTER', 'GATE_CLERK'] },
    { title: 'Qualities', href: '/qualities', icon: Settings, roles: ['MILL_MASTER'] },
    { title: 'Colors', href: '/colors', icon: Palette, roles: ['MILL_MASTER'] },
    { title: 'Machines', href: '/machines', icon: Wrench, roles: ['MILL_MASTER'] },
    { title: 'Processes', href: '/processes', icon: Zap, roles: ['MILL_MASTER'] },
    { title: 'Chemicals', href: '/chemicals', icon: Database, roles: ['MILL_MASTER'] },
    { title: 'User Management', href: '/users', icon: Users, roles: ['MILL_MASTER'] },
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
                className="p-5 sm:p-6 bg-white rounded-xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow group"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="p-3 bg-blue-50 text-blue-600 rounded-lg group-hover:bg-blue-600 group-hover:text-white transition-colors">
                    <Icon className="w-6 h-6" />
                  </div>
                </div>
                <h2 className="text-lg font-semibold text-gray-800">{card.title}</h2>
                <p className="text-xs text-gray-400 mt-1">Manage {card.title.toLowerCase()}</p>
              </Link>
            );
          })}
      </div>
    </div>
  );
}
