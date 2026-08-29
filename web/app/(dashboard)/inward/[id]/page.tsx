/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState, Suspense, useCallback, useRef } from 'react';
import { api } from '@/lib/api';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth/AuthContext';
import { CheckCircle2, AlertCircle, Edit2, Trash2, Plus, X, Layers, ChevronDown, ChevronUp } from 'lucide-react';
import { useFormStatePreservation } from '@/lib/hooks/useFormStatePreservation';
import { AddNewButton } from '@/components/ui/AddNewButton';

interface SplitRow {
  piece_number: string;
  gross_weight_kg: string;
  tare_weight_kg: string;
  measured_length_m: string;
}

function isValidHexColor(val?: string): boolean {
  if (!val) return false;
  const clean = val.trim().replace(/^#/, '');
  return /^[0-9A-Fa-f]{6}$/.test(clean) || /^[0-9A-Fa-f]{3}$/.test(clean);
}

function getSwatchColor(colorCode?: string): string {
  if (!colorCode) return '#CBD5E1';
  const clean = colorCode.trim();
  if (isValidHexColor(clean)) {
    return clean.startsWith('#') ? clean : `#${clean}`;
  }
  if (/^(rgb|hsl)/i.test(clean)) {
    return clean;
  }
  return '#CBD5E1';
}

function formatColorLabel(color: { color_name: string; color_code?: string }): string {
  const name = color.color_name || 'Unnamed Color';
  if (!color.color_code) {
    return name;
  }
  const code = color.color_code.trim();
  if (isValidHexColor(code)) {
    const formattedHex = code.startsWith('#') ? code.toUpperCase() : `#${code.toUpperCase()}`;
    return `${name} (${formattedHex})`;
  }
  if (!code.startsWith('CLR-') && !/^[0-9a-f-]{36}$/i.test(code)) {
    return `${name} (${code})`;
  }
  return name;
}

interface ColorSelectDropdownProps {
  colors: any[];
  selectedColorId: string;
  onChange: (colorId: string) => void;
  onAddNewColor: () => void;
}

function ColorSelectDropdown({
  colors,
  selectedColorId,
  onChange,
  onAddNewColor,
}: ColorSelectDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const selectedColor = colors.find((c) => c.id === selectedColorId);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full border rounded px-3 py-2 text-xs bg-white text-left flex items-center justify-between transition focus:outline-none focus:ring-2 focus:ring-blue-500 ${
          isOpen ? 'border-blue-500 ring-2 ring-blue-100' : 'border-slate-300 hover:border-slate-400'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {selectedColor ? (
            <>
              <span
                className="w-3.5 h-3.5 rounded-full border border-slate-300 shadow-2xs shrink-0"
                style={{ backgroundColor: getSwatchColor(selectedColor.color_code) }}
              />
              <span className="font-medium text-slate-900 truncate">
                {formatColorLabel(selectedColor)}
              </span>
            </>
          ) : (
            <span className="text-slate-500">-- Select Target Color --</span>
          )}
        </div>
        <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute z-50 mt-1 w-full bg-white rounded-lg shadow-xl border border-slate-200 py-1 max-h-60 overflow-y-auto text-xs animate-in fade-in duration-100">
          <div
            onClick={() => {
              onChange('');
              setIsOpen(false);
            }}
            className={`px-3 py-2 cursor-pointer transition text-slate-500 hover:bg-slate-50 ${
              !selectedColorId ? 'bg-slate-50 font-medium text-slate-800' : ''
            }`}
          >
            -- Select Target Color --
          </div>

          {colors.map((c) => {
            const isSelected = c.id === selectedColorId;
            return (
              <div
                key={c.id}
                onClick={() => {
                  onChange(c.id);
                  setIsOpen(false);
                }}
                className={`flex items-center justify-between px-3 py-2 cursor-pointer transition select-none ${
                  isSelected
                    ? 'bg-blue-50 text-blue-900 font-semibold'
                    : 'hover:bg-slate-50 text-slate-800'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-slate-300 shadow-2xs shrink-0"
                    style={{ backgroundColor: getSwatchColor(c.color_code) }}
                  />
                  <span className="truncate">{c.color_name}</span>
                  {c.color_code && isValidHexColor(c.color_code) && (
                    <span className="text-slate-400 font-mono text-[11px] shrink-0">
                      ({c.color_code.startsWith('#') ? c.color_code.toUpperCase() : `#${c.color_code.toUpperCase()}`})
                    </span>
                  )}
                </div>
                {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
              </div>
            );
          })}

          <div
            onClick={() => {
              setIsOpen(false);
              onAddNewColor();
            }}
            className="flex items-center gap-2 px-3 py-2 border-t border-slate-100 text-blue-600 font-semibold hover:bg-blue-50 cursor-pointer transition mt-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Add New Color</span>
          </div>
        </div>
      )}
    </div>
  );
}

function InwardLotDetailContent() {
  const params = useParams();
  const id = params.id as string;

  const { user } = useAuth();

  const [lot, setLot] = useState<any>(null);
  const [colors, setColors] = useState<any[]>([]);
  const [recipes, setRecipes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Track expanded child lot cards in parent view (default all open)
  const [expandedChildren, setExpandedChildren] = useState<Record<string, boolean>>({});

  // Active target lot for modals (either a child lot or the standalone lot)
  const [activeChildLot, setActiveChildLot] = useState<any>(null);

  // Initial Registration Modal State
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [registerMode, setRegisterMode] = useState<'single' | 'split'>('single');

  // Single Full Roll state
  const [singlePieceNumber, setSinglePieceNumber] = useState('ROLL-01');
  const [singleGrossWeight, setSingleGrossWeight] = useState('');
  const [singleTareWeight, setSingleTareWeight] = useState('2.000');
  const [singleSubmitting, setSingleSubmitting] = useState(false);
  const [singleError, setSingleError] = useState('');

  // Split Multiple Rolls state
  const [splitRows, setSplitRows] = useState<SplitRow[]>([
    { piece_number: 'ROLL-01', gross_weight_kg: '', tare_weight_kg: '2.000', measured_length_m: '' },
    { piece_number: 'ROLL-02', gross_weight_kg: '', tare_weight_kg: '2.000', measured_length_m: '' },
  ]);
  const [splitSubmitting, setSplitSubmitting] = useState(false);
  const [splitBatchError, setSplitBatchError] = useState('');

  // Modals state for existing operations
  const [showAddPieceModal, setShowAddPieceModal] = useState(false);
  const [showEditPieceModal, setShowEditPieceModal] = useState(false);
  const [showShadeSplitModal, setShowShadeSplitModal] = useState(false);
  const [showEditShadeSplitModal, setShowEditShadeSplitModal] = useState(false);

  // Add Individual Piece Form state
  const [addPieceNumber, setAddPieceNumber] = useState('');
  const [addGrossWeight, setAddGrossWeight] = useState('');
  const [addTareWeight, setAddTareWeight] = useState('2.000');
  const [addMeasuredLength, setAddMeasuredLength] = useState('');
  const [addPieceSubmitting, setAddPieceSubmitting] = useState(false);
  const [addPieceError, setAddPieceError] = useState('');

  // Edit Piece Form state
  const [editingPiece, setEditingPiece] = useState<any>(null);
  const [editPieceNumber, setEditPieceNumber] = useState('');
  const [editGrossWeight, setEditGrossWeight] = useState('');
  const [editTareWeight, setEditTareWeight] = useState('');
  const [editMeasuredLength, setEditMeasuredLength] = useState('');
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState('');

  // Create Shade Split Form state with Whole-Roll Allocation
  const [selectedRecipeId, setSelectedRecipeId] = useState('');
  const [selectedColorId, setSelectedColorId] = useState('');
  const [selectedRollIds, setSelectedRollIds] = useState<string[]>([]);
  const [shadeSplitSubmitting, setShadeSplitSubmitting] = useState(false);
  const [shadeSplitError, setShadeSplitError] = useState('');

  // Edit Shade Split Form state
  const [editingShadeSplit, setEditingShadeSplit] = useState<any>(null);
  const [editSelectedColorId, setEditSelectedColorId] = useState('');
  const [editSelectedRollIds, setEditSelectedRollIds] = useState<string[]>([]);
  const [editShadeSplitSubmitting, setEditShadeSplitSubmitting] = useState(false);
  const [editShadeSplitError, setEditShadeSplitError] = useState('');

  const handleRestoreShadeSplit = useCallback((restored: any, targetKey?: string, createdEntityId?: string) => {
    if (restored.activeChildLot) {
      setActiveChildLot(restored.activeChildLot);
    } else if (restored.activeChildLotId && lot) {
      const targetLot = (lot.children || []).find((c: any) => c.id === restored.activeChildLotId) || (lot.id === restored.activeChildLotId ? lot : null);
      if (targetLot) setActiveChildLot(targetLot);
    }
    if (restored.showShadeSplitModal !== undefined) setShowShadeSplitModal(restored.showShadeSplitModal);
    if (restored.selectedRollIds !== undefined) setSelectedRollIds(restored.selectedRollIds);

    if (createdEntityId) {
      if (targetKey === 'selectedColorId') {
        setSelectedColorId(createdEntityId);
        if (restored.selectedRecipeId !== undefined) setSelectedRecipeId(restored.selectedRecipeId);
      } else if (targetKey === 'selectedRecipeId') {
        setSelectedRecipeId(createdEntityId);
        if (restored.selectedColorId !== undefined) setSelectedColorId(restored.selectedColorId);
      }
    } else {
      if (restored.selectedColorId !== undefined) setSelectedColorId(restored.selectedColorId);
      if (restored.selectedRecipeId !== undefined) setSelectedRecipeId(restored.selectedRecipeId);
    }

    // Refresh colors and recipes so newly created records are loaded into dropdowns
    api.get('/colors')
      .then((res: any) => setColors((res.data || []).filter((c: any) => c.is_active !== false)))
      .catch(() => {});
    api.get('/recipes')
      .then((res: any) => setRecipes(res.data || []))
      .catch(() => {});
  }, [lot]);

  const { navigateToCreate } = useFormStatePreservation({
    formKey: `inward_lot_${id}_shade_split`,
    onRestore: handleRestoreShadeSplit,
  });

  const handleAddNewColor = () => {
    const currentFormState = {
      activeChildLot,
      activeChildLotId: activeChildLot?.id,
      showShadeSplitModal: true,
      selectedRollIds,
      selectedColorId,
      selectedRecipeId,
    };
    navigateToCreate('/colors/new', 'selectedColorId', currentFormState);
  };

  const handleAddNewRecipe = () => {
    const currentFormState = {
      activeChildLot,
      activeChildLotId: activeChildLot?.id,
      showShadeSplitModal: true,
      selectedRollIds,
      selectedColorId,
      selectedRecipeId,
    };
    const queryParams = new URLSearchParams();
    if (lot?.customer_id) queryParams.set('customerId', lot.customer_id);
    if (lot?.weaver_id) queryParams.set('weaverId', lot.weaver_id);
    if (activeChildLot?.quality_id) queryParams.set('qualityId', activeChildLot.quality_id);
    if (id) queryParams.set('fromInwardId', id);

    navigateToCreate(`/lab/new?${queryParams.toString()}`, 'selectedRecipeId', currentFormState);
  };

  const canMutate = user && ['MILL_MASTER', 'GATE_CLERK'].includes(user.role);

  const fetchLotData = useCallback(() => {
    setLoading(true);
    api.get(`/inward-lots/${id}`)
      .then((res: any) => {
        setLot(res.data);
        setError('');
        if (res.data?.children && Array.isArray(res.data.children)) {
          const exp: Record<string, boolean> = {};
          res.data.children.forEach((c: any) => { exp[c.id] = true; });
          setExpandedChildren(exp);
        }
      })
      .catch((err: any) => {
        setError(err.response?.data?.message || 'Failed to load lot detail');
      })
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (id) {
      fetchLotData();
      api.get('/colors')
        .then((res: any) => setColors((res.data || []).filter((c: any) => c.is_active !== false)))
        .catch(() => {});
      api.get('/recipes')
        .then((res: any) => setRecipes(res.data || []))
        .catch(() => {});
    }
  }, [id, fetchLotData]);

  // Synchronize color selection when a recipe is chosen
  useEffect(() => {
    if (selectedRecipeId && recipes.length > 0) {
      const matched = recipes.find((r) => r.id === selectedRecipeId);
      if (matched && matched.color_id) {
        setSelectedColorId((prev) => prev || matched.color_id);
      }
    }
  }, [selectedRecipeId, recipes]);

  const toggleChildExpansion = (childId: string) => {
    setExpandedChildren((prev) => ({ ...prev, [childId]: !prev[childId] }));
  };

  const openRegisterModalForTarget = (target: any) => {
    setActiveChildLot(target);
    setSinglePieceNumber('ROLL-01');
    setSingleGrossWeight('');
    setSingleTareWeight('2.000');
    setSingleError('');

    const targetMeters = parseFloat(target.total_received_meters || '0');
    const half = (targetMeters / 2).toFixed(3);
    setSplitRows([
      { piece_number: 'ROLL-01', gross_weight_kg: '', tare_weight_kg: '2.000', measured_length_m: half },
      { piece_number: 'ROLL-02', gross_weight_kg: '', tare_weight_kg: '2.000', measured_length_m: (targetMeters - parseFloat(half)).toFixed(3) },
    ]);
    setSplitBatchError('');
    setShowRegisterModal(true);
  };

  const handleSingleRollSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChildLot) return;
    const g = parseFloat(singleGrossWeight);
    const t = parseFloat(singleTareWeight);
    if (isNaN(g) || isNaN(t) || g - t <= 0) {
      setSingleError('Gross weight must be greater than tare weight');
      return;
    }

    setSingleSubmitting(true);
    setSingleError('');

    try {
      await api.post(`/inward-lots/${activeChildLot.id}/pieces`, {
        piece_number: singlePieceNumber.trim(),
        gross_weight_kg: singleGrossWeight,
        tare_weight_kg: singleTareWeight,
        measured_length_m: parseFloat(activeChildLot.total_received_meters).toFixed(3),
      });

      setShowRegisterModal(false);
      fetchLotData();
    } catch (err: any) {
      setSingleError(err.response?.data?.message || 'Failed to register piece');
    } finally {
      setSingleSubmitting(false);
    }
  };

  const handleAddSplitRow = () => {
    const nextIdx = splitRows.length + 1;
    const pad = nextIdx < 10 ? `0${nextIdx}` : `${nextIdx}`;
    setSplitRows([
      ...splitRows,
      { piece_number: `ROLL-${pad}`, gross_weight_kg: '', tare_weight_kg: '2.000', measured_length_m: '' },
    ]);
  };

  const handleRemoveSplitRow = (index: number) => {
    if (splitRows.length <= 2) return;
    setSplitRows(splitRows.filter((_, i) => i !== index));
  };

  const handleSplitRowChange = (index: number, field: keyof SplitRow, value: string) => {
    const updated = [...splitRows];
    updated[index][field] = value;
    setSplitRows(updated);
  };

  const targetTotalMeters = activeChildLot ? parseFloat(activeChildLot.total_received_meters || '0') : 0;
  const totalSplitMeters = splitRows.reduce((sum, r) => sum + (parseFloat(r.measured_length_m) || 0), 0);
  const remainingSplitMeters = targetTotalMeters - totalSplitMeters;
  const isSplitExact = Math.abs(remainingSplitMeters) < 0.001 && totalSplitMeters > 0;

  const handleSplitBatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChildLot) return;

    for (let i = 0; i < splitRows.length; i++) {
      const r = splitRows[i];
      const g = parseFloat(r.gross_weight_kg);
      const t = parseFloat(r.tare_weight_kg);
      const l = parseFloat(r.measured_length_m);
      if (isNaN(g) || isNaN(t) || g - t <= 0) {
        setSplitBatchError(`Row #${i + 1} (${r.piece_number}): Gross weight must be greater than tare weight.`);
        return;
      }
      if (isNaN(l) || l <= 0) {
        setSplitBatchError(`Row #${i + 1} (${r.piece_number}): Measured length must be positive.`);
        return;
      }
    }

    if (!isSplitExact) {
      setSplitBatchError(
        `Total allocated length (${totalSplitMeters.toFixed(3)} m) does not match received length (${targetTotalMeters.toFixed(3)} m). Remaining: ${remainingSplitMeters.toFixed(3)} m`
      );
      return;
    }

    setSplitSubmitting(true);
    setSplitBatchError('');

    try {
      await api.post(`/inward-lots/${activeChildLot.id}/pieces/batch`, {
        pieces: splitRows.map((r) => ({
          piece_number: r.piece_number.trim(),
          gross_weight_kg: r.gross_weight_kg,
          tare_weight_kg: r.tare_weight_kg,
          measured_length_m: r.measured_length_m,
        })),
      });

      setShowRegisterModal(false);
      fetchLotData();
    } catch (err: any) {
      setSplitBatchError(err.response?.data?.message || 'Failed to save rolls batch');
    } finally {
      setSplitSubmitting(false);
    }
  };

  const openAddPieceModalForTarget = (target: any) => {
    setActiveChildLot(target);
    const existing = target.pieces || [];
    const nextIdx = existing.length + 1;
    const pad = nextIdx < 10 ? `0${nextIdx}` : `${nextIdx}`;
    const assigned = existing.reduce((sum: number, p: any) => sum + parseFloat(p.measured_length_m || '0'), 0);
    const rem = parseFloat(target.total_received_meters || '0') - assigned;

    setAddPieceNumber(`ROLL-${pad}`);
    setAddGrossWeight('');
    setAddTareWeight('2.000');
    setAddMeasuredLength(rem > 0 ? rem.toFixed(3) : '');
    setAddPieceError('');
    setShowAddPieceModal(true);
  };

  const handleAddPiece = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChildLot) return;

    const g = parseFloat(addGrossWeight);
    const t = parseFloat(addTareWeight);
    const len = parseFloat(addMeasuredLength);

    if (isNaN(g) || isNaN(t) || g - t <= 0) {
      setAddPieceError('Gross weight must be greater than tare weight');
      return;
    }
    if (isNaN(len) || len <= 0) {
      setAddPieceError('Measured length must be positive');
      return;
    }

    setAddPieceSubmitting(true);
    setAddPieceError('');

    try {
      await api.post(`/inward-lots/${activeChildLot.id}/pieces`, {
        piece_number: addPieceNumber.trim(),
        gross_weight_kg: addGrossWeight,
        tare_weight_kg: addTareWeight,
        measured_length_m: addMeasuredLength,
      });

      setShowAddPieceModal(false);
      fetchLotData();
    } catch (err: any) {
      setAddPieceError(err.response?.data?.message || 'Failed to add piece');
    } finally {
      setAddPieceSubmitting(false);
    }
  };

  const openEditPieceModal = (targetLot: any, piece: any) => {
    setActiveChildLot(targetLot);
    setEditingPiece(piece);
    setEditPieceNumber(piece.piece_number);
    setEditGrossWeight(piece.gross_weight_kg);
    setEditTareWeight(piece.tare_weight_kg);
    setEditMeasuredLength(piece.measured_length_m);
    setEditError('');
    setShowEditPieceModal(true);
  };

  const handleUpdatePiece = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChildLot || !editingPiece) return;

    const len = parseFloat(editMeasuredLength);
    if (isNaN(len) || len <= 0) {
      setEditError('Measured length must be positive');
      return;
    }

    setEditSubmitting(true);
    setEditError('');

    try {
      await api.put(`/inward-lots/${activeChildLot.id}/pieces/${editingPiece.id}`, {
        piece_number: editPieceNumber.trim(),
        gross_weight_kg: editGrossWeight,
        tare_weight_kg: editTareWeight,
        measured_length_m: editMeasuredLength,
      });

      setShowEditPieceModal(false);
      setEditingPiece(null);
      fetchLotData();
    } catch (err: any) {
      setEditError(err.response?.data?.message || 'Failed to update piece');
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleDeletePiece = async (targetLot: any, pieceId: string, pieceNum: string) => {
    if (!confirm(`Are you sure you want to remove piece "${pieceNum}"?`)) return;

    try {
      await api.delete(`/inward-lots/${targetLot.id}/pieces/${pieceId}`);
      fetchLotData();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to delete piece');
    }
  };

  const openCreateShadeSplitModalForTarget = (target: any) => {
    setActiveChildLot(target);
    setSelectedRecipeId('');
    setSelectedColorId('');
    setSelectedRollIds([]);
    setShadeSplitError('');
    setShowShadeSplitModal(true);
  };

  const toggleRollSelection = (pieceId: string) => {
    setSelectedRollIds((prev) =>
      prev.includes(pieceId) ? prev.filter((id) => id !== pieceId) : [...prev, pieceId]
    );
  };

  const handleCreateShadeSplit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChildLot) return;

    const targetPieces = activeChildLot.pieces || [];
    const selectedPieces = targetPieces.filter((p: any) => selectedRollIds.includes(p.id));
    const totalAllocated = selectedPieces.reduce(
      (sum: number, p: any) => sum + parseFloat(p.measured_length_m || '0'),
      0
    );

    if (targetPieces.length > 0 && selectedRollIds.length === 0) {
      setShadeSplitError('Please select at least one physical roll to allocate to this Shade Split.');
      return;
    }

    if (!selectedRecipeId || !selectedRecipeId.trim()) {
      setShadeSplitError('Recipe/Lab Trial is required.');
      return;
    }

    if (!selectedColorId) {
      setShadeSplitError('Please select a Target Color.');
      return;
    }

    setShadeSplitSubmitting(true);
    setShadeSplitError('');

    try {
      await api.post(`/inward-lots/${activeChildLot.id}/shade-splits`, {
        recipe_id: selectedRecipeId,
        color_id: selectedColorId,
        roll_ids: selectedRollIds.length > 0 ? selectedRollIds : undefined,
        allocated_meters: selectedRollIds.length > 0 ? totalAllocated.toFixed(3) : undefined,
      });

      setShowShadeSplitModal(false);
      setSelectedRecipeId('');
      setSelectedColorId('');
      setSelectedRollIds([]);
      fetchLotData();
    } catch (err: any) {
      setShadeSplitError(err.response?.data?.message || 'Failed to create shade split');
    } finally {
      setShadeSplitSubmitting(false);
    }
  };

  const openEditShadeSplitModal = (targetLot: any, split: any) => {
    setActiveChildLot(targetLot);
    setEditingShadeSplit(split);
    setEditSelectedColorId(split.color_id);
    const initialRollIds = (split.roll_allocations || []).map((a: any) => a.piece_id);
    setEditSelectedRollIds(initialRollIds);
    setEditShadeSplitError('');
    setShowEditShadeSplitModal(true);
  };

  const toggleEditRollSelection = (pieceId: string) => {
    setEditSelectedRollIds((prev) =>
      prev.includes(pieceId) ? prev.filter((id) => id !== pieceId) : [...prev, pieceId]
    );
  };

  const handleUpdateShadeSplit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChildLot || !editingShadeSplit) return;

    const targetPieces = activeChildLot.pieces || [];
    const selectedPieces = targetPieces.filter((p: any) => editSelectedRollIds.includes(p.id));
    const totalAllocated = selectedPieces.reduce(
      (sum: number, p: any) => sum + parseFloat(p.measured_length_m || '0'),
      0
    );

    if (targetPieces.length > 0 && editSelectedRollIds.length === 0) {
      setEditShadeSplitError('Please select at least one physical roll for this Shade Split.');
      return;
    }

    setEditShadeSplitSubmitting(true);
    setEditShadeSplitError('');

    try {
      await api.put(`/inward-lots/${activeChildLot.id}/shade-splits/${editingShadeSplit.id}`, {
        color_id: editSelectedColorId,
        roll_ids: editSelectedRollIds.length > 0 ? editSelectedRollIds : undefined,
        allocated_meters: editSelectedRollIds.length > 0 ? totalAllocated.toFixed(3) : undefined,
      });

      setShowEditShadeSplitModal(false);
      setEditingShadeSplit(null);
      fetchLotData();
    } catch (err: any) {
      setEditShadeSplitError(err.response?.data?.message || 'Failed to update shade split');
    } finally {
      setEditShadeSplitSubmitting(false);
    }
  };

  const handleDeleteShadeSplit = async (targetLot: any, splitId: string, shadeCode: string, allocMeters: string) => {
    if (
      !confirm(
        `Are you sure you want to delete Shade Split "${shadeCode}"?\n\nThis will release ${parseFloat(
          allocMeters
        ).toFixed(3)}m back to the unassigned balance and physical rolls.`
      )
    ) {
      return;
    }

    try {
      await api.delete(`/inward-lots/${targetLot.id}/shade-splits/${splitId}`);
      fetchLotData();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to delete shade split');
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading stock receipt details...</div>;
  }

  if (error || !lot) {
    return (
      <div className="p-6 max-w-5xl mx-auto">
        <div className="p-4 bg-red-50 text-red-700 rounded border border-red-200 mb-4">{error || 'Stock receipt not found'}</div>
        <Link href="/inward" className="text-blue-600 hover:underline">← Back to Stock Receipts</Link>
      </div>
    );
  }

  const isParent = Boolean(lot.is_parent || (lot.children && lot.children.length > 0));
  const childLots: any[] = isParent ? (lot.children || []) : [lot];

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Breadcrumb & Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-3">
            <span className="px-2.5 py-1 rounded bg-blue-100 text-blue-900 font-mono font-bold text-sm">
              {isParent ? 'MAIN STOCK RECEIPT' : 'INWARD LOT'}
            </span>
            <h1 className="text-2xl font-bold text-slate-900 font-mono">{lot.lot_id}</h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
              {lot.status}
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Customer: <strong className="text-slate-800">{lot.customer_name || 'N/A'}</strong> | Weaver: <strong className="text-slate-800">{lot.weaver_name || 'N/A'}</strong>
          </p>
        </div>
        <Link href="/inward" className="text-sm text-slate-600 hover:text-slate-900 font-medium px-3 py-1.5 rounded border border-slate-200 hover:bg-slate-50 transition">
          ← Back to Stock Receipts
        </Link>
      </div>

      {/* Main Stock Arrival Summary Banner */}
      <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6 space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400 block">Stream Type</span>
            <p className="text-sm font-semibold text-slate-900 mt-1">
              <span className={`px-2 py-0.5 rounded text-xs font-bold ${lot.inward_type === 'MATERIAL_TRANSFER' ? 'bg-purple-100 text-purple-800' : 'bg-amber-100 text-amber-800'}`}>
                {lot.inward_type === 'MATERIAL_TRANSFER' ? 'Material Transfer' : 'Sample Fabric'}
              </span>
            </p>
          </div>
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400 block">Voucher Reference</span>
            <p className="text-sm font-mono font-semibold text-slate-900 mt-1">{lot.voucher_number || 'N/A'}</p>
          </div>
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400 block">Total Received</span>
            <p className="text-lg font-bold text-slate-900 font-mono mt-1">
              {parseFloat(lot.total_received_meters || '0').toLocaleString(undefined, { minimumFractionDigits: 3 })} m
            </p>
          </div>
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400 block">Quality Allocations</span>
            <p className="text-lg font-bold text-blue-900 font-mono mt-1">
              {childLots.length} Quality Lot{childLots.length > 1 ? 's' : ''}
            </p>
          </div>
        </div>

        {/* Parent Summary KPI Bar */}
        {lot.summary && (
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <span className="text-slate-500 font-medium">Parent Received:</span>{' '}
              <strong className="font-mono text-slate-900 text-sm">{parseFloat(lot.summary.parent_received_meters).toFixed(3)} m</strong>
            </div>
            <div>
              <span className="text-slate-500 font-medium">Child Lots Total:</span>{' '}
              <strong className="font-mono text-blue-900 text-sm">{parseFloat(lot.summary.child_allocated_meters).toFixed(3)} m</strong>
            </div>
            <div>
              <span className="text-slate-500 font-medium">Difference:</span>{' '}
              <strong className={`font-mono text-sm ${Math.abs(parseFloat(lot.summary.difference_meters)) < 0.001 ? 'text-emerald-700' : 'text-red-700'}`}>
                {parseFloat(lot.summary.difference_meters).toFixed(3)} m
              </strong>
            </div>
          </div>
        )}
      </div>

      {/* Child Quality Lots Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">
              Child Quality Inventory Lots ({childLots.length})
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            Physical rolls and downstream shade splits are managed per Child Quality Lot.
          </span>
        </div>

        {/* Render each Child Quality Lot */}
        <div className="space-y-6">
          {childLots.map((child: any) => {
            const childMeters = parseFloat(child.total_received_meters || '0');
            const childPieces = child.pieces || [];
            const assignedMeters = childPieces.reduce((sum: number, p: any) => sum + parseFloat(p.measured_length_m || '0'), 0);
            const remainingMeters = childMeters - assignedMeters;
            const isExact = Math.abs(remainingMeters) < 0.001 && childPieces.length > 0;
            const isExpanded = expandedChildren[child.id] !== false;

            return (
              <div key={child.id} className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
                {/* Child Quality Lot Header Card */}
                <div className="p-4 bg-slate-50/80 border-b border-slate-200 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      onClick={() => toggleChildExpansion(child.id)}
                      className="p-1 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-200 transition cursor-pointer"
                    >
                      {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                    </button>

                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-blue-800 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                          {child.lot_id}
                        </span>
                        <span className="text-sm font-bold text-slate-900">
                          {child.quality_name || 'Fabric Quality'}
                        </span>
                        {child.quality_code && (
                          <span className="text-xs font-mono text-slate-500">({child.quality_code})</span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Received: <strong className="text-slate-900 font-mono">{childMeters.toFixed(3)} m</strong>
                        {child.voucher_number && <span className="ml-2 font-mono">| Voucher: {child.voucher_number}</span>}
                      </div>
                    </div>
                  </div>

                  {/* Status & Quick Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
                    {/* Roll Status Badge */}
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                        isExact
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : childPieces.length > 0
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-slate-100 text-slate-700 border-slate-300'
                      }`}
                    >
                      {isExact ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{childPieces.length} Rolls Registered ({assignedMeters.toFixed(3)} m)</span>
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                          <span>
                            {childPieces.length === 0
                              ? 'Rolls Pending'
                              : `${childPieces.length} Rolls (${assignedMeters.toFixed(3)} / ${childMeters.toFixed(3)} m)`}
                          </span>
                        </>
                      )}
                    </span>

                    {canMutate && (
                      <>
                        <button
                          onClick={() => openRegisterModalForTarget(child)}
                          className="px-3 py-1.5 bg-blue-600 text-white rounded text-xs font-semibold hover:bg-blue-700 transition shadow-sm cursor-pointer inline-flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{childPieces.length === 0 ? 'Register Rolls' : 'Re-register Rolls'}</span>
                        </button>

                        <button
                          onClick={() => openCreateShadeSplitModalForTarget(child)}
                          disabled={parseFloat(child.remaining_unassigned_meters || '0') <= 0}
                          className="px-3 py-1.5 bg-emerald-600 text-white rounded text-xs font-semibold hover:bg-emerald-700 transition shadow-sm disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer inline-flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>+ Add Shade Split</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Expanded Details: Physical Rolls & Shade Splits for this Child Lot */}
                {isExpanded && (
                  <div className="p-6 space-y-6">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {/* Left: Physical Rolls / Pieces */}
                      <div className="space-y-4 border border-slate-200 rounded-lg p-4 bg-white">
                        <div className="flex justify-between items-center pb-2 border-b border-slate-100">
                          <div>
                            <h3 className="text-sm font-bold text-slate-900">Physical Rolls / Pieces ({childPieces.length})</h3>
                            <p className="text-xs text-slate-500">Rolls cut & measured for {child.quality_name || 'this quality'}</p>
                          </div>
                          {canMutate && childPieces.length > 0 && (
                            <button
                              onClick={() => openAddPieceModalForTarget(child)}
                              disabled={remainingMeters <= 0}
                              className="px-2.5 py-1 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded text-xs font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            >
                              + Add Single Roll
                            </button>
                          )}
                        </div>

                        {/* Pieces Table */}
                        {childPieces.length === 0 ? (
                          <div className="text-center py-6 border-2 border-dashed border-slate-200 rounded-lg text-slate-400 text-xs space-y-2">
                            <p>No rolls registered yet for {child.quality_name}.</p>
                            {canMutate && (
                              <button
                                onClick={() => openRegisterModalForTarget(child)}
                                className="px-3 py-1 bg-blue-50 text-blue-700 border border-blue-300 rounded font-semibold text-xs hover:bg-blue-100 transition cursor-pointer"
                              >
                                Register Rolls Now
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="overflow-x-auto max-h-72 overflow-y-auto">
                            <table className="min-w-full divide-y divide-slate-200 text-xs">
                              <thead className="bg-slate-50 sticky top-0">
                                <tr>
                                  <th className="px-3 py-2 text-left font-semibold text-slate-600">Roll #</th>
                                  <th className="px-3 py-2 text-left font-semibold text-slate-600">Net (kg)</th>
                                  <th className="px-3 py-2 text-left font-semibold text-slate-600">Length (m)</th>
                                  <th className="px-3 py-2 text-left font-semibold text-slate-600">Available (m)</th>
                                  <th className="px-3 py-2 text-right font-semibold text-slate-600">Actions</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {childPieces.map((piece: any) => (
                                  <tr key={piece.id} className="hover:bg-slate-50">
                                    <td className="px-3 py-2 font-mono font-bold text-slate-900">{piece.piece_number}</td>
                                    <td className="px-3 py-2 text-slate-600">{piece.net_weight_kg} kg</td>
                                    <td className="px-3 py-2 font-mono font-semibold text-slate-900">{parseFloat(piece.measured_length_m).toFixed(3)} m</td>
                                    <td className="px-3 py-2 font-mono font-semibold text-emerald-700">
                                      {parseFloat(piece.available_meters !== undefined ? piece.available_meters : piece.measured_length_m).toFixed(3)} m
                                    </td>
                                    <td className="px-3 py-2 text-right space-x-2">
                                      {canMutate && (
                                        <>
                                          <button
                                            onClick={() => openEditPieceModal(child, piece)}
                                            className="text-blue-600 hover:text-blue-900 p-0.5 cursor-pointer"
                                            title="Edit piece"
                                          >
                                            <Edit2 className="w-3.5 h-3.5 inline" />
                                          </button>
                                          <button
                                            onClick={() => handleDeletePiece(child, piece.id, piece.piece_number)}
                                            className="text-red-600 hover:text-red-900 p-0.5 cursor-pointer"
                                            title="Delete piece"
                                          >
                                            <Trash2 className="w-3.5 h-3.5 inline" />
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

                      {/* Right: Shade Splits for this Child Lot */}
                      <div className="space-y-4 border border-slate-200 rounded-lg p-4 bg-white">
                        <div className="flex justify-between items-center pb-2 border-b border-slate-100">
                          <div>
                            <h3 className="text-sm font-bold text-slate-900">Shade Splits ({child.shade_splits?.length || 0})</h3>
                            <p className="text-xs text-slate-500">
                              Unassigned balance: <strong className="text-emerald-700 font-mono">{parseFloat(child.remaining_unassigned_meters || '0').toFixed(3)} m</strong>
                            </p>
                          </div>
                          {canMutate && (
                            <button
                              onClick={() => openCreateShadeSplitModalForTarget(child)}
                              disabled={parseFloat(child.remaining_unassigned_meters || '0') <= 0}
                              className="px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 rounded text-xs font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            >
                              + New Split
                            </button>
                          )}
                        </div>

                        {/* Shade Splits Table */}
                        {!child.shade_splits || child.shade_splits.length === 0 ? (
                          <div className="text-center py-6 border-2 border-dashed border-slate-200 rounded-lg text-slate-400 text-xs space-y-2">
                            <p>No shade splits created for {child.quality_name}.</p>
                            {canMutate && (
                              <button
                                onClick={() => openCreateShadeSplitModalForTarget(child)}
                                className="px-3 py-1 bg-emerald-50 text-emerald-700 border border-emerald-300 rounded font-semibold text-xs hover:bg-emerald-100 transition cursor-pointer"
                              >
                                Create Shade Split
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="overflow-x-auto max-h-72 overflow-y-auto">
                            <table className="min-w-full divide-y divide-slate-200 text-xs">
                              <thead className="bg-slate-50 sticky top-0">
                                <tr>
                                  <th className="px-3 py-2 text-left font-semibold text-slate-600">Color / Shade</th>
                                  <th className="px-3 py-2 text-left font-semibold text-slate-600">Allocated</th>
                                  <th className="px-3 py-2 text-left font-semibold text-slate-600">Status</th>
                                  <th className="px-3 py-2 text-right font-semibold text-slate-600">Actions</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {child.shade_splits.map((split: any) => {
                                  const splitAllocRolls = (split.roll_allocations || [])
                                    .map((a: any) => `${a.piece_number} (${parseFloat(a.allocated_meters).toFixed(1)}m)`)
                                    .join(', ');
                                  return (
                                    <tr key={split.id} className="hover:bg-slate-50">
                                      <td className="px-3 py-2">
                                        <div className="font-semibold text-slate-900">
                                          {split.color_name} <span className="font-mono text-slate-500">({split.shade_code})</span>
                                        </div>
                                        {splitAllocRolls && (
                                          <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                                            Rolls: {splitAllocRolls}
                                          </div>
                                        )}
                                      </td>
                                      <td className="px-3 py-2 font-mono font-bold text-slate-900">
                                        {parseFloat(split.allocated_meters).toFixed(3)} m
                                      </td>
                                      <td className="px-3 py-2">
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                                          {split.status}
                                        </span>
                                      </td>
                                      <td className="px-3 py-2 text-right space-x-2">
                                        {canMutate && (
                                          <>
                                            <button
                                              onClick={() => openEditShadeSplitModal(child, split)}
                                              className="text-blue-600 hover:text-blue-900 p-0.5 cursor-pointer"
                                              title="Edit shade split"
                                            >
                                              <Edit2 className="w-3.5 h-3.5 inline" />
                                            </button>
                                            <button
                                              onClick={() => handleDeleteShadeSplit(child, split.id, split.shade_code, split.allocated_meters)}
                                              className="text-red-600 hover:text-red-900 p-0.5 cursor-pointer"
                                              title="Delete shade split"
                                            >
                                              <Trash2 className="w-3.5 h-3.5 inline" />
                                            </button>
                                          </>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MODAL 1: REGISTER PHYSICAL ROLLS (Single or Split Batch)                  */}
      {/* ========================================================================= */}
      {showRegisterModal && activeChildLot && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in duration-150">
            <div className="p-5 border-b border-slate-200 flex justify-between items-center bg-slate-50">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Register Physical Rolls — {activeChildLot.quality_name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Lot ID: <span className="font-mono font-bold text-blue-700">{activeChildLot.lot_id}</span> | Total Expected: <strong className="font-mono text-slate-800">{parseFloat(activeChildLot.total_received_meters).toFixed(3)} m</strong>
                </p>
              </div>
              <button onClick={() => setShowRegisterModal(false)} className="text-slate-400 hover:text-slate-600 p-1 rounded-full hover:bg-slate-200 transition">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 border-b border-slate-200 bg-white">
              <div className="flex rounded-lg border border-slate-200 p-1 bg-slate-50 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setRegisterMode('single')}
                  className={`flex-1 py-2 rounded-md transition ${registerMode === 'single' ? 'bg-white shadow text-blue-700 font-bold' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  Single Full Roll ({parseFloat(activeChildLot.total_received_meters).toFixed(3)} m)
                </button>
                <button
                  type="button"
                  onClick={() => setRegisterMode('split')}
                  className={`flex-1 py-2 rounded-md transition ${registerMode === 'split' ? 'bg-white shadow text-blue-700 font-bold' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  Split into Multiple Rolls
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              {registerMode === 'single' ? (
                <form onSubmit={handleSingleRollSubmit} className="space-y-4">
                  {singleError && <div className="p-3 bg-red-50 text-red-700 rounded border border-red-200 text-xs">{singleError}</div>}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Roll / Piece Identifier *</label>
                      <input
                        type="text"
                        value={singlePieceNumber}
                        onChange={(e) => setSinglePieceNumber(e.target.value)}
                        required
                        className="w-full border border-slate-300 rounded px-3 py-2 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Measured Length (m) *</label>
                      <input
                        type="text"
                        value={parseFloat(activeChildLot.total_received_meters).toFixed(3)}
                        disabled
                        className="w-full border border-slate-200 bg-slate-100 rounded px-3 py-2 text-xs font-mono font-bold text-slate-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Gross Weight (kg) *</label>
                      <input
                        type="number"
                        step="0.001"
                        placeholder="e.g. 102.500"
                        value={singleGrossWeight}
                        onChange={(e) => setSingleGrossWeight(e.target.value)}
                        required
                        className="w-full border border-slate-300 rounded px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Tare Weight (kg) *</label>
                      <input
                        type="number"
                        step="0.001"
                        value={singleTareWeight}
                        onChange={(e) => setSingleTareWeight(e.target.value)}
                        required
                        className="w-full border border-slate-300 rounded px-3 py-2 text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setShowRegisterModal(false)}
                      className="px-4 py-2 border border-slate-300 rounded text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={singleSubmitting}
                      className="px-5 py-2 bg-blue-600 text-white rounded text-xs font-bold hover:bg-blue-700 disabled:opacity-50"
                    >
                      {singleSubmitting ? 'Saving Roll...' : 'Register Single Roll'}
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleSplitBatchSubmit} className="space-y-4">
                  {splitBatchError && <div className="p-3 bg-red-50 text-red-700 rounded border border-red-200 text-xs">{splitBatchError}</div>}

                  <div className="space-y-2">
                    {splitRows.map((row, idx) => (
                      <div key={idx} className="p-3 border border-slate-200 rounded-lg bg-slate-50 grid grid-cols-12 gap-2 items-center text-xs">
                        <div className="col-span-3">
                          <input
                            type="text"
                            value={row.piece_number}
                            onChange={(e) => handleSplitRowChange(idx, 'piece_number', e.target.value)}
                            required
                            className="w-full border border-slate-300 rounded px-2 py-1.5 font-mono"
                          />
                        </div>
                        <div className="col-span-3">
                          <input
                            type="number"
                            step="0.001"
                            placeholder="Length (m)"
                            value={row.measured_length_m}
                            onChange={(e) => handleSplitRowChange(idx, 'measured_length_m', e.target.value)}
                            required
                            className="w-full border border-slate-300 rounded px-2 py-1.5 font-bold font-mono"
                          />
                        </div>
                        <div className="col-span-3">
                          <input
                            type="number"
                            step="0.001"
                            placeholder="Gross (kg)"
                            value={row.gross_weight_kg}
                            onChange={(e) => handleSplitRowChange(idx, 'gross_weight_kg', e.target.value)}
                            required
                            className="w-full border border-slate-300 rounded px-2 py-1.5"
                          />
                        </div>
                        <div className="col-span-2">
                          <input
                            type="number"
                            step="0.001"
                            placeholder="Tare (kg)"
                            value={row.tare_weight_kg}
                            onChange={(e) => handleSplitRowChange(idx, 'tare_weight_kg', e.target.value)}
                            required
                            className="w-full border border-slate-300 rounded px-2 py-1.5 text-slate-600"
                          />
                        </div>
                        <div className="col-span-1 text-center">
                          {splitRows.length > 2 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveSplitRow(idx)}
                              className="text-red-500 hover:text-red-700 p-1"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-between items-center pt-2">
                    <button
                      type="button"
                      onClick={handleAddSplitRow}
                      className="px-3 py-1.5 bg-blue-50 text-blue-700 border border-blue-200 rounded text-xs font-semibold hover:bg-blue-100 cursor-pointer inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      + Add Roll
                    </button>

                    <div className="text-right text-xs">
                      <span className="text-slate-500">Allocated:</span> <strong className="font-mono">{totalSplitMeters.toFixed(3)} m</strong> / <strong className="font-mono">{targetTotalMeters.toFixed(3)} m</strong>{' '}
                      <span className={isSplitExact ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                        ({isSplitExact ? 'Exact Match ✓' : `Remaining: ${remainingSplitMeters.toFixed(3)} m`})
                      </span>
                    </div>
                  </div>

                  <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setShowRegisterModal(false)}
                      className="px-4 py-2 border border-slate-300 rounded text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={splitSubmitting || !isSplitExact}
                      className="px-5 py-2 bg-blue-600 text-white rounded text-xs font-bold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {splitSubmitting ? 'Saving Rolls Batch...' : 'Register All Rolls'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: ADD SINGLE PIECE / ROLL                                          */}
      {/* ========================================================================= */}
      {showAddPieceModal && activeChildLot && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Add Roll to {activeChildLot.quality_name}</h3>
              <button onClick={() => setShowAddPieceModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {addPieceError && <div className="p-3 bg-red-50 text-red-700 rounded border border-red-200 text-xs">{addPieceError}</div>}

            <form onSubmit={handleAddPiece} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Piece Number *</label>
                <input
                  type="text"
                  value={addPieceNumber}
                  onChange={(e) => setAddPieceNumber(e.target.value)}
                  required
                  className="w-full border border-slate-300 rounded px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Measured Length (m) *</label>
                <input
                  type="number"
                  step="0.001"
                  value={addMeasuredLength}
                  onChange={(e) => setAddMeasuredLength(e.target.value)}
                  required
                  className="w-full border border-slate-300 rounded px-3 py-2 font-bold font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Gross Weight (kg) *</label>
                  <input
                    type="number"
                    step="0.001"
                    value={addGrossWeight}
                    onChange={(e) => setAddGrossWeight(e.target.value)}
                    required
                    className="w-full border border-slate-300 rounded px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tare Weight (kg) *</label>
                  <input
                    type="number"
                    step="0.001"
                    value={addTareWeight}
                    onChange={(e) => setAddTareWeight(e.target.value)}
                    required
                    className="w-full border border-slate-300 rounded px-3 py-2"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowAddPieceModal(false)}
                  className="px-3 py-1.5 border border-slate-300 rounded text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addPieceSubmitting}
                  className="px-4 py-1.5 bg-blue-600 text-white rounded font-bold hover:bg-blue-700 disabled:opacity-50"
                >
                  {addPieceSubmitting ? 'Adding...' : 'Add Roll'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: EDIT PIECE / ROLL                                                */}
      {/* ========================================================================= */}
      {showEditPieceModal && activeChildLot && editingPiece && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Edit Roll {editingPiece.piece_number}</h3>
              <button onClick={() => setShowEditPieceModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {editError && <div className="p-3 bg-red-50 text-red-700 rounded border border-red-200 text-xs">{editError}</div>}

            <form onSubmit={handleUpdatePiece} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Piece Number *</label>
                <input
                  type="text"
                  value={editPieceNumber}
                  onChange={(e) => setEditPieceNumber(e.target.value)}
                  required
                  className="w-full border border-slate-300 rounded px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Measured Length (m) *</label>
                <input
                  type="number"
                  step="0.001"
                  value={editMeasuredLength}
                  onChange={(e) => setEditMeasuredLength(e.target.value)}
                  required
                  className="w-full border border-slate-300 rounded px-3 py-2 font-bold font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Gross Weight (kg) *</label>
                  <input
                    type="number"
                    step="0.001"
                    value={editGrossWeight}
                    onChange={(e) => setEditGrossWeight(e.target.value)}
                    required
                    className="w-full border border-slate-300 rounded px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tare Weight (kg) *</label>
                  <input
                    type="number"
                    step="0.001"
                    value={editTareWeight}
                    onChange={(e) => setEditTareWeight(e.target.value)}
                    required
                    className="w-full border border-slate-300 rounded px-3 py-2"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowEditPieceModal(false)}
                  className="px-3 py-1.5 border border-slate-300 rounded text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSubmitting}
                  className="px-4 py-1.5 bg-blue-600 text-white rounded font-bold hover:bg-blue-700 disabled:opacity-50"
                >
                  {editSubmitting ? 'Updating...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 4: CREATE SHADE SPLIT                                               */}
      {/* ========================================================================= */}
      {showShadeSplitModal && activeChildLot && (() => {
        const lotPieces = activeChildLot.pieces || [];
        const availableRolls = lotPieces.filter((p: any) => {
          const avail = parseFloat(p.available_meters !== undefined ? p.available_meters : p.measured_length_m);
          return avail > 0.0001;
        });
        const allocatedRolls = lotPieces.filter((p: any) => {
          const avail = parseFloat(p.available_meters !== undefined ? p.available_meters : p.measured_length_m);
          return avail <= 0.0001;
        });
        const selectedPieces = lotPieces.filter((p: any) => selectedRollIds.includes(p.id));
        const totalSelectedMeters = selectedPieces.reduce(
          (sum: number, p: any) => sum + parseFloat(p.measured_length_m || '0'),
          0
        );

        return (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex justify-between items-center border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Create Shade Split</h3>
                  <p className="text-xs text-slate-500">
                    Quality: <strong className="text-slate-800">{activeChildLot.quality_name}</strong> | Available Balance: <strong className="text-emerald-700 font-mono">{parseFloat(activeChildLot.remaining_unassigned_meters || '0').toFixed(3)} m</strong>
                  </p>
                </div>
                <button onClick={() => setShowShadeSplitModal(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {shadeSplitError && <div className="p-3 bg-red-50 text-red-700 rounded border border-red-200 text-xs">{shadeSplitError}</div>}

              <form onSubmit={handleCreateShadeSplit} className="space-y-4 text-xs">
                {/* 1. PHYSICAL ROLL ALLOCATION (TOP OF FORM) */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <label className="block font-bold text-slate-800 uppercase tracking-wider text-[11px]">
                      1. Physical Roll Allocation
                    </label>
                    <span className="text-[11px] text-slate-500 font-medium">
                      {availableRolls.length} available roll(s)
                    </span>
                  </div>

                  {lotPieces.length === 0 ? (
                    <div className="p-3 bg-amber-50 text-amber-800 rounded border border-amber-200 text-xs">
                      No physical rolls registered on this quality lot yet.
                    </div>
                  ) : availableRolls.length === 0 ? (
                    <div className="p-3 bg-slate-50 text-slate-600 rounded border border-slate-200 text-xs">
                      All physical rolls on this quality lot have already been allocated to existing Shade Splits.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {availableRolls.map((p: any) => {
                        const isChecked = selectedRollIds.includes(p.id);
                        return (
                          <div
                            key={p.id}
                            onClick={() => toggleRollSelection(p.id)}
                            className={`flex items-center justify-between p-2.5 rounded-lg border cursor-pointer transition select-none ${
                              isChecked
                                ? 'bg-blue-50 border-blue-400 text-blue-950 font-semibold shadow-xs'
                                : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100/80'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => {}}
                                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300 pointer-events-none"
                              />
                              <div>
                                <span className="font-mono font-bold">{p.piece_number}</span>
                                <span className="text-[11px] text-slate-500 ml-2">
                                  Gross: {parseFloat(p.gross_weight_kg).toFixed(3)}kg | Net: {parseFloat(p.net_weight_kg).toFixed(3)}kg
                                </span>
                              </div>
                            </div>
                            <span className="font-mono font-bold text-slate-900 text-xs">
                              {parseFloat(p.measured_length_m).toFixed(3)} m
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Locked/Already Allocated Rolls */}
                  {allocatedRolls.length > 0 && (
                    <div className="pt-1">
                      <details className="text-[11px] text-slate-500">
                        <summary className="cursor-pointer hover:text-slate-700 font-medium">
                          {allocatedRolls.length} roll(s) currently locked in other Shade Splits
                        </summary>
                        <div className="space-y-1 mt-1 pl-2 border-l-2 border-slate-200">
                          {allocatedRolls.map((p: any) => (
                            <div key={p.id} className="flex justify-between text-slate-400 font-mono py-0.5">
                              <span>{p.piece_number} — {parseFloat(p.measured_length_m).toFixed(3)} m</span>
                              <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">Allocated</span>
                            </div>
                          ))}
                        </div>
                      </details>
                    </div>
                  )}
                </div>

                {/* 2. SELECTED ROLLS / TOTAL METERS SUMMARY (IMMEDIATELY BELOW ROLLS) */}
                <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-lg flex justify-between items-center">
                  <div>
                    <span className="text-slate-600 font-medium text-xs">Selected Rolls:</span>{' '}
                    <strong className="text-blue-900 font-mono text-sm">{selectedRollIds.length}</strong>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-600 font-medium text-xs">Total Meters:</span>{' '}
                    <strong className="text-blue-800 font-mono text-base font-bold">
                      {totalSelectedMeters.toFixed(3)} m
                    </strong>
                  </div>
                </div>

                {/* 3. TARGET COLOR */}
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="block font-semibold text-slate-700">Target Color *</label>
                    <AddNewButton
                      onAddNew={handleAddNewColor}
                      allowedRoles={['MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER', 'GATE_CLERK']}
                      label="+ Add New Color"
                    />
                  </div>
                  <ColorSelectDropdown
                    colors={colors}
                    selectedColorId={selectedColorId}
                    onChange={(colorId) => setSelectedColorId(colorId)}
                    onAddNewColor={handleAddNewColor}
                  />
                </div>

                {/* 4. RECIPE SELECTION (MANDATORY) */}
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="block font-semibold text-slate-700">Recipe / Lab Trial *</label>
                    <AddNewButton
                      onAddNew={handleAddNewRecipe}
                      allowedRoles={['MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER']}
                      label="+ Add New Recipe"
                    />
                  </div>
                  <select
                    value={selectedRecipeId}
                    required
                    onChange={(e) => {
                      if (e.target.value === '__add_new__') {
                        handleAddNewRecipe();
                      } else {
                        setSelectedRecipeId(e.target.value);
                        const matched = recipes.find((r) => r.id === e.target.value);
                        if (matched && matched.color_id) {
                          setSelectedColorId(matched.color_id);
                        }
                      }
                    }}
                    className="w-full border border-slate-300 rounded px-3 py-2 text-xs bg-white text-slate-900"
                  >
                    <option value="">-- Select Recipe / Lab Trial --</option>
                    {recipes
                      .filter((r) => {
                        if (!activeChildLot) return false;
                        const customerMatch = !r.customer_id || r.customer_id === lot.customer_id;
                        const weaverMatch = !r.weaver_id || r.weaver_id === lot.weaver_id;
                        const qualityMatch = !r.quality_id || r.quality_id === activeChildLot.quality_id;
                        return customerMatch && weaverMatch && qualityMatch;
                      })
                      .map((r) => {
                        const displayCode = r.recipe_id || r.lab_process_id || r.trial_code || r.id;
                        const displayName = r.color_name || r.color?.color_name || 'Recipe';
                        const statusLabel = r.status ? ` (${r.status})` : '';
                        return (
                          <option key={r.id} value={r.id}>
                            {displayCode} — {displayName}{statusLabel}
                          </option>
                        );
                      })}
                    <option value="__add_new__" className="font-semibold text-blue-600 bg-blue-50">
                      + Add New Recipe
                    </option>
                  </select>
                </div>

                {/* 5. ACTIONS */}
                <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setShowShadeSplitModal(false)}
                    className="px-3 py-1.5 border border-slate-300 rounded text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={shadeSplitSubmitting || !selectedRecipeId || !selectedColorId || (lotPieces.length > 0 && selectedRollIds.length === 0)}
                    className="px-4 py-1.5 bg-emerald-600 text-white rounded font-bold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {shadeSplitSubmitting ? 'Creating Split...' : 'Create Shade Split'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* ========================================================================= */}
      {/* MODAL 5: EDIT SHADE SPLIT                                                 */}
      {/* ========================================================================= */}
      {showEditShadeSplitModal && activeChildLot && editingShadeSplit && (() => {
        const lotPieces = activeChildLot.pieces || [];
        const splitRollIds = (editingShadeSplit.roll_allocations || []).map((a: any) => a.piece_id);
        const availableForEdit = lotPieces.filter((p: any) => {
          const avail = parseFloat(p.available_meters !== undefined ? p.available_meters : p.measured_length_m);
          return avail > 0.0001 || splitRollIds.includes(p.id);
        });
        const selectedPieces = lotPieces.filter((p: any) => editSelectedRollIds.includes(p.id));
        const totalSelectedMeters = selectedPieces.reduce(
          (sum: number, p: any) => sum + parseFloat(p.measured_length_m || '0'),
          0
        );

        return (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex justify-between items-center border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Edit Shade Split {editingShadeSplit.shade_code}</h3>
                  <p className="text-xs text-slate-500">
                    Quality: <strong className="text-slate-800">{activeChildLot.quality_name}</strong>
                  </p>
                </div>
                <button onClick={() => setShowEditShadeSplitModal(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {editShadeSplitError && <div className="p-3 bg-red-50 text-red-700 rounded border border-red-200 text-xs">{editShadeSplitError}</div>}

              <form onSubmit={handleUpdateShadeSplit} className="space-y-4 text-xs">
                {/* 1. PHYSICAL ROLL ALLOCATION (TOP OF FORM) */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <label className="block font-bold text-slate-800 uppercase tracking-wider text-[11px]">
                      1. Physical Roll Allocation
                    </label>
                    <span className="text-[11px] text-slate-500 font-medium">
                      {availableForEdit.length} selectable roll(s)
                    </span>
                  </div>

                  {lotPieces.length === 0 ? (
                    <div className="p-3 bg-amber-50 text-amber-800 rounded border border-amber-200 text-xs">
                      No physical rolls registered on this quality lot.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {availableForEdit.map((p: any) => {
                        const isChecked = editSelectedRollIds.includes(p.id);
                        return (
                          <div
                            key={p.id}
                            onClick={() => toggleEditRollSelection(p.id)}
                            className={`flex items-center justify-between p-2.5 rounded-lg border cursor-pointer transition select-none ${
                              isChecked
                                ? 'bg-blue-50 border-blue-400 text-blue-950 font-semibold shadow-xs'
                                : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100/80'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => {}}
                                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300 pointer-events-none"
                              />
                              <div>
                                <span className="font-mono font-bold">{p.piece_number}</span>
                                <span className="text-[11px] text-slate-500 ml-2">
                                  Gross: {parseFloat(p.gross_weight_kg).toFixed(3)}kg | Net: {parseFloat(p.net_weight_kg).toFixed(3)}kg
                                </span>
                              </div>
                            </div>
                            <span className="font-mono font-bold text-slate-900 text-xs">
                              {parseFloat(p.measured_length_m).toFixed(3)} m
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 2. SELECTED ROLLS / TOTAL METERS SUMMARY */}
                <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-lg flex justify-between items-center">
                  <div>
                    <span className="text-slate-600 font-medium text-xs">Selected Rolls:</span>{' '}
                    <strong className="text-blue-900 font-mono text-sm">{editSelectedRollIds.length}</strong>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-600 font-medium text-xs">Total Meters:</span>{' '}
                    <strong className="text-blue-800 font-mono text-base font-bold">
                      {totalSelectedMeters.toFixed(3)} m
                    </strong>
                  </div>
                </div>

                {/* 3. COLOR */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Color *</label>
                  <ColorSelectDropdown
                    colors={colors}
                    selectedColorId={editSelectedColorId}
                    onChange={(colorId) => setEditSelectedColorId(colorId)}
                    onAddNewColor={handleAddNewColor}
                  />
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setShowEditShadeSplitModal(false)}
                    className="px-3 py-1.5 border border-slate-300 rounded text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={editShadeSplitSubmitting || (lotPieces.length > 0 && editSelectedRollIds.length === 0)}
                    className="px-4 py-1.5 bg-blue-600 text-white rounded font-bold hover:bg-blue-700 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {editShadeSplitSubmitting ? 'Updating...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

export default function InwardLotDetailPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500">Loading lot details...</div>}>
      <InwardLotDetailContent />
    </Suspense>
  );
}
