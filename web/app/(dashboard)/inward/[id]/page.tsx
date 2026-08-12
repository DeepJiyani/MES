/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth/AuthContext';

export default function InwardLotDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const { user } = useAuth();

  const [lot, setLot] = useState<any>(null);
  const [colors, setColors] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Modals state
  const [showPieceModal, setShowPieceModal] = useState(false);
  const [showSplitModal, setShowSplitModal] = useState(false);

  // Piece Form state
  const [pieceNumber, setPieceNumber] = useState('');
  const [grossWeight, setGrossWeight] = useState('');
  const [tareWeight, setTareWeight] = useState('');
  const [measuredLength, setMeasuredLength] = useState('');
  const [pieceSubmitting, setPieceSubmitting] = useState(false);
  const [pieceError, setPieceError] = useState('');

  // Shade Split Form state
  const [selectedColorId, setSelectedColorId] = useState('');
  const [allocatedMeters, setAllocatedMeters] = useState('');
  const [splitSubmitting, setSplitSubmitting] = useState(false);
  const [splitError, setSplitError] = useState('');

  const canMutate = user && ['MILL_MASTER', 'GATE_CLERK'].includes(user.role);

  const fetchLotData = () => {
    setLoading(true);
    api.get(`/inward-lots/${id}`)
      .then((res: any) => {
        setLot(res.data);
        setError('');
      })
      .catch((err: any) => {
        setError(err.response?.data?.message || 'Failed to load lot detail');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (id) {
      fetchLotData();
      api.get('/colors')
        .then((res: any) => setColors(res.data.filter((c: any) => c.is_active !== false)))
        .catch(() => {});
    }
  }, [id]);

  const computedNetWeight = () => {
    const g = parseFloat(grossWeight);
    const t = parseFloat(tareWeight);
    if (!isNaN(g) && !isNaN(t)) {
      const net = g - t;
      return net > 0 ? net.toFixed(3) : 'Invalid (Gross must be > Tare)';
    }
    return '0.000';
  };

  const handleAddPiece = async (e: React.FormEvent) => {
    e.preventDefault();
    setPieceSubmitting(true);
    setPieceError('');

    try {
      await api.post(`/inward-lots/${id}/pieces`, {
        piece_number: pieceNumber.trim(),
        gross_weight_kg: grossWeight,
        tare_weight_kg: tareWeight,
        measured_length_m: measuredLength,
      });

      setShowPieceModal(false);
      setPieceNumber('');
      setGrossWeight('');
      setTareWeight('');
      setMeasuredLength('');
      fetchLotData();
    } catch (err: any) {
      setPieceError(err.response?.data?.message || 'Failed to add piece');
    } finally {
      setPieceSubmitting(false);
    }
  };

  const handleCreateShadeSplit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSplitSubmitting(true);
    setSplitError('');

    try {
      await api.post(`/inward-lots/${id}/shade-splits`, {
        color_id: selectedColorId,
        allocated_meters: allocatedMeters,
      });

      setShowSplitModal(false);
      setSelectedColorId('');
      setAllocatedMeters('');
      fetchLotData();
    } catch (err: any) {
      setSplitError(err.response?.data?.message || 'Failed to create shade split');
    } finally {
      setSplitSubmitting(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading lot details...</div>;
  }

  if (error || !lot) {
    return (
      <div className="p-6">
        <div className="p-4 bg-red-50 text-red-700 rounded border border-red-200 mb-4">{error || 'Lot not found'}</div>
        <Link href="/inward" className="text-blue-600 hover:underline">← Back to Inward Lots</Link>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900 font-mono">{lot.lot_id}</h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
              {lot.status}
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Generated Sample ID: <span className="font-mono font-semibold text-amber-700">{lot.sample_id}</span>
          </p>
        </div>
        <Link href="/inward" className="text-sm text-slate-600 hover:text-slate-900 font-medium">
          ← Back to Inward Lots
        </Link>
      </div>

      {/* Lot Metadata Card */}
      <div className="bg-white rounded-lg shadow border border-slate-200 p-6 grid grid-cols-2 md:grid-cols-4 gap-6">
        <div>
          <span className="text-xs uppercase font-semibold text-slate-400">Stream Type</span>
          <p className="text-sm font-semibold text-slate-900 mt-1">{lot.inward_type}</p>
        </div>
        <div>
          <span className="text-xs uppercase font-semibold text-slate-400">Voucher Reference</span>
          <p className="text-sm font-mono font-semibold text-slate-900 mt-1">{lot.voucher_number || 'N/A'}</p>
        </div>
        <div>
          <span className="text-xs uppercase font-semibold text-slate-400">Total Received</span>
          <p className="text-base font-bold text-slate-900 mt-1">{parseFloat(lot.total_received_meters).toLocaleString()} m</p>
        </div>
        <div>
          <span className="text-xs uppercase font-semibold text-slate-400">Unassigned Balance</span>
          <p className="text-base font-bold text-emerald-700 mt-1">{parseFloat(lot.remaining_unassigned_meters).toLocaleString()} m</p>
        </div>
      </div>

      {/* Grid for Pieces & Shade Splits */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pieces / Rolls Section */}
        <div className="bg-white rounded-lg shadow border border-slate-200 p-6 space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-bold text-slate-900">Physical Pieces / Rolls ({lot.pieces?.length || 0})</h2>
            {canMutate && (
              <button
                onClick={() => setShowPieceModal(true)}
                className="px-3 py-1.5 bg-blue-600 text-white rounded text-xs font-semibold hover:bg-blue-700 transition"
              >
                + Add Piece / Roll
              </button>
            )}
          </div>

          {!lot.pieces || lot.pieces.length === 0 ? (
            <p className="text-sm text-slate-400 py-4 text-center">No pieces logged for this lot yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-slate-600 uppercase">Piece #</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-slate-600 uppercase">Gross / Tare / Net (kg)</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-slate-600 uppercase">Length</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-slate-600 uppercase">Generated Barcode</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {lot.pieces.map((p: any) => (
                    <tr key={p.id}>
                      <td className="px-3 py-2.5 font-semibold text-slate-900">{p.piece_number}</td>
                      <td className="px-3 py-2.5 text-xs text-slate-700">
                        {p.gross_weight_kg} / {p.tare_weight_kg} / <span className="font-bold text-slate-900">{p.net_weight_kg} kg</span>
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-slate-900">{p.measured_length_m} m</td>
                      <td className="px-3 py-2.5 font-mono text-xs text-blue-700 font-semibold">{p.barcode}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Shade Splits Section */}
        <div className="bg-white rounded-lg shadow border border-slate-200 p-6 space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-bold text-slate-900">Shade Splits ({lot.shade_splits?.length || 0})</h2>
            {canMutate && (
              <button
                onClick={() => setShowSplitModal(true)}
                disabled={parseFloat(lot.remaining_unassigned_meters) <= 0}
                className="px-3 py-1.5 bg-emerald-600 text-white rounded text-xs font-semibold hover:bg-emerald-700 transition disabled:opacity-50"
              >
                + Create Shade Split
              </button>
            )}
          </div>

          {!lot.shade_splits || lot.shade_splits.length === 0 ? (
            <p className="text-sm text-slate-400 py-4 text-center">No shade splits created yet. All meters remain unassigned.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-slate-600 uppercase">Shade Code</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-slate-600 uppercase">Allocated Meters</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-slate-600 uppercase">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {lot.shade_splits.map((s: any) => (
                    <tr key={s.id}>
                      <td className="px-3 py-2.5 font-mono text-xs font-bold text-purple-700">{s.shade_code}</td>
                      <td className="px-3 py-2.5 font-semibold text-slate-900">{parseFloat(s.allocated_meters).toLocaleString()} m</td>
                      <td className="px-3 py-2.5">
                        <span className="px-2 py-0.5 text-xs rounded font-semibold bg-amber-100 text-amber-800">{s.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Modal: Add Piece */}
      {showPieceModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Add Piece / Roll</h3>

            {pieceError && <div className="p-3 bg-red-50 text-red-700 text-sm rounded">{pieceError}</div>}

            <form onSubmit={handleAddPiece} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Piece / Roll Number *</label>
                <input
                  type="text"
                  placeholder="e.g. ROLL-01"
                  value={pieceNumber}
                  onChange={(e) => setPieceNumber(e.target.value)}
                  required
                  className="w-full border border-slate-300 rounded px-3 py-1.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Gross Weight (kg) *</label>
                  <input
                    type="number"
                    step="0.001"
                    placeholder="e.g. 52.500"
                    value={grossWeight}
                    onChange={(e) => setGrossWeight(e.target.value)}
                    required
                    className="w-full border border-slate-300 rounded px-3 py-1.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tare Weight (kg) *</label>
                  <input
                    type="number"
                    step="0.001"
                    placeholder="e.g. 2.500"
                    value={tareWeight}
                    onChange={(e) => setTareWeight(e.target.value)}
                    required
                    className="w-full border border-slate-300 rounded px-3 py-1.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Computed Net Weight (read-only)</label>
                <input
                  type="text"
                  readOnly
                  value={computedNetWeight()}
                  className="w-full border border-slate-200 bg-slate-50 text-slate-700 font-semibold rounded px-3 py-1.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Measured Length (m) *</label>
                <input
                  type="number"
                  step="0.001"
                  placeholder="e.g. 100.000"
                  value={measuredLength}
                  onChange={(e) => setMeasuredLength(e.target.value)}
                  required
                  className="w-full border border-slate-300 rounded px-3 py-1.5 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setShowPieceModal(false)}
                  className="px-3 py-1.5 border text-slate-700 rounded text-sm hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pieceSubmitting}
                  className="px-4 py-1.5 bg-blue-600 text-white rounded text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
                >
                  {pieceSubmitting ? 'Saving...' : 'Add Piece'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create Shade Split */}
      {showSplitModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full space-y-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900">Create Shade Split</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Available Unassigned Balance: <span className="font-bold text-emerald-700">{parseFloat(lot.remaining_unassigned_meters).toLocaleString()} m</span>
              </p>
            </div>

            {splitError && <div className="p-3 bg-red-50 text-red-700 text-sm rounded">{splitError}</div>}

            <form onSubmit={handleCreateShadeSplit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Color / Shade *</label>
                <select
                  value={selectedColorId}
                  onChange={(e) => setSelectedColorId(e.target.value)}
                  required
                  className="w-full border border-slate-300 rounded px-3 py-1.5 text-sm bg-white"
                >
                  <option value="">Select Color</option>
                  {colors.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.color_name} ({c.color_code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Allocated Meters *</label>
                <input
                  type="number"
                  step="0.001"
                  max={lot.remaining_unassigned_meters}
                  placeholder={`Max: ${lot.remaining_unassigned_meters}`}
                  value={allocatedMeters}
                  onChange={(e) => setAllocatedMeters(e.target.value)}
                  required
                  className="w-full border border-slate-300 rounded px-3 py-1.5 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setShowSplitModal(false)}
                  className="px-3 py-1.5 border text-slate-700 rounded text-sm hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={splitSubmitting}
                  className="px-4 py-1.5 bg-emerald-600 text-white rounded text-sm font-medium hover:bg-emerald-700 disabled:opacity-50"
                >
                  {splitSubmitting ? 'Allocating...' : 'Allocate Shade Split'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
