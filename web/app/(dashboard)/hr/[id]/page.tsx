/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { api } from '@/lib/api';
import Link from 'next/link';

export default function EmployeeDetailPage() {
  const params = useParams();
  const id = params.id as string;

  const [employee, setEmployee] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Attendance states
  const currentMonthStr = new Date().toISOString().substring(0, 7);
  const [selectedMonth, setSelectedMonth] = useState(currentMonthStr);
  const [attendanceRecords, setAttendanceRecords] = useState<any[]>([]);
  const [loadingAttendance, setLoadingAttendance] = useState(false);
  const [savingAttendance, setSavingAttendance] = useState(false);
  const [attendanceError, setAttendanceError] = useState('');

  useEffect(() => {
    fetchEmployee();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (employee) {
      fetchAttendance();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employee, selectedMonth]);

  const fetchEmployee = async () => {
    try {
      const res = await api.get(`/hr/employees/${id}`);
      setEmployee(res.data);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to load employee');
    } finally {
      setLoading(false);
    }
  };

  const fetchAttendance = async () => {
    setLoadingAttendance(true);
    setAttendanceError('');
    try {
      const res = await api.get(`/hr/attendance`, {
        params: { employee_id: id, month: selectedMonth }
      });
      
      // Initialize an array of days for the selected month
      const [yearStr, monthStr] = selectedMonth.split('-');
      const year = parseInt(yearStr);
      const month = parseInt(monthStr) - 1;
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      
      const recordsMap = new Map();
      res.data.forEach((r: any) => {
        recordsMap.set(r.log_date, r);
      });

      const initializedRecords = [];
      for (let i = 1; i <= daysInMonth; i++) {
        const dd = String(i).padStart(2, '0');
        const dateStr = `${yearStr}-${monthStr}-${dd}`;
        if (recordsMap.has(dateStr)) {
          initializedRecords.push(recordsMap.get(dateStr));
        } else {
          initializedRecords.push({
            log_date: dateStr,
            status: 'PRESENT', // default
            shift: 'GENERAL',
            remarks: '',
            isNew: true
          });
        }
      }
      setAttendanceRecords(initializedRecords);
    } catch {
      setAttendanceError('Failed to load attendance');
    } finally {
      setLoadingAttendance(false);
    }
  };

  const handleUpdateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      const payload = { 
        full_name: employee.full_name,
        phone: employee.phone,
        email: employee.email,
        monthly_base_salary: parseFloat(employee.monthly_base_salary),
        status: employee.status
      };
      
      await api.patch(`/hr/employees/${id}`, payload);
      alert('Employee updated successfully');
    } catch (err: any) {
      const msg = err.response?.data?.message;
      setError(Array.isArray(msg) ? msg.join(', ') : (msg || 'Failed to update record.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveAttendance = async () => {
    setSavingAttendance(true);
    setAttendanceError('');

    try {
      // Send the entire month array to backend
      const payload = {
        employee_id: id,
        records: attendanceRecords.map(r => ({
          log_date: r.log_date,
          status: r.status,
          shift: r.shift,
          remarks: r.remarks
        }))
      };
      await api.post(`/hr/attendance/batch`, payload);
      alert('Attendance saved successfully');
      fetchAttendance(); // refresh
    } catch (err: any) {
      const msg = err.response?.data?.message;
      setAttendanceError(Array.isArray(msg) ? msg.join(', ') : (msg || 'Failed to save attendance.'));
    } finally {
      setSavingAttendance(false);
    }
  };

  if (loading) return <div className="p-8 text-slate-500 text-center">Loading...</div>;
  if (!employee) return <div className="p-8 text-red-500 text-center">{error}</div>;

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-slate-900">Employee Details</h1>
        <Link href="/hr" className="text-blue-600 hover:underline font-medium">Back to Employees</Link>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded">
          <p className="font-semibold">Error:</p>
          <p className="text-sm">{error}</p>
        </div>
      )}

      {/* Employee Info Form */}
      <form onSubmit={handleUpdateEmployee} className="bg-white p-6 rounded shadow border border-slate-200 space-y-4">
        <div className="grid grid-cols-3 gap-4 border-b border-slate-100 pb-4 mb-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase">Employee Code</label>
            <div className="text-lg font-mono font-bold text-slate-800">{employee.employee_code}</div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase">Joining Date</label>
            <div className="text-sm font-medium text-slate-800">{employee.joining_date ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(employee.joining_date)) : '-'}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Full Name *</label>
            <input
              type="text"
              value={employee.full_name}
              onChange={(e) => setEmployee({...employee, full_name: e.target.value})}
              className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Status *</label>
            <select
              value={employee.status}
              onChange={(e) => setEmployee({...employee, status: e.target.value})}
              className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="ACTIVE">ACTIVE</option>
              <option value="INACTIVE">INACTIVE</option>
              <option value="TERMINATED">TERMINATED</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Phone</label>
            <input
              type="text"
              value={employee.phone || ''}
              onChange={(e) => setEmployee({...employee, phone: e.target.value})}
              className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
            <input
              type="email"
              value={employee.email || ''}
              onChange={(e) => setEmployee({...employee, email: e.target.value})}
              className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Monthly Base Salary (₹) *</label>
          <input
            type="number"
            step="0.01"
            min="0"
            value={employee.monthly_base_salary}
            onChange={(e) => setEmployee({...employee, monthly_base_salary: e.target.value})}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500 max-w-sm"
            required
          />
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 bg-blue-600 text-white font-medium rounded hover:bg-blue-700 disabled:opacity-50 transition"
          >
            {submitting ? 'Updating...' : 'Update Details'}
          </button>
        </div>
      </form>

      {/* Attendance Section */}
      <div className="bg-white p-6 rounded shadow border border-slate-200">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-bold text-slate-900">Attendance Log</h2>
          <div className="flex items-center gap-4">
            <input 
              type="month" 
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            />
            <button
              onClick={handleSaveAttendance}
              disabled={savingAttendance || loadingAttendance}
              className="px-4 py-2 bg-green-600 text-white font-medium rounded hover:bg-green-700 disabled:opacity-50 transition"
            >
              {savingAttendance ? 'Saving...' : 'Save Month Attendance'}
            </button>
          </div>
        </div>

        {attendanceError && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 text-red-700 rounded">
            {attendanceError}
          </div>
        )}

        {loadingAttendance ? (
          <div className="py-8 text-center text-slate-500">Loading attendance...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-semibold text-slate-700 uppercase">Date</th>
                  <th className="px-4 py-2 text-left text-xs font-semibold text-slate-700 uppercase">Status</th>
                  <th className="px-4 py-2 text-left text-xs font-semibold text-slate-700 uppercase">Shift</th>
                  <th className="px-4 py-2 text-left text-xs font-semibold text-slate-700 uppercase">Remarks</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {attendanceRecords.map((record, index) => (
                  <tr key={record.log_date} className={record.status === 'ABSENT' ? 'bg-red-50' : (record.status === 'HALF_DAY' ? 'bg-yellow-50' : '')}>
                    <td className="px-4 py-2 text-sm font-medium text-slate-800">
                      {new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', weekday: 'short' }).format(new Date(record.log_date))}
                    </td>
                    <td className="px-4 py-2">
                      <select
                        value={record.status}
                        onChange={(e) => {
                          const newRecords = [...attendanceRecords];
                          newRecords[index].status = e.target.value;
                          setAttendanceRecords(newRecords);
                        }}
                        className="border border-slate-300 text-slate-900 bg-white rounded px-2 py-1 text-sm focus:ring-blue-500 focus:border-blue-500"
                      >
                        <option value="PRESENT">PRESENT</option>
                        <option value="HALF_DAY">HALF_DAY</option>
                        <option value="ABSENT">ABSENT</option>
                      </select>
                    </td>
                    <td className="px-4 py-2">
                      <input
                        type="text"
                        value={record.shift || ''}
                        onChange={(e) => {
                          const newRecords = [...attendanceRecords];
                          newRecords[index].shift = e.target.value;
                          setAttendanceRecords(newRecords);
                        }}
                        className="border border-slate-300 text-slate-900 bg-white rounded px-2 py-1 text-sm focus:ring-blue-500 focus:border-blue-500 w-full max-w-[120px]"
                        placeholder="Shift"
                      />
                    </td>
                    <td className="px-4 py-2">
                      <input
                        type="text"
                        value={record.remarks || ''}
                        onChange={(e) => {
                          const newRecords = [...attendanceRecords];
                          newRecords[index].remarks = e.target.value;
                          setAttendanceRecords(newRecords);
                        }}
                        className="border border-slate-300 text-slate-900 bg-white rounded px-2 py-1 text-sm focus:ring-blue-500 focus:border-blue-500 w-full"
                        placeholder="Optional remarks"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
