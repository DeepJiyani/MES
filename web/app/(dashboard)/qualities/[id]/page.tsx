/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/no-unused-vars */
"use client";
import { useEffect, useState, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { api } from '@/lib/api';
import Link from 'next/link';
import { X } from 'lucide-react';
import { AddNewButton } from '@/components/ui/AddNewButton';

const DEFAULT_FABRIC_TYPES = [
  'Polyester',
  'Cotton',
  'Viscose',
  'Nylon',
  'Silk',
  'Blend',
  'Acrylic',
];

export default function EditQualityPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const [formData, setFormData] = useState<any>({});
  const [fabricTypes, setFabricTypes] = useState<string[]>(DEFAULT_FABRIC_TYPES);
  const [customerScope, setCustomerScope] = useState<'GLOBAL' | 'CUSTOMER_SPECIFIC'>('GLOBAL');
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<string[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [codeValue, setCodeValue] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Add New Fabric Type Modal State
  const [showAddFabricTypeModal, setShowAddFabricTypeModal] = useState(false);
  const [newFabricTypeName, setNewFabricTypeName] = useState('');
  const [newFabricTypeDesc, setNewFabricTypeDesc] = useState('');
  const [newFabricTypeError, setNewFabricTypeError] = useState('');
  const [savingFabricType, setSavingFabricType] = useState(false);

  // Add New Customer Modal State
  const [showAddCustomerModal, setShowAddCustomerModal] = useState(false);
  const [newCustomerCompanyName, setNewCustomerCompanyName] = useState('');
  const [newCustomerBillingAddress, setNewCustomerBillingAddress] = useState('');
  const [newCustomerTaxId, setNewCustomerTaxId] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [newCustomerEmail, setNewCustomerEmail] = useState('');
  const [newCustomerError, setNewCustomerError] = useState('');
  const [savingCustomer, setSavingCustomer] = useState(false);

  const loadFabricTypes = useCallback(async () => {
    try {
      const res = await api.get('/qualities/fabric-types');
      if (Array.isArray(res.data) && res.data.length > 0) {
        const names = res.data.map((item: any) => item.type_name || item.name || item).filter(Boolean);
        setFabricTypes(Array.from(new Set([...DEFAULT_FABRIC_TYPES, ...names])));
      }
    } catch {
      // Keep default fabric types if endpoint fails
    }
  }, []);

  const loadCustomers = useCallback(async () => {
    try {
      const res = await api.get('/customers?all=true');
      const list = Array.isArray(res?.data) ? res.data : (res?.data?.data || []);
      setCustomers(list.filter((c: any) => c.is_active !== false));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadFabricTypes();
    loadCustomers();
  }, [loadFabricTypes, loadCustomers]);

  useEffect(() => {
    if (id) {
      api.get(`/qualities/${id}`)
        .then((res: any) => {
          const data = res.data;
          setCodeValue(data['quality_code'] || '');
          setCustomerScope(data['customer_scope'] === 'CUSTOMER_SPECIFIC' ? 'CUSTOMER_SPECIFIC' : 'GLOBAL');
          setSelectedCustomerIds(Array.isArray(data['customer_ids']) ? data['customer_ids'] : []);
          
          const initialForm: any = {};
          initialForm['quality_name'] = data['quality_name'] || '';
          initialForm['fiber_type'] = data['fiber_type'] || '';
          initialForm['construction'] = data['construction'] || '';
          initialForm['width'] = data['width'] || '';
          initialForm['weight_gsm'] = data['weight_gsm'] || '';
          initialForm['description'] = data['description'] || '';
          setFormData(initialForm);

          if (data['fiber_type']) {
            setFabricTypes((prev) => Array.from(new Set([...prev, data['fiber_type']])));
          }
        })
        .catch((err: any) => {
          setError(err.response?.data?.message || 'Failed to fetch details');
        })
        .finally(() => setLoading(false));
    }
  }, [id]);

  const toggleCustomerSelection = (customerId: string) => {
    setSelectedCustomerIds((prev) =>
      prev.includes(customerId) ? prev.filter((cid) => cid !== customerId) : [...prev, customerId]
    );
  };

  const handleSelectAllFilteredCustomers = () => {
    const filteredIds = filteredCustomers.map((c) => c.id);
    setSelectedCustomerIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
  };

  const handleClearSelectedCustomers = () => {
    setSelectedCustomerIds([]);
  };

  const filteredCustomers = customers.filter((c) => {
    if (!customerSearch.trim()) return true;
    const q = customerSearch.toLowerCase();
    const name = (c.company_name || '').toLowerCase();
    const code = (c.customer_code || '').toLowerCase();
    return name.includes(q) || code.includes(q);
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (customerScope === 'CUSTOMER_SPECIFIC' && selectedCustomerIds.length === 0) {
      setError('Please select at least one customer for a Customer-Specific quality.');
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        ...formData,
        customer_scope: customerScope,
        customer_ids: customerScope === 'CUSTOMER_SPECIFIC' ? selectedCustomerIds : [],
      };
      await api.put(`/qualities/${id}`, payload);
      router.push('/qualities');
    } catch (err: any) {
      if (err.response?.status === 409) {
        setError(err.response.data?.message || 'Conflict / Optimistic Locking error: Record modified by another user.');
      } else if (err.response?.status === 400) {
        const msg = err.response.data?.message;
        setError(Array.isArray(msg) ? msg.join(', ') : (msg || 'Validation failed. Please check inputs.'));
      } else {
        setError(err.response?.data?.message || 'Failed to update record.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  // Fabric Type Modal Handlers
  const handleSaveNewFabricType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFabricTypeName.trim()) {
      setNewFabricTypeError('Fabric type name cannot be empty.');
      return;
    }
    setSavingFabricType(true);
    setNewFabricTypeError('');

    try {
      const res = await api.post('/qualities/fabric-types', {
        type_name: newFabricTypeName.trim(),
        description: newFabricTypeDesc.trim() || undefined,
      });
      const createdName = res.data?.type_name || newFabricTypeName.trim();
      setFabricTypes((prev) => Array.from(new Set([...prev, createdName])));
      setFormData((prev: any) => ({ ...prev, fiber_type: createdName }));
      setShowAddFabricTypeModal(false);
      setNewFabricTypeName('');
      setNewFabricTypeDesc('');
    } catch (err: any) {
      if (err.response?.status === 409) {
        setNewFabricTypeError(err.response.data?.message || `Fabric type "${newFabricTypeName.trim()}" already exists.`);
      } else if (err.response?.status === 400) {
        const msg = err.response.data?.message;
        setNewFabricTypeError(Array.isArray(msg) ? msg.join(', ') : (msg || 'Validation failed.'));
      } else {
        setNewFabricTypeError(err.response?.data?.message || 'Failed to save fabric type.');
      }
    } finally {
      setSavingFabricType(false);
    }
  };

  const handleCancelNewFabricType = () => {
    setShowAddFabricTypeModal(false);
    setNewFabricTypeName('');
    setNewFabricTypeDesc('');
    setNewFabricTypeError('');
  };

  // Create New Customer Modal Handlers
  const handleSaveNewCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustomerCompanyName.trim()) {
      setNewCustomerError('Customer company name is required.');
      return;
    }
    setSavingCustomer(true);
    setNewCustomerError('');

    try {
      const payload: any = {
        company_name: newCustomerCompanyName.trim(),
      };
      if (newCustomerBillingAddress.trim()) payload.billing_address = newCustomerBillingAddress.trim();
      if (newCustomerTaxId.trim()) payload.tax_identifier = newCustomerTaxId.trim();
      if (newCustomerPhone.trim()) payload.phone = newCustomerPhone.trim();
      if (newCustomerEmail.trim()) payload.email = newCustomerEmail.trim();

      const res = await api.post('/customers', payload);
      const created = res.data;

      // Refresh customers and auto-select newly created customer
      setCustomers((prev) => [...prev, created]);
      setSelectedCustomerIds((prev) => Array.from(new Set([...prev, created.id])));
      setShowAddCustomerModal(false);
      setNewCustomerCompanyName('');
      setNewCustomerBillingAddress('');
      setNewCustomerTaxId('');
      setNewCustomerPhone('');
      setNewCustomerEmail('');
    } catch (err: any) {
      if (err.response?.status === 409) {
        setNewCustomerError(err.response.data?.message || 'Conflict: Customer tax identifier or code already exists.');
      } else if (err.response?.status === 400) {
        const msg = err.response.data?.message;
        setNewCustomerError(Array.isArray(msg) ? msg.join(', ') : (msg || 'Validation failed.'));
      } else {
        setNewCustomerError(err.response?.data?.message || 'Failed to create customer.');
      }
    } finally {
      setSavingCustomer(false);
    }
  };

  const handleCancelNewCustomer = () => {
    setShowAddCustomerModal(false);
    setNewCustomerCompanyName('');
    setNewCustomerBillingAddress('');
    setNewCustomerTaxId('');
    setNewCustomerPhone('');
    setNewCustomerEmail('');
    setNewCustomerError('');
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading details...</div>;
  }

  return (
    <div className="p-4 sm:p-6 max-w-2xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Edit Quality</h1>
        <Link href="/qualities" className="text-blue-600 hover:underline font-medium">Back to Qualities</Link>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg">
          <p className="font-semibold text-red-800">Error updating record:</p>
          <p className="text-sm">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white p-4 sm:p-6 rounded-xl shadow-xs border border-slate-200 space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">quality code (Read-Only)</label>
          <input
            type="text"
            value={codeValue}
            disabled
            readOnly
            className="w-full border border-slate-300 bg-slate-100 text-slate-600 rounded-lg p-2.5 cursor-not-allowed font-mono text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">quality name *</label>
          <input
            type="text"
            name="quality_name"
            value={formData['quality_name'] || ''}
            onChange={handleChange}
            placeholder="e.g. Premium Cotton Cambric 60s"
            className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            required
          />
        </div>

        {/* Customer Scope Radio Buttons */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Customer Scope *</label>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <label
              className={`flex items-center gap-2 p-3 rounded-lg border cursor-pointer transition text-sm ${
                customerScope === 'GLOBAL'
                  ? 'border-blue-500 bg-blue-50/50 text-blue-900 font-semibold'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <input
                type="radio"
                name="customerScope"
                value="GLOBAL"
                checked={customerScope === 'GLOBAL'}
                onChange={() => setCustomerScope('GLOBAL')}
                className="text-blue-600 focus:ring-blue-500"
              />
              <div>
                <div>Global</div>
                <div className="text-[11px] font-normal text-slate-500">Available to all customers</div>
              </div>
            </label>

            <label
              className={`flex items-center gap-2 p-3 rounded-lg border cursor-pointer transition text-sm ${
                customerScope === 'CUSTOMER_SPECIFIC'
                  ? 'border-blue-500 bg-blue-50/50 text-blue-900 font-semibold'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <input
                type="radio"
                name="customerScope"
                value="CUSTOMER_SPECIFIC"
                checked={customerScope === 'CUSTOMER_SPECIFIC'}
                onChange={() => setCustomerScope('CUSTOMER_SPECIFIC')}
                className="text-blue-600 focus:ring-blue-500"
              />
              <div>
                <div>Customer Specific</div>
                <div className="text-[11px] font-normal text-slate-500">Restricted to assigned customers</div>
              </div>
            </label>
          </div>
        </div>

        {/* Customer Specific Multi-Select Section */}
        {customerScope === 'CUSTOMER_SPECIFIC' && (
          <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 space-y-3 animate-in fade-in duration-150">
            <div className="flex justify-between items-center">
              <div>
                <label className="block text-sm font-semibold text-slate-800">
                  Assign Customers *{' '}
                  <span className="text-xs font-normal text-slate-500">
                    ({selectedCustomerIds.length} selected)
                  </span>
                </label>
                <p className="text-[11px] text-slate-500">
                  Select one or more customers who are authorized to use this quality.
                </p>
              </div>

              <AddNewButton
                onAddNew={() => {
                  setNewCustomerError('');
                  setNewCustomerCompanyName('');
                  setNewCustomerBillingAddress('');
                  setNewCustomerTaxId('');
                  setNewCustomerPhone('');
                  setNewCustomerEmail('');
                  setShowAddCustomerModal(true);
                }}
                allowedRoles={['MILL_MASTER', 'GATE_CLERK']}
                label="+ Create New Customer"
              />
            </div>

            {/* Customer Search & Quick Actions */}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="Search customers by name or code..."
                className="w-full border border-slate-300 text-slate-900 bg-white rounded px-2.5 py-1.5 text-xs focus:ring-1 focus:ring-blue-500 focus:border-blue-500 shadow-2xs"
              />
              {filteredCustomers.length > 0 && (
                <button
                  type="button"
                  onClick={handleSelectAllFilteredCustomers}
                  className="text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap px-2 py-1 bg-white border border-slate-200 rounded hover:bg-slate-50 transition cursor-pointer"
                >
                  Select All
                </button>
              )}
              {selectedCustomerIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearSelectedCustomers}
                  className="text-xs font-medium text-slate-600 hover:text-slate-800 whitespace-nowrap px-2 py-1 bg-white border border-slate-200 rounded hover:bg-slate-50 transition cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            {/* Customer Checkbox List */}
            <div className="max-h-48 overflow-y-auto border border-slate-200 bg-white rounded-lg divide-y divide-slate-100">
              {filteredCustomers.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500">
                  {customers.length === 0
                    ? 'No customers found. Click "+ Create New Customer" above to add one.'
                    : 'No matching customers found for your search query.'}
                </div>
              ) : (
                filteredCustomers.map((customer) => {
                  const isSelected = selectedCustomerIds.includes(customer.id);
                  return (
                    <label
                      key={customer.id}
                      className={`flex items-center gap-2.5 px-3 py-2 text-xs cursor-pointer hover:bg-slate-50 transition ${
                        isSelected ? 'bg-blue-50/40 text-blue-950 font-medium' : 'text-slate-700'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleCustomerSelection(customer.id)}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span className="flex-1 truncate">
                        {customer.company_name}{' '}
                        <span className="text-[10px] text-slate-400 font-mono">({customer.customer_code})</span>
                      </span>
                    </label>
                  );
                })
              )}
            </div>

            {selectedCustomerIds.length === 0 && (
              <p className="text-xs font-medium text-amber-700">
                * Please select at least one customer to save as Customer Specific.
              </p>
            )}
          </div>
        )}

        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="block text-sm font-medium text-slate-700 capitalize">fabric type</label>
            <AddNewButton
              onAddNew={() => {
                setNewFabricTypeError('');
                setNewFabricTypeName('');
                setNewFabricTypeDesc('');
                setShowAddFabricTypeModal(true);
              }}
              allowedRoles={['MILL_MASTER', 'PRODUCTION_PLANNER', 'GATE_CLERK']}
              label="+ Add New Fabric Type"
            />
          </div>
          <select
            name="fiber_type"
            value={formData['fiber_type'] || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="">-- Select fabric type --</option>
            {fabricTypes.map((ft) => (
              <option key={ft} value={ft}>
                {ft}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">construction</label>
          <input
            type="text"
            name="construction"
            value={formData['construction'] || ''}
            onChange={handleChange}
            placeholder="e.g. 92x88 / 40x40"
            className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">width</label>
          <input
            type="number"
            name="width"
            value={formData['width'] || ''}
            onChange={handleChange}
            placeholder="e.g. 58"
            className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">weight gsm</label>
          <input
            type="number"
            name="weight_gsm"
            value={formData['weight_gsm'] || ''}
            onChange={handleChange}
            placeholder="e.g. 180"
            className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">description</label>
          <input
            type="text"
            name="description"
            value={formData['description'] || ''}
            onChange={handleChange}
            placeholder="e.g. Suitable for reactive and disperse dyeing"
            className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>

        <div className="pt-4 flex flex-col-reverse sm:flex-row gap-3 sm:gap-4">
          <Link
            href="/qualities"
            className="px-5 py-2.5 bg-white hover:bg-slate-50 text-slate-700 font-semibold rounded-lg border border-slate-300 shadow-2xs text-center w-full transition"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg shadow-xs w-full disabled:opacity-50 transition"
          >
            {submitting ? 'Saving Changes...' : 'Update Quality'}
          </button>
        </div>
      </form>

      {/* Modal: Add New Fabric Type */}
      {showAddFabricTypeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4 border-b pb-3">
              <h2 className="text-lg font-bold text-slate-900">New Fabric Type</h2>
              <button
                type="button"
                onClick={handleCancelNewFabricType}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {newFabricTypeError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg font-medium">
                {newFabricTypeError}
              </div>
            )}

            <form onSubmit={handleSaveNewFabricType} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Fabric Type Name *
                </label>
                <input
                  type="text"
                  value={newFabricTypeName}
                  onChange={(e) => setNewFabricTypeName(e.target.value)}
                  placeholder="e.g. Special Technical Fabric, Modal, Rayon, Linen"
                  autoFocus
                  required
                  maxLength={64}
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  value={newFabricTypeDesc}
                  onChange={(e) => setNewFabricTypeDesc(e.target.value)}
                  placeholder="e.g. High tensile strength synthetic fiber"
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleCancelNewFabricType}
                  className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 font-semibold rounded-lg border border-slate-300 text-xs sm:text-sm transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingFabricType || !newFabricTypeName.trim()}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs sm:text-sm shadow-xs transition disabled:opacity-50"
                >
                  {savingFabricType ? 'Saving...' : 'Save Fabric Type'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add New Customer */}
      {showAddCustomerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-lg w-full p-6 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4 border-b pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Create New Customer</h2>
                <p className="text-xs text-slate-500">Add a new customer to assign to this fabric quality</p>
              </div>
              <button
                type="button"
                onClick={handleCancelNewCustomer}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {newCustomerError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg font-medium">
                {newCustomerError}
              </div>
            )}

            <form onSubmit={handleSaveNewCustomer} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Customer / Company Name *
                </label>
                <input
                  type="text"
                  value={newCustomerCompanyName}
                  onChange={(e) => setNewCustomerCompanyName(e.target.value)}
                  placeholder="e.g. Acme Textiles Ltd"
                  autoFocus
                  required
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Billing Address (Optional)
                </label>
                <input
                  type="text"
                  value={newCustomerBillingAddress}
                  onChange={(e) => setNewCustomerBillingAddress(e.target.value)}
                  placeholder="e.g. 102 Textile Market, Ring Road, Surat"
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tax ID / GSTIN (Optional)
                  </label>
                  <input
                    type="text"
                    value={newCustomerTaxId}
                    onChange={(e) => setNewCustomerTaxId(e.target.value)}
                    placeholder="e.g. 24AAAAA0000A1Z5"
                    className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Phone (Optional)
                  </label>
                  <input
                    type="text"
                    value={newCustomerPhone}
                    onChange={(e) => setNewCustomerPhone(e.target.value)}
                    placeholder="e.g. +91 9876543210"
                    className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Email (Optional)
                </label>
                <input
                  type="email"
                  value={newCustomerEmail}
                  onChange={(e) => setNewCustomerEmail(e.target.value)}
                  placeholder="e.g. accounts@acmetextiles.com"
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleCancelNewCustomer}
                  className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 font-semibold rounded-lg border border-slate-300 text-xs sm:text-sm transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCustomer || !newCustomerCompanyName.trim()}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs sm:text-sm shadow-xs transition disabled:opacity-50"
                >
                  {savingCustomer ? 'Saving...' : 'Save & Select Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
