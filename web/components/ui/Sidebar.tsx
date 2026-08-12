"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth/AuthContext';
import { Users, Home, LogOut, Database, Settings, Palette, Zap, Wrench, Factory, Package, FlaskConical, BookOpen } from 'lucide-react';

export default function Sidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  const navItems = [
    { href: '/dashboard', label: 'Dashboard', icon: Home, roles: ['MILL_MASTER', 'PRODUCTION_PLANNER', 'GATE_CLERK'] },
    { href: '/inward', label: 'Inward Lots', icon: Package, roles: ['MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER', 'DISPATCH_BILLING'] },
    { href: '/lab', label: 'Lab Trials', icon: FlaskConical, roles: ['MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER'] },
    { href: '/recipes', label: 'Master Recipes', icon: BookOpen, roles: ['MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER', 'MACHINE_OPERATOR', 'DISPATCH_BILLING'] },
    { href: '/users', label: 'User Management', icon: Users, roles: ['MILL_MASTER'] },
    { href: '/customers', label: 'Customers', icon: Database, roles: ['MILL_MASTER', 'GATE_CLERK'] },
    { href: '/weavers', label: 'Weavers', icon: Factory, roles: ['MILL_MASTER', 'GATE_CLERK'] },
    { href: '/qualities', label: 'Qualities', icon: Settings, roles: ['MILL_MASTER'] },
    { href: '/colors', label: 'Colors', icon: Palette, roles: ['MILL_MASTER'] },
    { href: '/machines', label: 'Machines', icon: Wrench, roles: ['MILL_MASTER'] },
    { href: '/processes', label: 'Processes', icon: Zap, roles: ['MILL_MASTER'] },
    { href: '/chemicals', label: 'Chemicals', icon: Database, roles: ['MILL_MASTER'] },
  ];

  return (
    <div className="w-64 bg-gray-900 text-white min-h-screen flex flex-col">
      <div className="p-4 border-b border-gray-800">
        <h1 className="text-xl font-bold">Mill Master</h1>
        {user && <p className="text-sm text-gray-400 mt-1">Role: {user.role}</p>}
      </div>
      <nav className="flex-1 p-4 space-y-1">
        {navItems
          .filter(item => user && item.roles.includes(user.role))
          .map(item => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center px-4 py-2 text-sm rounded-md transition-colors ${
                  pathname.startsWith(item.href) && item.href !== '/dashboard' ? 'bg-blue-600 text-white' : pathname === item.href ? 'bg-blue-600 text-white' : 'text-gray-300 hover:bg-gray-800'
                }`}
              >
                <Icon className="w-5 h-5 mr-3" />
                {item.label}
              </Link>
            );
          })}
      </nav>
      <div className="p-4 border-t border-gray-800">
        <button
          onClick={logout}
          className="flex items-center w-full px-4 py-2 text-sm text-gray-300 hover:bg-gray-800 rounded-md transition-colors"
        >
          <LogOut className="w-5 h-5 mr-3" />
          Logout
        </button>
      </div>
    </div>
  );
}
