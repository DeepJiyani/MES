/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { useState, useEffect, Suspense, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import Link from 'next/link';
import { AddNewButton } from '@/components/ui/AddNewButton';
import { useFormStatePreservation } from '@/lib/hooks/useFormStatePreservation';

interface OutwardFormState {
  formData: any;
  items: any[];
}

function NewOutwardBillContent() {
  const router = useRouter();

  const [customers, setCustomers] = useState<any[]>([]);
  const [lots, setLots] = useState<any[]>([]);
  const [programs, setPrograms] = useState<any[]>([]);
  
  const [formData, setFormData] = useState<any>({
    customer_id: '',
    dispatch_date: new Date().toISOString().split('T')[0],
    billing_unit: 'METER',
    configured_margin_percent: '0'
  });
  
  const [items, setItems] = useState<any[]>([{ program_id: '', rate: '', quantity_meters: '', quantity_kg: '' }]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleRestore = useCallback((restored: OutwardFormState) => {
    if (restored.formData) setFormData(restored.formData);
    if (restored.items && Array.isArray(restored.items)) setItems(restored.items);
  }, []);

  const { navigateToCreate } = useFormStatePreservation<OutwardFormState>({
    formKey: 'outward_new',
    onRestore: handleRestore,
  });

  const getCurrentFormState = (): OutwardFormState => ({
    formData,
    items,
  });

  useEffect(() => {
    const getList = (r: any) => (Array.isArray(r?.data) ? r.data : (r?.data?.data || []));
    Promise.all([
      api.get('/customers?all=true'),
      api.get('/inward?all=true'),
      api.get('/programs?status=FINAL_INSPECTION&all=true')
    ]).then(([cRes, lRes, pRes]) => {
      setCustomers(getList(cRes));
      setLots(getList(lRes));
      setPrograms(getList(pRes));
    }).catch(err => {
      console.error('Failed to load initial data', err);
    });
  }, []);

  // Filter programs based on selected customer
  const getAvailablePrograms = () => {
    if (!formData.customer_id) return [];
    
    // Find lots belonging to this customer
    const customerLots = lots.filter(l => l.customer_id === formData.customer_id).map(l => l.id);
    
    // Find programs belonging to these lots
    return programs.filter(p => customerLots.includes(p.lot_id));
  };

  const handleAddItem = () => {
    setItems([...items, { program_id: '', rate: '', quantity_meters: '', quantity_kg: '' }]);
  };

  const handleRemoveItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const handleItemChange = (index: number, field: string, value: string) => {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], [field]: value };
    setItems(newItems);
  };

  const calculateSubtotal = () => {
    return items.reduce((sum, item) => {
      const rate = parseFloat(item.rate) || 0;
      const qty = formData.billing_unit === 'METER' 
        ? (parseFloat(item.quantity_meters) || 0)
        : (parseFloat(item.quantity_kg) || 0);
      return sum + (rate * qty);
    }, 0);
  };

  const calculateTotal = () => {
    const subtotal = calculateSubtotal();
    const margin = parseFloat(formData.configured_margin_percent) || 0;
    return subtotal + (subtotal * (margin / 100));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      const payload = {
        customer_id: formData.customer_id,
        dispatch_date: formData.dispatch_date,
        billing_unit: formData.billing_unit,
        configured_margin_percent: parseFloat(formData.configured_margin_percent) || 0,
        items: items.map(item => ({
          program_id: item.program_id,
          rate: parseFloat(item.rate),
          quantity_meters: item.quantity_meters ? parseFloat(item.quantity_meters) : undefined,
          quantity_kg: item.quantity_kg ? parseFloat(item.quantity_kg) : undefined
        }))
      };

      const res = await api.post('/outward-bills', payload);
      router.push(`/outward/${res.data.id}`);
    } catch (err: any) {
      if (err.response?.data?.message) {
        setError(Array.isArray(err.response.data.message) ? err.response.data.message.join(', ') : err.response.data.message);
      } else {
        setError('Failed to generate outward dispatch note');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">New Outward Dispatch Note</h1>
          <p className="text-sm text-slate-500">Generate dispatch clearance and billing invoice</p>
        </div>
        <Link href="/outward" className="text-blue-600 hover:underline font-medium">Back to Dispatch Notes</Link>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 text-red-700 rounded">
          <p className="font-semibold text-red-800">Error:</p>
          <p className="text-sm">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white p-6 rounded shadow border border-slate-200 space-y-6">
        
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pb-6 border-b border-slate-100">
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="block text-sm font-medium text-slate-700">Customer *</label>
              <AddNewButton
                onAddNew={() => navigateToCreate('/customers/new', 'formData.customer_id', getCurrentFormState())}
                allowedRoles={['MILL_MASTER', 'DISPATCH_BILLING', 'GATE_CLERK']}
              />
            </div>
            <select
              value={formData.customer_id}
              onChange={(e) => {
                setFormData({ ...formData, customer_id: e.target.value });
                setItems([{ program_id: '', rate: '', quantity_meters: '', quantity_kg: '' }]);
              }}
              className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
              required
            >
              <option value="" disabled>Select Customer</option>
              {customers.map(c => <option key={c.id} value={c.id}>{c.company_name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Dispatch Date *</label>
            <input
              type="date"
              value={formData.dispatch_date}
              onChange={(e) => setFormData({ ...formData, dispatch_date: e.target.value })}
              className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Billing Unit *</label>
            <select
              value={formData.billing_unit}
              onChange={(e) => setFormData({ ...formData, billing_unit: e.target.value })}
              className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
              required
            >
              <option value="METER">METER</option>
              <option value="KG">KG</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Margin (%)</label>
            <input
              type="number"
              step="0.1"
              value={formData.configured_margin_percent}
              onChange={(e) => setFormData({ ...formData, configured_margin_percent: e.target.value })}
              className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        </div>

        <div>
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-semibold text-slate-900">Line Items</h2>
            <button
              type="button"
              onClick={handleAddItem}
              disabled={!formData.customer_id}
              className="px-3 py-1.5 bg-blue-50 text-blue-600 border border-blue-200 rounded text-sm font-medium hover:bg-blue-100 disabled:opacity-50"
            >
              + Add Item
            </button>
          </div>

          <div className="space-y-4">
            {items.map((item, idx) => (
              <div key={idx} className="flex gap-4 items-center bg-slate-50 p-4 rounded border border-slate-200">
                <div className="flex-1">
                  <label className="block text-xs font-medium text-slate-600 mb-1">Program / Lot</label>
                  <select
                    value={item.program_id}
                    onChange={(e) => handleItemChange(idx, 'program_id', e.target.value)}
                    className="w-full border border-slate-300 bg-white text-slate-900 rounded p-2 text-sm"
                    required
                  >
                    <option value="" disabled>Select Completed Program</option>
                    {getAvailablePrograms().map(p => (
                      <option key={p.id} value={p.id}>
                        {p.program_id} (Shade: {p.shade_code})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="w-32">
                  <label className="block text-xs font-medium text-slate-600 mb-1">Rate (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Rate"
                    value={item.rate}
                    onChange={(e) => handleItemChange(idx, 'rate', e.target.value)}
                    className="w-full border border-slate-300 bg-white text-slate-900 rounded p-2 text-sm"
                    required
                  />
                </div>

                {formData.billing_unit === 'METER' ? (
                  <div className="w-36">
                    <label className="block text-xs font-medium text-slate-600 mb-1">Qty (Meters)</label>
                    <input
                      type="number"
                      step="0.001"
                      placeholder="Meters"
                      value={item.quantity_meters}
                      onChange={(e) => handleItemChange(idx, 'quantity_meters', e.target.value)}
                      className="w-full border border-slate-300 bg-white text-slate-900 rounded p-2 text-sm"
                      required
                    />
                  </div>
                ) : (
                  <div className="w-36">
                    <label className="block text-xs font-medium text-slate-600 mb-1">Qty (KG)</label>
                    <input
                      type="number"
                      step="0.001"
                      placeholder="KG"
                      value={item.quantity_kg}
                      onChange={(e) => handleItemChange(idx, 'quantity_kg', e.target.value)}
                      className="w-full border border-slate-300 bg-white text-slate-900 rounded p-2 text-sm"
                      required
                    />
                  </div>
                )}

                <div className="w-32 text-right">
                  <span className="block text-xs font-medium text-slate-400 mb-1">Total</span>
                  <span className="text-sm font-semibold text-slate-700">
                    ₹{((parseFloat(item.rate) || 0) * (parseFloat(formData.billing_unit === 'METER' ? item.quantity_meters : item.quantity_kg) || 0)).toFixed(2)}
                  </span>
                </div>

                {items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveItem(idx)}
                    className="text-red-500 hover:text-red-700 p-2 mt-4"
                  >
                    ✕
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end pt-4 border-t border-slate-100">
          <div className="w-64 space-y-2">
            <div className="flex justify-between text-sm text-slate-600">
              <span>Subtotal:</span>
              <span>₹{calculateSubtotal().toFixed(2)}</span>
            </div>
            {parseFloat(formData.configured_margin_percent) > 0 && (
              <div className="flex justify-between text-sm text-slate-600">
                <span>Margin ({formData.configured_margin_percent}%):</span>
                <span>₹{(calculateTotal() - calculateSubtotal()).toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between text-lg font-bold text-slate-900 border-t border-slate-200 pt-2">
              <span>Grand Total:</span>
              <span>₹{calculateTotal().toFixed(2)}</span>
            </div>
          </div>
        </div>

        <div className="flex gap-4">
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 px-4 py-2 bg-blue-600 text-white font-medium rounded hover:bg-blue-700 disabled:opacity-50 transition"
          >
            {submitting ? 'Generating Note...' : 'Create Outward Dispatch Note'}
          </button>
          <Link
            href="/outward"
            className="px-6 py-2 bg-slate-100 text-slate-700 font-medium rounded hover:bg-slate-200 transition border border-slate-300"
          >
            Cancel
          </Link>
        </div>

      </form>
    </div>
  );
}

export default function NewOutwardBillPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500">Loading dispatch form...</div>}>
      <NewOutwardBillContent />
    </Suspense>
  );
}
