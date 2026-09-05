/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth/AuthContext';
import {
  Paperclip,
  UploadCloud,
  FileText,
  Image as ImageIcon,
  Download,
  Eye,
  Trash2,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';

interface Attachment {
  id: string;
  trial_id: string;
  file_name: string;
  file_type: string;
  file_size: number;
  file_data: string;
  uploaded_by: string;
  created_at: string;
  uploader_name?: string;
  uploader_username?: string;
}

interface LabTrialAttachmentsProps {
  trialId: string;
  trialStatus: string;
}

const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'];
const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return dateStr;
  }
}

export const LabTrialAttachments: React.FC<LabTrialAttachmentsProps> = ({
  trialId,
  trialStatus,
}) => {
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [uploading, setUploading] = useState<boolean>(false);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [previewAttachment, setPreviewAttachment] = useState<Attachment | null>(null);

  const isMillMaster = user?.role === 'MILL_MASTER';
  const isLabAssistant = user?.role === 'LAB_ASSISTANT';

  // Permission to upload:
  // - Mill Master: allowed in any status (DRAFT, PENDING, APPROVED, REJECTED)
  // - Lab Assistant: allowed only while working on trial (DRAFT or REJECTED)
  const canUpload =
    isMillMaster ||
    (isLabAssistant && (trialStatus === 'DRAFT' || trialStatus === 'REJECTED'));

  // Permission to delete:
  // - Mill Master: allowed in any status
  // - Lab Assistant: allowed only in DRAFT/REJECTED for own attachments
  const canDelete = (att: Attachment): boolean => {
    if (isMillMaster) return true;
    if (isLabAssistant && (trialStatus === 'DRAFT' || trialStatus === 'REJECTED')) {
      return att.uploaded_by === user?.id;
    }
    return false;
  };

  const fetchAttachments = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.get(`/lab-trials/${trialId}/attachments`);
      setAttachments(res.data || []);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to load attachments');
    } finally {
      setLoading(false);
    }
  }, [trialId]);

  useEffect(() => {
    fetchAttachments();
  }, [fetchAttachments]);

  const notifySuccess = (msg: string) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(null), 4000);
  };

  const handleUploadFiles = async (files: FileList | File[]) => {
    if (!files || files.length === 0) return;
    setError(null);

    const validFiles: File[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (!ALLOWED_TYPES.includes(f.type)) {
        setError(`"${f.name}" has an unsupported format. Supported: JPG, PNG, WebP, PDF.`);
        return;
      }
      if (f.size > MAX_SIZE_BYTES) {
        setError(`"${f.name}" exceeds the 10MB size limit (${formatBytes(f.size)}).`);
        return;
      }
      validFiles.push(f);
    }

    setUploading(true);
    let uploadedCount = 0;

    try {
      for (const file of validFiles) {
        const formData = new FormData();
        formData.append('file', file);
        await api.post(`/lab-trials/${trialId}/attachments`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        uploadedCount++;
      }
      notifySuccess(
        uploadedCount === 1
          ? 'Attachment uploaded successfully.'
          : `${uploadedCount} attachments uploaded successfully.`,
      );
      fetchAttachments();
    } catch (err: any) {
      setError(
        err?.response?.data?.message || err?.message || 'Failed to upload attachment(s)',
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDelete = async (att: Attachment) => {
    if (!confirm(`Are you sure you want to delete "${att.file_name}"?`)) {
      return;
    }

    try {
      await api.delete(`/lab-trials/${trialId}/attachments/${att.id}`);
      notifySuccess(`Deleted "${att.file_name}"`);
      fetchAttachments();
      if (previewAttachment?.id === att.id) {
        setPreviewAttachment(null);
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to delete attachment');
    }
  };

  const handleDownload = (att: Attachment) => {
    const link = document.createElement('a');
    link.href = att.file_data;
    link.download = att.file_name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleOpenPdf = (att: Attachment) => {
    // Open in a new tab
    const win = window.open();
    if (win) {
      win.document.write(
        `<iframe src="${att.file_data}" frameborder="0" style="border:0; top:0; left:0; bottom:0; right:0; width:100%; height:100%;" allowfullscreen></iframe>`,
      );
      win.document.title = att.file_name;
    } else {
      handleDownload(att);
    }
  };

  const isImage = (att: Attachment) => att.file_type.startsWith('image/');
  const isPdf = (att: Attachment) => att.file_type === 'application/pdf';

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4 border-b border-slate-100 bg-slate-50/50">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-blue-50 text-blue-700 rounded-xl">
            <Paperclip className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">
                Recipe Scans & Attachments
              </h2>
              <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                {attachments.length} {attachments.length === 1 ? 'file' : 'files'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Physical recipe sheets, test swatches, photos, and process documentation (JPG, PNG, WebP, PDF)
            </p>
          </div>
        </div>

        {canUpload && (
          <div>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
              className="hidden"
              onChange={(e) => {
                if (e.target.files) handleUploadFiles(e.target.files);
              }}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs disabled:opacity-50 transition-colors cursor-pointer"
            >
              {uploading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <UploadCloud className="w-4 h-4" />
              )}
              <span>{uploading ? 'Uploading...' : 'Upload Photos / Files'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Notifications */}
      {error && (
        <div className="m-4 flex items-center justify-between gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="p-1 text-rose-500 hover:text-rose-700 rounded"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {success && (
        <div className="m-4 flex items-center justify-between gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{success}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccess(null)}
            className="p-1 text-emerald-500 hover:text-emerald-700 rounded"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="p-6 space-y-6">
        {/* Drag & Drop Upload Zone (shown when user has upload rights) */}
        {canUpload && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragOver(false);
              if (e.dataTransfer.files) {
                handleUploadFiles(e.dataTransfer.files);
              }
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all ${
              isDragOver
                ? 'border-blue-500 bg-blue-50/50 scale-[0.99]'
                : 'border-slate-200 hover:border-slate-300 bg-slate-50/40 hover:bg-slate-50'
            } ${uploading ? 'pointer-events-none opacity-60' : ''}`}
          >
            <div className="flex flex-col items-center justify-center gap-2">
              <div className="p-3 bg-white rounded-full shadow-xs text-blue-600 border border-slate-200">
                {uploading ? (
                  <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                ) : (
                  <UploadCloud className="w-6 h-6" />
                )}
              </div>
              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-700">
                  {uploading
                    ? 'Uploading files, please wait...'
                    : 'Click to choose files or drag and drop recipe scans here'}
                </p>
                <p className="text-[11px] text-slate-400">
                  Supports JPG, PNG, WebP, or PDF up to 10MB each
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Loading State */}
        {loading ? (
          <div className="py-12 text-center">
            <Loader2 className="w-6 h-6 mx-auto text-blue-600 animate-spin mb-2" />
            <p className="text-xs font-medium text-slate-500">Loading attachments...</p>
          </div>
        ) : attachments.length === 0 ? (
          /* Empty State */
          <div className="py-10 text-center border border-slate-100 rounded-xl bg-slate-50/50 p-6">
            <Paperclip className="w-8 h-8 mx-auto text-slate-300 mb-2" />
            <p className="text-xs font-semibold text-slate-700">No attachments uploaded yet</p>
            <p className="text-[11px] text-slate-400 mt-1 max-w-sm mx-auto">
              {canUpload
                ? 'Attach photos/scans of physical recipe sheets or approvals for permanent record keeping.'
                : 'No files or recipe scans were attached to this trial.'}
            </p>
          </div>
        ) : (
          /* Attachments Grid */
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="group relative rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs hover:shadow-md transition-all flex flex-col"
              >
                {/* Thumbnail / File Card Preview */}
                <div className="relative aspect-4/3 bg-slate-100 flex items-center justify-center overflow-hidden border-b border-slate-100">
                  {isImage(att) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={att.file_data}
                      alt={att.file_name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  ) : isPdf(att) ? (
                    <div className="flex flex-col items-center gap-2 text-rose-500">
                      <FileText className="w-12 h-12" />
                      <span className="px-2 py-0.5 bg-rose-100 text-rose-700 text-[10px] font-bold rounded-md uppercase tracking-wider">
                        PDF Document
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-slate-400">
                      <ImageIcon className="w-12 h-12" />
                      <span className="text-xs font-medium">Document</span>
                    </div>
                  )}

                  {/* Hover Quick Actions Overlay */}
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 p-2">
                    {isImage(att) && (
                      <button
                        type="button"
                        onClick={() => setPreviewAttachment(att)}
                        title="Preview Image"
                        className="p-2 bg-white/90 hover:bg-white text-slate-800 rounded-lg shadow-sm hover:scale-110 transition-transform cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    )}
                    {isPdf(att) && (
                      <button
                        type="button"
                        onClick={() => handleOpenPdf(att)}
                        title="View PDF"
                        className="p-2 bg-white/90 hover:bg-white text-slate-800 rounded-lg shadow-sm hover:scale-110 transition-transform cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDownload(att)}
                      title="Download File"
                      className="p-2 bg-white/90 hover:bg-white text-slate-800 rounded-lg shadow-sm hover:scale-110 transition-transform cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    {canDelete(att) && (
                      <button
                        type="button"
                        onClick={() => handleDelete(att)}
                        title="Delete Attachment"
                        className="p-2 bg-rose-600/90 hover:bg-rose-600 text-white rounded-lg shadow-sm hover:scale-110 transition-transform cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* File Information */}
                <div className="p-3 flex-1 flex flex-col justify-between">
                  <div>
                    <h4
                      title={att.file_name}
                      className="text-xs font-semibold text-slate-900 truncate"
                    >
                      {att.file_name}
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {formatBytes(att.file_size)} • {formatDate(att.created_at)}
                    </p>
                  </div>
                  {att.uploader_name && (
                    <div className="mt-2 pt-2 border-t border-slate-100 text-[10px] text-slate-500 truncate">
                      Uploaded by: <span className="font-medium text-slate-700">{att.uploader_name}</span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Image Lightbox Preview Modal */}
      {previewAttachment && (
        <div
          onClick={() => setPreviewAttachment(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-xs p-4 animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl w-full bg-slate-900 rounded-2xl overflow-hidden shadow-2xl border border-slate-800 flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-150"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-slate-950/60 text-white">
              <div className="truncate pr-4">
                <h3 className="text-sm font-semibold truncate">
                  {previewAttachment.file_name}
                </h3>
                <p className="text-[11px] text-slate-400">
                  {formatBytes(previewAttachment.file_size)} • Uploaded {formatDate(previewAttachment.created_at)}
                  {previewAttachment.uploader_name ? ` by ${previewAttachment.uploader_name}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownload(previewAttachment)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewAttachment(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Image Body */}
            <div className="flex-1 overflow-auto p-4 flex items-center justify-center min-h-[300px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewAttachment.file_data}
                alt={previewAttachment.file_name}
                className="max-h-[75vh] w-auto max-w-full object-contain rounded-lg shadow-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
