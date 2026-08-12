/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import Link from 'next/link';
import { Thermometer, Flame, RotateCw, Droplets, FlaskConical, Palette, Feather, Sparkles, Layers, Zap, Wind } from 'lucide-react';

const ICON_MAP: Record<string, any> = {
  'thermometer': Thermometer,
  'flame': Flame,
  'rotate-cw': RotateCw,
  'droplets': Droplets,
  'flask-conical': FlaskConical,
  'palette': Palette,
  'feather': Feather,
  'sparkles': Sparkles,
  'layers': Layers,
  'zap': Zap,
  'wind': Wind,
};

export default function ProcessesPage() {
  const [data, setData] = useState<any[]>([]);
  const [filteredData, setFilteredData] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchItems = () => {
    setLoading(true);
    api.get('/processes')
      .then((res: any) => {
        setData(res.data);
        setFilteredData(res.data);
        setError('');
      })
      .catch((err: any) => {
        setError(err.response?.data?.message || 'Failed to load processes');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchItems();
  }, []);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setFilteredData(data);
    } else {
      const query = searchQuery.toLowerCase();
      setFilteredData(
        data.filter((item: any) => {
          const codeVal = (item['process_code'] || '').toString().toLowerCase();
          const nameVal = (item['process_name'] || item['company_name'] || item['machine_name'] || '').toString().toLowerCase();
          return codeVal.includes(query) || nameVal.includes(query);
        })
      );
    }
  }, [searchQuery, data]);

  const handleDeactivate = async (id: string) => {
    if (!confirm('Are you sure you want to deactivate this item?')) return;
    try {
      await api.patch(`/processes/${id}/deactivate`);
      fetchItems();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Deactivation failed');
    }
  };

  return (
    <div className="p-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Processes</h1>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <input
            type="text"
            placeholder="Search code or name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="border border-slate-300 text-slate-900 bg-white rounded px-3 py-1.5 text-sm w-full sm:w-64 focus:ring-blue-500 focus:border-blue-500"
          />
          <Link href="/processes/new" className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition font-medium whitespace-nowrap">
            Add process
          </Link>
        </div>
      </div>

      {error && <div className="mb-4 p-4 bg-red-50 text-red-700 rounded border border-red-200">{error}</div>}

      {loading ? (
        <div className="p-8 text-center text-slate-500">Loading processes...</div>
      ) : filteredData.length === 0 ? (
        <div className="p-8 text-center bg-white rounded shadow text-slate-500 border border-slate-200">
          No processes found.
        </div>
      ) : (
        <div className="overflow-x-auto bg-white rounded shadow border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-100">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">process code</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">process name</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">required machine class</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">visual icon</th>
                
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Status</th>
                <th className="px-6 py-3 text-right text-xs font-semibold text-slate-700 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {filteredData.map((item: any) => (
                <tr key={item.id} className={!item.is_active ? 'bg-slate-50 text-slate-400' : 'text-slate-800'}>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800 font-medium"><span className="font-mono text-blue-700 font-bold">{item.process_code}</span></td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800 font-medium">{item.process_name}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800 font-medium">{item.required_machine_class}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800 font-medium">
                        {(() => {
                          const IconComp = ICON_MAP[item.visual_icon];
                          return IconComp ? (
                            <span className="inline-flex items-center gap-2 bg-slate-100 px-2.5 py-1 rounded text-slate-700 font-semibold border border-slate-200">
                              <IconComp className="w-4 h-4 text-blue-600" />
                              <span className="capitalize">{item.visual_icon}</span>
                            </span>
                          ) : (
                            item.visual_icon || '—'
                          );
                        })()}
                      </td>
                  
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    <span className={`px-2 py-1 text-xs rounded-full font-semibold ${item.is_active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                      {item.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-3">
                    {item.is_active && (
                      <>
                        <Link
                          href={`/processes/${item.id}`}
                          className="text-blue-600 hover:text-blue-900 font-semibold"
                        >
                          Edit
                        </Link>
                        <button
                          onClick={() => handleDeactivate(item.id)}
                          className="text-red-600 hover:text-red-900 font-semibold"
                        >
                          Deactivate
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
