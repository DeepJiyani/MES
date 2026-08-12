/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import Link from 'next/link';


export default function MachinesPage() {
  const [data, setData] = useState<any[]>([]);
  const [filteredData, setFilteredData] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchItems = () => {
    setLoading(true);
    api.get('/machines')
      .then((res: any) => {
        setData(res.data);
        setFilteredData(res.data);
        setError('');
      })
      .catch((err: any) => {
        setError(err.response?.data?.message || 'Failed to load machines');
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
          const codeVal = (item['workstation_id'] || '').toString().toLowerCase();
          const nameVal = (item['machine_name'] || item['company_name'] || item['machine_name'] || '').toString().toLowerCase();
          return codeVal.includes(query) || nameVal.includes(query);
        })
      );
    }
  }, [searchQuery, data]);

  const handleDeactivate = async (id: string) => {
    if (!confirm('Are you sure you want to deactivate this item?')) return;
    try {
      await api.patch(`/machines/${id}/deactivate`);
      fetchItems();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Deactivation failed');
    }
  };

  return (
    <div className="p-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Machines</h1>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <input
            type="text"
            placeholder="Search code or name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="border border-slate-300 text-slate-900 bg-white rounded px-3 py-1.5 text-sm w-full sm:w-64 focus:ring-blue-500 focus:border-blue-500"
          />
          <Link href="/machines/new" className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition font-medium whitespace-nowrap">
            Add machine
          </Link>
        </div>
      </div>

      {error && <div className="mb-4 p-4 bg-red-50 text-red-700 rounded border border-red-200">{error}</div>}

      {loading ? (
        <div className="p-8 text-center text-slate-500">Loading machines...</div>
      ) : filteredData.length === 0 ? (
        <div className="p-8 text-center bg-white rounded shadow text-slate-500 border border-slate-200">
          No machines found.
        </div>
      ) : (
        <div className="overflow-x-auto bg-white rounded shadow border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-100">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">workstation id</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">machine name</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">machine class</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">min capacity kg</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">max capacity kg</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">status</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Version</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Status</th>
                <th className="px-6 py-3 text-right text-xs font-semibold text-slate-700 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {filteredData.map((item: any) => (
                <tr key={item.id} className={!item.is_operational ? 'bg-slate-50 text-slate-400' : 'text-slate-800'}>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800 font-medium"><span className="font-mono text-blue-700 font-bold">{item.workstation_id}</span></td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800 font-medium">{item.machine_name}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800 font-medium">{item.machine_class}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800 font-medium">{item.min_capacity_kg}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800 font-medium">{item.max_capacity_kg}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800 font-medium">{item.status}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-mono text-blue-600 font-bold">{item.version}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    <span className={`px-2 py-1 text-xs rounded-full font-semibold ${item.is_operational ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                      {item.is_operational ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-3">
                    {item.is_operational && (
                      <>
                        <Link
                          href={`/machines/${item.id}`}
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
