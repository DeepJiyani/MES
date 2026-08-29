/* eslint-disable */
'use client';

import { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import { useParams, useRouter } from 'next/navigation';

export default function ProgramDetailPage() {
  const [program, setProgram] = useState<any>(null);
  const params = useParams();
  const router = useRouter();

  useEffect(() => {
    if (params.id) {
      api.get(`/programs/${params.id}`).then(res => setProgram(res.data)).catch(console.error);
    }
  }, [params.id]);

  if (!program) return <div className="p-6">Loading...</div>;

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Program: {program.program_id}</h1>
        <button onClick={() => router.push('/programs')} className="text-gray-600 hover:underline">
          Back to list
        </button>
      </div>

      <div className="bg-white p-6 rounded-lg shadow grid grid-cols-2 gap-4">
        <div><span className="text-gray-500 text-sm block">Status</span><span className="font-medium">{program.status}</span></div>
        <div><span className="text-gray-500 text-sm block">Assigned Meters</span><span className="font-medium">{program.assigned_shade_meters} m</span></div>
        <div><span className="text-gray-500 text-sm block">Expected Completion</span><span className="font-medium">{new Date(program.expected_completion_date).toLocaleDateString()}</span></div>
        <div><span className="text-gray-500 text-sm block">Priority</span><span className="font-medium">{program.priority}</span></div>
      </div>

      <h2 className="text-xl font-bold mt-8 mb-4">Program Steps</h2>
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-gray-50 border-b">
              <th className="p-4 font-medium text-gray-500">Seq</th>
              <th className="p-4 font-medium text-gray-500">Machine Class</th>
              <th className="p-4 font-medium text-gray-500">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {program.steps.map((step: any) => (
              <tr key={step.id} className="hover:bg-gray-50">
                <td className="p-4">{step.sequence_no}</td>
                <td className="p-4">{step.required_machine_class}</td>
                <td className="p-4">
                  <span className={`px-2 py-1 rounded text-sm ${
                    step.status === 'PENDING' ? 'bg-gray-100 text-gray-800' :
                    step.status === 'PENDING_ALLOTMENT' ? 'bg-yellow-100 text-yellow-800' : 
                    'bg-green-100 text-green-800'
                  }`}>
                    {step.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
