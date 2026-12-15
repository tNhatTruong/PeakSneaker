import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import {
  Boxes,
  Search,
  RefreshCw,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  FileText,
  Printer,
  PackageCheck,
  Plus,
  Pencil,
  Sparkles,
  X,
} from 'lucide-react';
import AdminPageHeader from '../../components/admin/AdminPageHeader';
import AdminPagination from '../../components/admin/AdminPagination';
import { AdminDetailEmptyState, AdminDetailPanel } from '../../components/admin/AdminDetailPanel';
import { useDelayedLoading } from '../../hooks/useDelayedLoading';
import {
  AdminBatchesService,
  type BatchItem,
  type BatchTraceabilityResponse,
  type SupplierClaimResponse,
} from '../../services/admin/adminBatchesService';
import {
  AdminInventoryService,
  type InventoryVariantResponse,
} from '../../services/admin/adminInventoryService';
import toast from 'react-hot-toast';

const formatVND = (value?: number) =>
  value != null ? value.toLocaleString('vi-VN', { style: 'currency', currency: 'VND' }) : '—';

const getApiError = (err: unknown, fallback: string) => {
  if (typeof err === 'object' && err !== null && 'response' in err) {
    const msg = (err as { response?: { data?: { message?: unknown } } }).response?.data?.message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return fallback;
};

export default function AdminBatchesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTabParam = searchParams.get('tab') || 'batches';
  const [activeTab, setActiveTab] = useState<'batches' | 'traceability' | 'claim'>(
    activeTabParam === 'traceability' ? 'traceability' : activeTabParam === 'claim' ? 'claim' : 'batches'
  );

  // TAB 1: Danh sách Lô hàng
  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [selectedBatch, setSelectedBatch] = useState<BatchItem | null>(null);
  const [batchSearch, setBatchSearch] = useState(() => searchParams.get('search') || '');
  const [debouncedBatchSearch, setDebouncedBatchSearch] = useState(batchSearch);
  const [isQuarantinedFilter, setIsQuarantinedFilter] = useState<string>('ALL');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(0);
  const [pageSize] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalElements, setTotalElements] = useState(0);
  const [loadingBatches, setLoadingBatches] = useState(false);
  const showLoadingBatches = useDelayedLoading(loadingBatches);

  // Modal: Nhập lô hàng mới
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [variantSearch, setVariantSearch] = useState('');
  const [variantOptions, setVariantOptions] = useState<InventoryVariantResponse[]>([]);
  const [loadingVariants, setLoadingVariants] = useState(false);
  const [selectedVariantForCreate, setSelectedVariantForCreate] = useState<InventoryVariantResponse | null>(null);
  const [createForm, setCreateForm] = useState({
    batchCode: '',
    supplierName: 'Công ty TNHH Phân phối PeakSneaker VN',
    quantityImported: 10,
    unitCost: 1500000,
    poNumber: '',
    invoiceNumber: '',
    paymentStatus: 'PAID' as 'PAID' | 'PENDING',
  });
  const [creatingBatch, setCreatingBatch] = useState(false);

  // Modal: Cập nhật chứng từ lô hàng
  const [isEditDocModalOpen, setIsEditDocModalOpen] = useState(false);
  const [editDocTarget, setEditDocTarget] = useState<BatchItem | null>(null);
  const [editDocForm, setEditDocForm] = useState({
    supplierName: '',
    poNumber: '',
    invoiceNumber: '',
    paymentStatus: 'PAID' as 'PAID' | 'PENDING',
  });
  const [savingDoc, setSavingDoc] = useState(false);

  // Quarantine Modal State
  const [isQuarantineModalOpen, setIsQuarantineModalOpen] = useState(false);
  const [quarantineTargetBatch, setQuarantineTargetBatch] = useState<BatchItem | null>(null);
  const [quarantineReason, setQuarantineReason] = useState('');
  const [quarantining, setQuarantining] = useState(false);

  // TAB 2: Truy xuất Nguồn gốc (Traceability)
  const [traceQuery, setTraceQuery] = useState(() => searchParams.get('traceQuery') || '');
  const [traceData, setTraceData] = useState<BatchTraceabilityResponse | null>(null);
  const [loadingTrace, setLoadingTrace] = useState(false);

  // TAB 3: Hồ sơ Khiếu nại NCC (Supplier Claim)
  const [claimData, setClaimData] = useState<SupplierClaimResponse | null>(null);

  // Sync tab with URL
  const handleTabChange = (tab: 'batches' | 'traceability' | 'claim') => {
    setActiveTab(tab);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', tab);
    setSearchParams(nextParams, { replace: true });
  };

  // Debounce search in Tab 1
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedBatchSearch(batchSearch);
      setPage(0);
    }, 350);
    return () => clearTimeout(timer);
  }, [batchSearch]);

  // Fetch batches
  const fetchBatches = useCallback(async () => {
    try {
      setLoadingBatches(true);
      const isQuarantined =
        isQuarantinedFilter === 'QUARANTINED' ? true : isQuarantinedFilter === 'ACTIVE' ? false : undefined;
      const res = await AdminBatchesService.getBatches({
        search: debouncedBatchSearch.trim() || undefined,
        isQuarantined,
        sortDir,
        page,
        size: pageSize,
      });
      const items = res.items ?? [];
      setBatches(items);
      setTotalPages(Math.max(1, res.totalPages ?? 1));
      setTotalElements(res.totalElements ?? 0);
      setSelectedBatch((prev) => {
        if (!items.length) return null;
        if (!prev) return items[0];
        const found = items.find((b) => b.id === prev.id);
        return found ?? items[0];
      });
    } catch {
      toast.error('Không thể tải danh sách lô hàng.');
      setBatches([]);
      setTotalElements(0);
    } finally {
      setLoadingBatches(false);
    }
  }, [debouncedBatchSearch, isQuarantinedFilter, sortDir, page, pageSize]);

  useEffect(() => {
    if (activeTab === 'batches') {
      void fetchBatches();
    }
  }, [activeTab, fetchBatches]);

  // Search variants when Create Batch modal opens
  useEffect(() => {
    if (!isCreateModalOpen) return;
    const timer = setTimeout(() => {
      setLoadingVariants(true);
      AdminInventoryService.getVariants({
        search: variantSearch.trim() || undefined,
        page: 0,
        size: 30,
        sortBy: 'sku',
        sortDirection: 'asc',
      })
        .then((res) => {
          setVariantOptions((res.items ?? []).filter((v) => !v.productInactive));
        })
        .catch(() => setVariantOptions([]))
        .finally(() => setLoadingVariants(false));
    }, 250);
    return () => clearTimeout(timer);
  }, [isCreateModalOpen, variantSearch]);

  const generateBatchCode = (variant?: InventoryVariantResponse | null) => {
    const skuPart = (variant?.sku || 'NEW').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8);
    const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const suffix = String(Math.floor(10 + Math.random() * 89));
    return `BATCH-${skuPart}-${today}-${suffix}`;
  };

  const handleOpenCreateModal = () => {
    setVariantSearch('');
    setSelectedVariantForCreate(null);
    const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    setCreateForm({
      batchCode: '',
      supplierName: 'Công ty TNHH Phân phối PeakSneaker VN',
      quantityImported: 10,
      unitCost: 1500000,
      poNumber: `PO-${today}`,
      invoiceNumber: '',
      paymentStatus: 'PAID',
    });
    setIsCreateModalOpen(true);
  };

  const handleSelectVariantForCreate = (variantIdStr: string) => {
    const found = variantOptions.find((v) => String(v.id) === variantIdStr) || null;
    setSelectedVariantForCreate(found);
    if (found) {
      const suggestedCost = Math.max(1000, Math.round((found.finalPrice * 0.65) / 1000) * 1000);
      setCreateForm((prev) => ({
        ...prev,
        batchCode: prev.batchCode || generateBatchCode(found),
        unitCost: suggestedCost,
      }));
    }
  };

  // SD-15.1. Điền form nhập lô & chứng từ
  const handleSubmitCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVariantForCreate) {
      toast.error('Vui lòng chọn biến thể (SKU) cần nhập lô.');
      return;
    }
    if (!createForm.batchCode.trim() || !createForm.supplierName.trim()) {
      toast.error('Vui lòng nhập đầy đủ Mã lô và Nhà cung cấp.');
      return;
    }
    if (createForm.quantityImported < 1 || createForm.unitCost < 0) {
      toast.error('Số lượng nhập phải lớn hơn 0 và đơn giá vốn không được âm.');
      return;
    }
    try {
      setCreatingBatch(true);
      // SD-15.2. POST /api/v1/admin/batches
      const created = await AdminBatchesService.createBatch({
        variantId: selectedVariantForCreate.id,
        batchCode: createForm.batchCode.trim(),
        supplierName: createForm.supplierName.trim(),
        quantityImported: createForm.quantityImported,
        unitCost: createForm.unitCost,
        poNumber: createForm.poNumber.trim() || undefined,
        invoiceNumber: createForm.invoiceNumber.trim() || undefined,
        paymentStatus: createForm.paymentStatus,
      });
      // SD-15.12. Hiển thị lô mới trên bảng
      toast.success(`Nhập lô hàng ${created.batchCode} (+${created.quantityImported} SP) thành công.`);
      setIsCreateModalOpen(false);
      setSelectedBatch(created);
      setSortDir('desc');
      setPage(0);
      void fetchBatches();
    } catch (err) {
      toast.error(getApiError(err, 'Không thể tạo lô hàng mới.'));
    } finally {
      setCreatingBatch(false);
    }
  };

  // Handle Edit Document Modal
  const handleOpenEditDocModal = (batch: BatchItem) => {
    setEditDocTarget(batch);
    setEditDocForm({
      supplierName: batch.supplierName || '',
      poNumber: batch.poNumber || '',
      invoiceNumber: batch.invoiceNumber || '',
      paymentStatus: batch.paymentStatus === 'PENDING' ? 'PENDING' : 'PAID',
    });
    setIsEditDocModalOpen(true);
  };

  // SD-15.13. Sửa chứng từ PO/HĐ VAT & lưu
  const handleSubmitEditDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editDocTarget) return;
    if (!editDocForm.supplierName.trim()) {
      toast.error('Tên nhà cung cấp không được để trống.');
      return;
    }
    try {
      setSavingDoc(true);
      // SD-15.14. PATCH /api/v1/admin/batches/{id}
      const updated = await AdminBatchesService.updateBatchDocument(editDocTarget.id, {
        supplierName: editDocForm.supplierName.trim(),
        poNumber: editDocForm.poNumber.trim(),
        invoiceNumber: editDocForm.invoiceNumber.trim(),
        paymentStatus: editDocForm.paymentStatus,
      });
      // SD-15.20. Làm mới thông tin chứng từ
      toast.success(`Đã cập nhật chứng từ cho lô ${updated.batchCode}.`);
      setIsEditDocModalOpen(false);
      setSelectedBatch(updated);
      void fetchBatches();
    } catch (err) {
      toast.error(getApiError(err, 'Không thể cập nhật chứng từ lô hàng.'));
    } finally {
      setSavingDoc(false);
    }
  };

  // Handle Quarantine Toggle
  const handleOpenQuarantineModal = (batch: BatchItem) => {
    setQuarantineTargetBatch(batch);
    setQuarantineReason(batch.quarantineReason || '');
    setIsQuarantineModalOpen(true);
  };

  // SD-15.31. Chọn Phong tỏa hoặc Mở khóa lô
  const handleConfirmQuarantine = async () => {
    if (!quarantineTargetBatch) return;
    try {
      setQuarantining(true);
      const willQuarantine = !quarantineTargetBatch.isQuarantined;
      // SD-15.32. POST /api/v1/admin/batches/{id}/quarantine
      const updated = await AdminBatchesService.toggleQuarantine(quarantineTargetBatch.id, {
        isQuarantined: willQuarantine,
        quarantine: willQuarantine,
        reason: willQuarantine ? quarantineReason.trim() : undefined,
      });
      // SD-15.40. Cập nhật nhãn Phong tỏa / Còn hàng
      toast.success(
        willQuarantine
          ? `Đã phong tỏa lô hàng ${updated.batchCode}. Tồn kho còn lại của lô đã được tạm khóa bán.`
          : `Đã dỡ phong tỏa lô hàng ${updated.batchCode}. Tồn kho còn lại của lô đã mở bán trở lại.`
      );
      setIsQuarantineModalOpen(false);
      void fetchBatches();
    } catch {
      toast.error('Không thể cập nhật trạng thái phong tỏa lô hàng.');
    } finally {
      setQuarantining(false);
    }
  };

  // Handle Traceability Search
  // SD-15.21. Nhập mã lô/đơn/đổi trả & Tra cứu
  const handleExecuteTrace = async (queryToSearch: string) => {
    if (!queryToSearch.trim()) {
      toast.error('Vui lòng nhập Mã lô hàng, Mã đơn hàng hoặc Mã phiếu đổi trả để truy xuất.');
      return;
    }
    try {
      setLoadingTrace(true);
      // SD-15.22. GET /api/v1/admin/batches/trace
      const res = await AdminBatchesService.traceBatch(queryToSearch.trim());
      // SD-15.30. Hiển thị danh sách đơn ảnh hưởng
      setTraceData(res);
      toast.success('Truy xuất nguồn gốc lô hàng thành công.');
    } catch {
      toast.error('Không tìm thấy thông tin nguồn gốc cho từ khóa này.');
      setTraceData(null);
    } finally {
      setLoadingTrace(false);
    }
  };

  // Handle Load Supplier Claim
  // SD-15.41. Nhấn Lập hồ sơ khiếu nại NCC
  const handleLoadClaim = async (batchId: number) => {
    handleTabChange('claim');
    try {
      // SD-15.42. GET /api/v1/admin/batches/{id}/supplier-claim
      const res = await AdminBatchesService.getSupplierClaim(batchId);
      // SD-15.50. Hiển thị & in biên bản khổ A4
      setClaimData(res);
    } catch {
      toast.error('Không thể tạo hồ sơ khiếu nại cho lô hàng này.');
      setClaimData(null);
    }
  };

  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="Quản lý Lô hàng & Truy xuất nguồn gốc"
        description="Quản trị lô hàng nhập kho, chứng từ nhà cung cấp (đơn mua, hóa đơn VAT), đơn giá vốn, truy xuất nguồn gốc hàng lỗi, phong tỏa lô và lập biên bản khiếu nại bồi hoàn."
        actions={
          <button
            type="button"
            onClick={handleOpenCreateModal}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 text-xs font-bold text-white transition hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" /> Nhập lô mới
          </button>
        }
      />

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200 bg-white px-4 rounded-xl shadow-xs">
        <button
          type="button"
          onClick={() => handleTabChange('batches')}
          className={`flex items-center gap-2 py-3 px-4 text-xs font-bold border-b-2 transition ${
            activeTab === 'batches'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Boxes className="w-4 h-4" /> Danh sách Lô hàng Nhập ({totalElements})
        </button>
        <button
          type="button"
          onClick={() => handleTabChange('traceability')}
          className={`flex items-center gap-2 py-3 px-4 text-xs font-bold border-b-2 transition ${
            activeTab === 'traceability'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <ShieldAlert className="w-4 h-4 text-amber-500" /> Truy xuất nguồn gốc
        </button>
        <button
          type="button"
          onClick={() => handleTabChange('claim')}
          className={`flex items-center gap-2 py-3 px-4 text-xs font-bold border-b-2 transition ${
            activeTab === 'claim'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <FileText className="w-4 h-4 text-purple-600" /> Hồ sơ khiếu nại nhà cung cấp
        </button>
      </div>

      {/* TAB 1: DANH SÁCH LÔ HÀNG */}
      {activeTab === 'batches' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Bảng danh sách lô (Cột trái) */}
          <div className="lg:col-span-7 xl:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col">
            <div className="p-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Tìm mã lô, PO, hóa đơn, nhà cung cấp..."
                  value={batchSearch}
                  onChange={(e) => setBatchSearch(e.target.value)}
                  className="w-full h-9 pl-8 pr-7 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-slate-400 outline-none transition"
                />
                {batchSearch && (
                  <button
                    type="button"
                    onClick={() => setBatchSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={isQuarantinedFilter}
                  onChange={(e) => {
                    setIsQuarantinedFilter(e.target.value);
                    setPage(0);
                  }}
                  className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 outline-none"
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="ACTIVE">Còn hàng / Bình thường</option>
                  <option value="QUARANTINED">Đang phong tỏa</option>
                </select>

                <select
                  value={sortDir}
                  onChange={(e) => {
                    setSortDir(e.target.value === 'desc' ? 'desc' : 'asc');
                    setPage(0);
                  }}
                  className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 outline-none"
                >
                  <option value="asc">Nhập sớm nhất trước</option>
                  <option value="desc">Mới nhập gần đây</option>
                </select>

                <button
                  type="button"
                  onClick={() => void fetchBatches()}
                  disabled={loadingBatches}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                  title="Làm mới"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingBatches ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] table-fixed text-left text-xs">
                <colgroup>
                  <col className="w-[15%]" />
                  <col className="w-[19%]" />
                  <col className="w-[18%]" />
                  <col className="w-[9%]" />
                  <col className="w-[11%]" />
                  <col className="w-[11%]" />
                  <col className="w-[17%]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/75 text-[11px] font-black uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 pl-4 pr-2 whitespace-nowrap">Mã Lô / PO</th>
                    <th className="px-2 py-2.5 whitespace-nowrap">Sản phẩm & SKU</th>
                    <th className="px-2 py-2.5 whitespace-nowrap">Nhà cung cấp</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">Còn / Nhập</th>
                    <th className="px-2 py-2.5 text-right whitespace-nowrap">Đơn giá vốn</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">Trạng thái</th>
                    <th className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {loadingBatches && (showLoadingBatches || batches.length === 0) ? (
                    showLoadingBatches ? (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-slate-400">
                          <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-slate-400" />
                          <p className="text-xs font-semibold">Đang tải danh sách lô hàng...</p>
                        </td>
                      </tr>
                    ) : (
                      <tr>
                        <td colSpan={7} className="py-12" />
                      </tr>
                    )
                  ) : batches.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        <Boxes className="w-6 h-6 mx-auto mb-2 text-slate-300" />
                        <p className="text-xs font-semibold">Không tìm thấy lô hàng nào phù hợp</p>
                      </td>
                    </tr>
                  ) : (
                    batches.map((batch) => {
                      const isSelected = selectedBatch?.id === batch.id;
                      const isQuarantined = Boolean(batch.isQuarantined);
                      const isDepleted = batch.quantityRemaining <= 0;

                      return (
                        <tr
                          key={batch.id}
                          onClick={() => setSelectedBatch(batch)}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-slate-100/90 font-semibold' : 'hover:bg-slate-50/80'
                          }`}
                        >
                          <td className="py-2.5 pl-4 pr-2">
                            <div className="truncate font-mono font-bold text-blue-600" title={batch.batchCode}>
                              {batch.batchCode}
                            </div>
                            {batch.poNumber && (
                              <div className="truncate text-[10px] text-slate-400 font-mono" title={`PO: ${batch.poNumber}`}>
                                PO: {batch.poNumber}
                              </div>
                            )}
                          </td>
                          <td className="px-2 py-2.5">
                            <div className="font-bold text-slate-900 truncate" title={batch.productName}>
                              {batch.productName}
                            </div>
                            <div className="truncate text-[10px] font-mono text-slate-400" title={`${batch.variantSku} ${batch.variantSize || ''}`}>
                              {batch.variantSku} {batch.variantSize ? `· Size ${batch.variantSize}` : ''}
                            </div>
                          </td>
                          <td className="px-2 py-2.5 text-xs text-slate-600">
                            <div className="truncate font-semibold text-slate-800" title={batch.supplierName}>
                              {batch.supplierName}
                            </div>
                            {batch.invoiceNumber && (
                              <div className="truncate text-[10px] text-slate-400 font-mono" title={`HĐ: ${batch.invoiceNumber}`}>
                                HĐ: {batch.invoiceNumber}
                              </div>
                            )}
                          </td>
                          <td className="px-2 py-2.5 text-center whitespace-nowrap">
                            <span
                              className={`font-black ${
                                isQuarantined
                                  ? 'text-rose-600'
                                  : isDepleted
                                  ? 'text-slate-400'
                                  : 'text-emerald-700'
                              }`}
                            >
                              {batch.quantityRemaining}
                            </span>{' '}
                            <span className="text-[10px] text-slate-400">/ {batch.quantityImported}</span>
                          </td>
                          <td className="px-2 py-2.5 text-right font-mono font-bold text-slate-800 whitespace-nowrap">
                            {formatVND(batch.unitCost)}
                          </td>
                          <td className="px-2 py-2.5 text-center whitespace-nowrap">
                            {isQuarantined ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-black text-rose-700">
                                <ShieldAlert className="w-2.5 h-2.5 text-rose-600" /> Phong tỏa
                              </span>
                            ) : isDepleted ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                                Đã hết hàng
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                <ShieldCheck className="w-2.5 h-2.5 text-emerald-600" /> Còn hàng
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenQuarantineModal(batch);
                              }}
                              className={`px-2 py-1 rounded text-[11px] font-bold transition mr-1 ${
                                isQuarantined
                                  ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                  : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                              }`}
                              title={isQuarantined ? 'Dỡ bỏ phong tỏa' : 'Phong tỏa lô hàng lỗi'}
                            >
                              {isQuarantined ? 'Dỡ khóa' : 'Khóa lô'}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleLoadClaim(batch.id);
                              }}
                              className="px-2 py-1 rounded text-[11px] font-bold bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100 transition"
                              title="Tạo hồ sơ khiếu nại bồi hoàn nhà cung cấp"
                            >
                              Khiếu nại
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <AdminPagination
              page={page}
              totalPages={totalPages}
              totalElements={totalElements}
              pageSize={pageSize}
              visibleCount={batches.length}
              itemLabel="lô hàng"
              onPageChange={setPage}
            />
          </div>

          {/* Panel chi tiết Lô hàng (Cột phải) */}
          <div className="lg:col-span-5 xl:col-span-4">
            <AdminDetailPanel ariaLabel="Hồ sơ Lô hàng Nhập">
              {!selectedBatch ? (
                <AdminDetailEmptyState
                  icon={<Boxes className="h-8 w-8 text-blue-500" />}
                  title="Chưa chọn lô hàng"
                  description="Chọn một lô hàng trong bảng bên trái để xem đầy đủ thông tin chứng từ và giá trị nhập."
                />
              ) : (
                <div className="p-4 space-y-4">
                  {/* Header card */}
                  <div
                    className={`rounded-xl border p-3.5 ${
                      selectedBatch.isQuarantined
                        ? 'border-rose-200 bg-rose-50/60'
                        : 'border-slate-200 bg-slate-50/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-black uppercase tracking-wider text-slate-400 truncate">
                        Mã Lô: <strong className="text-blue-600 font-mono">{selectedBatch.batchCode}</strong>
                      </span>
                      {selectedBatch.isQuarantined ? (
                        <span className="shrink-0 inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-100 px-2 py-0.5 text-[10px] font-black text-rose-800">
                          <ShieldAlert className="w-3 h-3 text-rose-600" /> ĐANG PHONG TỎA
                        </span>
                      ) : selectedBatch.quantityRemaining <= 0 ? (
                        <span className="shrink-0 inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                          ĐÃ HẾT HÀNG
                        </span>
                      ) : (
                        <span className="shrink-0 inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          <ShieldCheck className="w-3 h-3 text-emerald-600" /> CÒN HÀNG
                        </span>
                      )}
                    </div>
                    <h4 className="mt-2 text-sm font-black text-slate-900">{selectedBatch.productName}</h4>
                    <p className="mt-0.5 font-mono text-xs text-slate-500">
                      SKU: {selectedBatch.variantSku} {selectedBatch.variantSize ? `· Size ${selectedBatch.variantSize}` : ''}
                    </p>
                    {selectedBatch.isQuarantined && selectedBatch.quarantineReason && (
                      <div className="mt-2 p-2 rounded-lg bg-rose-100/70 border border-rose-200 text-xs text-rose-800">
                        <strong>Lý do phong tỏa:</strong> {selectedBatch.quarantineReason}
                      </div>
                    )}
                  </div>

                  {/* Thống kê tiến độ tiêu thụ */}
                  <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                    <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">Số lượng trong lô</p>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg bg-slate-50 p-2">
                        <p className="text-[10px] font-bold text-slate-400">Tổng nhập</p>
                        <p className="mt-1 text-base font-black text-slate-900">{selectedBatch.quantityImported}</p>
                      </div>
                      <div className="rounded-lg bg-slate-50 p-2">
                        <p className="text-[10px] font-bold text-slate-400">Đã xuất</p>
                        <p className="mt-1 text-base font-black text-blue-600">
                          {Math.max(0, selectedBatch.quantityImported - selectedBatch.quantityRemaining)}
                        </p>
                      </div>
                      <div className="rounded-lg bg-slate-50 p-2">
                        <p className="text-[10px] font-bold text-slate-400">Còn lại</p>
                        <p
                          className={`mt-1 text-base font-black ${
                            selectedBatch.isQuarantined ? 'text-rose-600' : 'text-emerald-700'
                          }`}
                        >
                          {selectedBatch.quantityRemaining}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Chứng từ & Giá trị lô */}
                  <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">Chứng từ & Giá trị lô</p>
                      <button
                        type="button"
                        onClick={() => handleOpenEditDocModal(selectedBatch)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-800"
                      >
                        <Pencil className="w-3 h-3" /> Sửa chứng từ
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                      <span className="text-slate-500 shrink-0">Nhà cung cấp</span>
                      <span className="font-bold text-slate-900 text-right">{selectedBatch.supplierName}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                      <span className="text-slate-500 shrink-0">Mã đơn mua (PO)</span>
                      <span className="font-mono font-bold text-slate-800">{selectedBatch.poNumber || 'Chưa cập nhật'}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                      <span className="text-slate-500 shrink-0">Số hóa đơn VAT</span>
                      <span className="font-mono font-bold text-slate-800">
                        {selectedBatch.invoiceNumber || 'Chưa cập nhật'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                      <span className="text-slate-500 shrink-0">Đơn giá vốn / SP</span>
                      <span className="font-mono font-bold text-slate-900">{formatVND(selectedBatch.unitCost)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                      <span className="text-slate-500 shrink-0">Tổng giá trị lô</span>
                      <span className="font-mono font-black text-slate-950">
                        {formatVND((selectedBatch.unitCost || 0) * (selectedBatch.quantityImported || 0))}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                      <span className="text-slate-500 shrink-0">Thanh toán NCC</span>
                      <span
                        className={`font-black px-2 py-0.5 rounded text-[10px] ${
                          selectedBatch.paymentStatus === 'PAID'
                            ? 'bg-emerald-100 text-emerald-800'
                            : selectedBatch.paymentStatus === 'PENDING'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {selectedBatch.paymentStatus === 'PAID'
                          ? 'Đã trả tiền NCC'
                          : selectedBatch.paymentStatus === 'PENDING'
                          ? 'Chưa thanh toán'
                          : selectedBatch.paymentStatus || 'Chưa xác định'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-slate-500">Ngày nhập kho</span>
                      <span className="font-semibold text-slate-700">
                        {new Date(selectedBatch.receivedDate).toLocaleDateString('vi-VN')}
                      </span>
                    </div>
                  </div>

                  {/* Nút hành động */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleOpenQuarantineModal(selectedBatch)}
                      className={`h-9 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                        selectedBatch.isQuarantined
                          ? 'bg-slate-800 text-white hover:bg-slate-900'
                          : 'bg-rose-600 text-white hover:bg-rose-700'
                      }`}
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      {selectedBatch.isQuarantined ? 'Dỡ bỏ phong tỏa' : 'Phong tỏa Lô hàng'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleLoadClaim(selectedBatch.id)}
                      className="h-9 rounded-xl text-xs font-bold bg-purple-600 text-white hover:bg-purple-700 transition flex items-center justify-center gap-1.5 shadow-sm"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Lập hồ sơ bồi hoàn
                    </button>
                  </div>
                </div>
              )}
            </AdminDetailPanel>
          </div>
        </div>
      )}

      {/* TAB 2: TRUY XUẤT NGUỒN GỐC */}
      {activeTab === 'traceability' && (
        <div className="space-y-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Search className="w-4 h-4 text-blue-600" />
              Truy xuất nguồn gốc lô hàng
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Nhập <strong>Mã lô hàng</strong>, <strong>Mã đơn hàng</strong> hoặc <strong>Mã phiếu đổi trả</strong>. Hệ
              thống sẽ đối chiếu đầy đủ từ Nhà cung cấp ➔ Các lô hàng nhập ➔ Đơn hàng đã xuất ➔ Phiếu đổi trả liên quan.
            </p>
            <div className="flex gap-2 max-w-xl">
              <input
                type="text"
                placeholder="Nhập mã lô, mã đơn hàng hoặc mã phiếu đổi trả (VD: #12)..."
                value={traceQuery}
                onChange={(e) => setTraceQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleExecuteTrace(traceQuery);
                }}
                className="flex-1 h-10 px-3.5 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-blue-400 outline-none transition"
              />
              <button
                type="button"
                onClick={() => void handleExecuteTrace(traceQuery)}
                disabled={loadingTrace}
                className="h-10 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-sm"
              >
                {loadingTrace ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                Truy xuất
              </button>
            </div>
          </div>

          {traceData ? (
            <div className="space-y-4">
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between flex-wrap gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center font-bold text-slate-400">
                    {(traceData.productImageUrl ?? traceData.batch?.productImageUrl) ? (
                      <img src={(traceData.productImageUrl ?? traceData.batch?.productImageUrl) || ''} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <Boxes className="w-6 h-6 text-slate-400" />
                    )}
                  </div>
                  <div>
                    <h4 className="text-sm font-black text-slate-900">{traceData.productName ?? traceData.batch?.productName ?? 'Sản phẩm'}</h4>
                    <p className="text-xs font-mono text-slate-500">
                      SKU: <strong>{traceData.variantSku ?? traceData.batch?.variantSku ?? '—'}</strong>{' '}
                      {(traceData.color ?? traceData.batch?.variantColor) ? `· Màu: ${traceData.color ?? traceData.batch?.variantColor}` : ''}{' '}
                      {(traceData.size ?? traceData.batch?.variantSize) ? `· Size: ${traceData.size ?? traceData.batch?.variantSize}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className="text-[11px] text-slate-400">Đơn hàng liên quan</p>
                    <p className="text-base font-black text-blue-600">{(traceData.relatedOrders ?? traceData.orders ?? []).length} đơn</p>
                  </div>
                  <div className="text-right border-l pl-3 border-slate-200">
                    <p className="text-[11px] text-slate-400">Phiếu đổi trả</p>
                    <p className="text-base font-black text-rose-600">{(traceData.relatedRmaReturns ?? traceData.returns ?? []).length} phiếu</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Cột 1: Lô hàng nhập từ NCC */}
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 space-y-3">
                  <div className="flex items-center justify-between border-b pb-2 border-slate-100">
                    <span className="text-xs font-black uppercase text-slate-700 flex items-center gap-1.5">
                      <Boxes className="w-4 h-4 text-emerald-600" /> 1. Lô nhập từ NCC ({(traceData.batches ?? (traceData.batch ? [traceData.batch] : [])).length})
                    </span>
                  </div>
                  <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                    {(traceData.batches ?? (traceData.batch ? [traceData.batch] : [])).map((b) => {
                      const resolvedBatchId = ('batchId' in b && b.batchId != null ? b.batchId : b.id) ?? 0;
                      return (
                        <div
                          key={resolvedBatchId || b.batchCode}
                          className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                            b.isQuarantined
                              ? 'border-rose-300 bg-rose-50/60'
                              : 'border-slate-200 bg-slate-50/50 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-bold text-blue-600">{b.batchCode}</span>
                            {b.isQuarantined ? (
                              <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-extrabold text-[10px]">
                                Đang phong tỏa
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                                Còn: {b.quantityRemaining}/{b.quantityImported}
                              </span>
                            )}
                          </div>
                          <p className="text-slate-600 font-semibold">{b.supplierName}</p>
                          <div className="flex justify-between text-[11px] text-slate-400">
                            <span>PO: {b.poNumber || '—'}</span>
                            <span>HĐ: {b.invoiceNumber || '—'}</span>
                          </div>
                          <div className="pt-1 border-t border-slate-200/60 flex justify-between items-center text-[11px]">
                            <span className="text-slate-500">Đơn giá vốn: {formatVND(b.unitCost)}</span>
                            <button
                              type="button"
                              onClick={() => void handleLoadClaim(resolvedBatchId)}
                              className="text-purple-600 hover:underline font-bold"
                            >
                              Lập hồ sơ →
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Cột 2: Đơn hàng đã xuất bán */}
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 space-y-3">
                  <div className="flex items-center justify-between border-b pb-2 border-slate-100">
                    <span className="text-xs font-black uppercase text-slate-700 flex items-center gap-1.5">
                      <PackageCheck className="w-4 h-4 text-blue-600" /> 2. Đơn hàng đã xuất ({(traceData.relatedOrders ?? traceData.orders ?? []).length})
                    </span>
                  </div>
                  <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                    {(traceData.relatedOrders ?? traceData.orders ?? []).length === 0 ? (
                      <p className="text-xs text-slate-400 py-6 text-center">Chưa xuất bán đơn hàng nào từ biến thể này.</p>
                    ) : (
                      (traceData.relatedOrders ?? traceData.orders ?? []).map((o) => (
                        <div key={o.orderId} className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-bold text-blue-600">{o.orderCode}</span>
                            <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">
                              SL: {o.quantityOrdered ?? o.quantity ?? 0}
                            </span>
                          </div>
                          <p className="text-slate-700 font-semibold">{o.customerName}</p>
                          <div className="flex justify-between text-[11px] text-slate-400">
                            <span>{o.customerPhone || 'Không có SĐT'}</span>
                            <span>{new Date(o.orderDate).toLocaleDateString('vi-VN')}</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Cột 3: Phiếu đổi trả từ khách hàng */}
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 space-y-3">
                  <div className="flex items-center justify-between border-b pb-2 border-slate-100">
                    <span className="text-xs font-black uppercase text-slate-700 flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 text-rose-600" /> 3. Phiếu đổi trả & Bằng chứng ({(traceData.relatedRmaReturns ?? traceData.returns ?? []).length})
                    </span>
                  </div>
                  <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                    {(traceData.relatedRmaReturns ?? traceData.returns ?? []).length === 0 ? (
                      <p className="text-xs text-slate-400 py-6 text-center">Chưa có phiếu đổi trả nào từ khách hàng.</p>
                    ) : (
                      (traceData.relatedRmaReturns ?? traceData.returns ?? []).map((r) => {
                        const returnId = r.returnId ?? r.rmaId ?? 0;
                        const qtyReturned = r.quantityReturned ?? r.approvedQuantity ?? r.requestedQuantity ?? 0;
                        const reasonText = r.returnReason ?? r.reasonLabel ?? r.reasonCode ?? 'Lỗi sản phẩm';
                        const notesText = r.customerNotes ?? r.customerNote;
                        return (
                          <div key={returnId} className="p-3 rounded-xl border border-rose-200 bg-rose-50/40 text-xs space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-rose-700">Phiếu đổi trả #{returnId}</span>
                              <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-black">
                                SL: {qtyReturned} SP
                              </span>
                            </div>
                            <p className="text-slate-800 font-semibold">Lý do: {reasonText}</p>
                            {notesText && (
                              <p className="text-[11px] text-slate-600 bg-white p-1.5 rounded border border-rose-100 italic">
                                "{notesText}"
                              </p>
                            )}
                            {r.evidenceImages && r.evidenceImages.length > 0 && (
                              <div className="flex items-center gap-1.5 pt-1">
                                {r.evidenceImages.slice(0, 3).map((img, idx) => (
                                  <a
                                    key={idx}
                                    href={img}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="w-10 h-10 rounded border border-slate-200 overflow-hidden block"
                                  >
                                    <img src={img} alt="Bằng chứng" className="w-full h-full object-cover" />
                                  </a>
                                ))}
                                {r.evidenceImages.length > 3 && (
                                  <span className="text-[10px] text-slate-500 font-bold">
                                    +{r.evidenceImages.length - 3} ảnh
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white p-12 rounded-2xl border border-slate-200/80 text-center text-slate-400">
              <ShieldCheck className="w-10 h-10 mx-auto mb-3 text-slate-300" />
              <h4 className="text-sm font-bold text-slate-600">Sẵn sàng truy xuất nguồn gốc</h4>
              <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                Nhập mã Lô hàng nhập, mã Đơn hàng của khách hoặc mã Phiếu đổi trả để hệ thống đối chiếu thông tin chuỗi cung ứng.
              </p>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: HỒ SƠ KHIẾU NẠI NHÀ CUNG CẤP */}
      {activeTab === 'claim' && (
        <div className="space-y-4">
          {!claimData ? (
            <div className="bg-white p-12 rounded-2xl border border-slate-200/80 text-center text-slate-400 space-y-3">
              <FileText className="w-10 h-10 mx-auto text-slate-300" />
              <h4 className="text-sm font-bold text-slate-700">Chưa chọn lô hàng để lập hồ sơ khiếu nại</h4>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Vui lòng quay lại tab <strong>Danh sách Lô hàng Nhập</strong> và bấm nút{' '}
                <span className="text-purple-600 font-bold">Khiếu nại</span> tại lô hàng gặp lỗi để tạo biên bản yêu cầu bồi hoàn.
              </p>
              <button
                type="button"
                onClick={() => handleTabChange('batches')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition"
              >
                Quay lại danh sách lô hàng
              </button>
            </div>
          ) : (
            <div className="max-w-4xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6 print:border-none print:shadow-none print:p-0">
              <div className="flex items-center justify-between border-b border-slate-200 pb-5">
                <div>
                  <span className="px-2.5 py-1 rounded bg-purple-100 text-purple-800 font-mono font-black text-xs">
                    {claimData.claimReferenceCode ?? claimData.claimNumber}
                  </span>
                  <h2 className="text-lg font-black text-slate-900 mt-2">
                    BIÊN BẢN KHIẾU NẠI & YÊU CẦU BỒI HOÀN LÔ HÀNG LỖI
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Biên bản đối soát chất lượng và yêu cầu bồi hoàn nhà cung cấp
                  </p>
                </div>

                <div className="flex items-center gap-2 print:hidden">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition"
                  >
                    <Printer className="w-3.5 h-3.5" /> In biên bản A4
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 p-4 rounded-xl border border-slate-100">
                <div>
                  <p className="text-[11px] font-bold text-slate-400 uppercase">Bên yêu cầu khiếu nại</p>
                  <p className="text-sm font-black text-slate-900 mt-1">CÔNG TY TNHH PEAKSNEAKER VIỆT NAM</p>
                  <p className="text-slate-600 mt-0.5">Bộ phận Quản lý Kho vận & Kiểm định Chất lượng</p>
                </div>
                <div>
                  <p className="text-[11px] font-bold text-slate-400 uppercase">Nhà cung cấp chịu trách nhiệm</p>
                  <p className="text-sm font-black text-purple-900 mt-1">{claimData.supplierName}</p>
                  <p className="text-slate-600 mt-0.5">Mã đơn mua (PO): {claimData.poNumber || 'Chưa cung cấp'}</p>
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="text-xs font-black uppercase text-slate-500 tracking-wider">
                  1. Thông tin Lô hàng & Sản phẩm lỗi
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-lg border border-slate-200">
                    <span className="text-[10px] text-slate-400 font-bold block">Mã Lô hàng</span>
                    <span className="font-mono font-bold text-blue-600 text-sm">{claimData.batchCode}</span>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200">
                    <span className="text-[10px] text-slate-400 font-bold block">Mã SKU Biến thể</span>
                    <span className="font-mono font-bold text-slate-800 text-sm">{claimData.variantSku ?? claimData.sku}</span>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200">
                    <span className="text-[10px] text-slate-400 font-bold block">Số hóa đơn VAT</span>
                    <span className="font-mono font-bold text-slate-800 text-sm">{claimData.invoiceNumber || '—'}</span>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200">
                    <span className="text-[10px] text-slate-400 font-bold block">Đơn giá vốn / SP</span>
                    <span className="font-mono font-black text-slate-900 text-sm">{formatVND(claimData.unitCost)}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="text-xs font-black uppercase text-slate-500 tracking-wider">
                  2. Xác định Thiệt hại & Số lượng Yêu cầu Bồi hoàn
                </h4>
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                      <tr>
                        <th className="py-2.5 px-4">Hạng mục thiệt hại</th>
                        <th className="py-2.5 px-4 text-center">Số lượng</th>
                        <th className="py-2.5 px-4 text-right">Đơn giá vốn / SP</th>
                        <th className="py-2.5 px-4 text-right">Thành tiền bồi hoàn</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                      <tr>
                        <td className="py-2.5 px-4">
                          Hàng lỗi khách đổi trả đã xác nhận
                          <div className="text-[10px] text-slate-400">Tổng hợp từ các phiếu đổi trả lỗi sản phẩm</div>
                        </td>
                        <td className="py-2.5 px-4 text-center font-bold text-rose-600">
                          {claimData.defectiveFromCustomersCount ?? claimData.defectiveCustomerCount ?? 0} SP
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono">{formatVND(claimData.unitCost)}</td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900">
                          {formatVND((claimData.defectiveFromCustomersCount ?? claimData.defectiveCustomerCount ?? 0) * claimData.unitCost)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4">
                          Hàng tồn kho đang bị phong tỏa
                          <div className="text-[10px] text-slate-400">Đã tạm khóa bán để ngăn chặn phát sinh thêm khiếu nại</div>
                        </td>
                        <td className="py-2.5 px-4 text-center font-bold text-amber-600">
                          {claimData.quarantinedQuantity ?? claimData.quarantinedRemainingCount ?? 0} SP
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono">{formatVND(claimData.unitCost)}</td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900">
                          {formatVND((claimData.quarantinedQuantity ?? claimData.quarantinedRemainingCount ?? 0) * claimData.unitCost)}
                        </td>
                      </tr>
                      <tr className="bg-purple-50/60 font-black text-purple-900">
                        <td className="py-3 px-4">TỔNG CỘNG YÊU CẦU BỒI HOÀN</td>
                        <td className="py-3 px-4 text-center text-sm">{claimData.totalClaimQuantity ?? 0} SP</td>
                        <td className="py-3 px-4 text-right font-mono">—</td>
                        <td className="py-3 px-4 text-right font-mono text-base text-purple-900">
                          {formatVND(claimData.totalClaimAmount ?? 0)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="text-xs font-black uppercase text-slate-500 tracking-wider">
                  3. Đề xuất Phương án Thu hồi Công nợ / Bồi hoàn
                </h4>
                <div className="p-4 rounded-xl border border-purple-200 bg-purple-50/50 text-xs text-purple-900 leading-relaxed font-medium">
                  {claimData.recommendation ?? claimData.legalNotice}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-8 pt-8 border-t border-slate-200 text-center text-xs">
                <div>
                  <p className="font-bold text-slate-500 uppercase">ĐẠI DIỆN PEAKSNEAKER</p>
                  <p className="text-[11px] text-slate-400">(Ký, ghi rõ họ tên & đóng dấu)</p>
                  <div className="h-20" />
                  <p className="font-bold text-slate-800">Trần Nhật Trường</p>
                </div>
                <div>
                  <p className="font-bold text-slate-500 uppercase">ĐẠI DIỆN NHÀ CUNG CẤP</p>
                  <p className="text-[11px] text-slate-400">(Ký, ghi rõ họ tên & đóng dấu)</p>
                  <div className="h-20" />
                  <p className="font-bold text-slate-800">{claimData.supplierName}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal: Nhập lô hàng mới */}
      {isCreateModalOpen && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">Quản lý lô hàng</p>
                <h3 className="text-base font-black text-slate-950 mt-0.5">Nhập lô hàng mới vào kho</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmitCreateBatch} className="p-5 space-y-4 text-xs">
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <label className="block space-y-1">
                  <span className="font-bold text-slate-600">Tìm nhanh biến thể (SKU / Tên sản phẩm)</span>
                  <input
                    value={variantSearch}
                    onChange={(e) => setVariantSearch(e.target.value)}
                    placeholder="Gõ SKU hoặc tên giày..."
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-slate-400"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-bold text-slate-600">Chọn biến thể nhập kho *</span>
                  <div className="relative">
                    <select
                      value={selectedVariantForCreate?.id ?? ''}
                      onChange={(e) => handleSelectVariantForCreate(e.target.value)}
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold outline-none focus:border-slate-400"
                    >
                      <option value="">-- Chọn biến thể SKU --</option>
                      {variantOptions.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.sku} — {v.productName} ({v.color} / Size {v.size}) · Tồn: {v.stock}
                        </option>
                      ))}
                    </select>
                    {loadingVariants && <Loader2 className="w-3.5 h-3.5 animate-spin absolute right-8 top-2.5 text-slate-400" />}
                  </div>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-600">Mã lô hàng *</span>
                    <button
                      type="button"
                      onClick={() => setCreateForm((prev) => ({ ...prev, batchCode: generateBatchCode(selectedVariantForCreate) }))}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-800"
                    >
                      <Sparkles className="w-3 h-3" /> Tự sinh mã
                    </button>
                  </div>
                  <input
                    value={createForm.batchCode}
                    onChange={(e) => setCreateForm((prev) => ({ ...prev, batchCode: e.target.value }))}
                    placeholder="VD: BATCH-AF1WHT40-20261210-01"
                    className="h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-xs outline-none focus:border-slate-400"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-600">Nhà cung cấp *</span>
                  <input
                    value={createForm.supplierName}
                    onChange={(e) => setCreateForm((prev) => ({ ...prev, supplierName: e.target.value }))}
                    placeholder="Tên công ty / nhà phân phối..."
                    className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs outline-none focus:border-slate-400"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-bold text-slate-600">Số lượng nhập *</span>
                  <input
                    type="number"
                    min={1}
                    value={createForm.quantityImported}
                    onChange={(e) => setCreateForm((prev) => ({ ...prev, quantityImported: Math.max(1, Number(e.target.value)) }))}
                    className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm font-bold outline-none focus:border-slate-400"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-600">Đơn giá vốn / 1 SP (VND) *</span>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={createForm.unitCost}
                    onChange={(e) => setCreateForm((prev) => ({ ...prev, unitCost: Math.max(0, Number(e.target.value)) }))}
                    className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm font-bold outline-none focus:border-slate-400"
                  />
                </label>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-blue-100 bg-blue-50/70 px-3.5 py-2.5">
                <span className="font-bold text-blue-900">Tổng giá trị lô nhập dự kiến</span>
                <span className="font-mono text-sm font-black text-blue-700">
                  {formatVND(createForm.quantityImported * createForm.unitCost)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="font-bold text-slate-600">Mã đơn mua (PO)</span>
                  <input
                    value={createForm.poNumber}
                    onChange={(e) => setCreateForm((prev) => ({ ...prev, poNumber: e.target.value }))}
                    placeholder="VD: PO-2026-001"
                    className="h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-xs outline-none focus:border-slate-400"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-600">Số hóa đơn VAT</span>
                  <input
                    value={createForm.invoiceNumber}
                    onChange={(e) => setCreateForm((prev) => ({ ...prev, invoiceNumber: e.target.value }))}
                    placeholder="VD: HD-VAT-2026-..."
                    className="h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-xs outline-none focus:border-slate-400"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-600">Thanh toán NCC</span>
                  <select
                    value={createForm.paymentStatus}
                    onChange={(e) => setCreateForm((prev) => ({ ...prev, paymentStatus: e.target.value === 'PENDING' ? 'PENDING' : 'PAID' }))}
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold outline-none focus:border-slate-400"
                  >
                    <option value="PAID">Đã trả tiền NCC</option>
                    <option value="PENDING">Chưa thanh toán (Công nợ)</option>
                  </select>
                </label>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="h-9 px-4 rounded-lg border border-slate-200 font-bold text-slate-600 hover:bg-slate-50"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={creatingBatch}
                  className="inline-flex h-9 items-center gap-1.5 px-4 rounded-lg bg-slate-950 font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {creatingBatch && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Xác nhận nhập lô
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Modal: Cập nhật chứng từ lô hàng */}
      {isEditDocModalOpen && editDocTarget && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">Chứng từ hành chính</p>
                <h3 className="text-base font-black text-slate-950 mt-0.5">Cập nhật chứng từ lô {editDocTarget.batchCode}</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsEditDocModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmitEditDoc} className="p-5 space-y-3.5 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-slate-600 space-y-1">
                <p className="font-bold text-slate-900">{editDocTarget.productName}</p>
                <p className="font-mono text-[11px]">SKU: {editDocTarget.variantSku} · Nhập: {editDocTarget.quantityImported} · Còn lại: {editDocTarget.quantityRemaining}</p>
                <p className="text-[11px] text-slate-400">Số lượng và SKU được khóa cố định để bảo toàn tính chính xác sổ kho.</p>
              </div>

              <label className="block space-y-1">
                <span className="font-bold text-slate-600">Nhà cung cấp *</span>
                <input
                  value={editDocForm.supplierName}
                  onChange={(e) => setEditDocForm((prev) => ({ ...prev, supplierName: e.target.value }))}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs outline-none focus:border-slate-400"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-bold text-slate-600">Mã đơn mua (PO)</span>
                  <input
                    value={editDocForm.poNumber}
                    onChange={(e) => setEditDocForm((prev) => ({ ...prev, poNumber: e.target.value }))}
                    className="h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-xs outline-none focus:border-slate-400"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-bold text-slate-600">Số hóa đơn VAT</span>
                  <input
                    value={editDocForm.invoiceNumber}
                    onChange={(e) => setEditDocForm((prev) => ({ ...prev, invoiceNumber: e.target.value }))}
                    className="h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-xs outline-none focus:border-slate-400"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-bold text-slate-600">Trạng thái thanh toán NCC</span>
                <select
                  value={editDocForm.paymentStatus}
                  onChange={(e) => setEditDocForm((prev) => ({ ...prev, paymentStatus: e.target.value === 'PENDING' ? 'PENDING' : 'PAID' }))}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold outline-none focus:border-slate-400"
                >
                  <option value="PAID">Đã trả tiền NCC</option>
                  <option value="PENDING">Chưa thanh toán (Công nợ)</option>
                </select>
              </label>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setIsEditDocModalOpen(false)}
                  className="h-9 px-4 rounded-lg border border-slate-200 font-bold text-slate-600 hover:bg-slate-50"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={savingDoc}
                  className="inline-flex h-9 items-center gap-1.5 px-4 rounded-lg bg-slate-950 font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {savingDoc && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Lưu chứng từ
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Modal Phong tỏa Lô hàng */}
      {isQuarantineModalOpen && quarantineTargetBatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white rounded-2xl p-6 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-rose-600" />
              {quarantineTargetBatch.isQuarantined ? 'Dỡ bỏ phong tỏa Lô hàng?' : 'Phong tỏa Lô hàng lỗi?'}
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Lô hàng: <strong className="text-blue-600 font-mono">{quarantineTargetBatch.batchCode}</strong>
              <br />
              Sản phẩm: <strong>{quarantineTargetBatch.productName}</strong>
              <br />
              {quarantineTargetBatch.isQuarantined
                ? 'Sau khi dỡ bỏ phong tỏa, số lượng còn lại của lô này sẽ được cộng lại vào tồn kho mở bán.'
                : 'Khi phong tỏa, toàn bộ số lượng tồn kho còn lại của lô này sẽ bị tạm khóa bán ngay lập tức để ngăn giao sản phẩm lỗi tới khách hàng.'}
            </p>

            {!quarantineTargetBatch.isQuarantined && (
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Lý do phong tỏa <span className="text-rose-600">*</span>
                </label>
                <textarea
                  rows={3}
                  value={quarantineReason}
                  onChange={(e) => setQuarantineReason(e.target.value)}
                  placeholder="Ví dụ: Phát hiện lỗi bung keo mép đế hàng loạt từ các phiếu đổi trả của khách..."
                  className="w-full p-2.5 text-xs rounded-xl border border-slate-200 outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsQuarantineModalOpen(false)}
                className="h-9 px-4 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmQuarantine()}
                disabled={quarantining || (!quarantineTargetBatch.isQuarantined && !quarantineReason.trim())}
                className={`h-9 px-4 rounded-xl text-xs font-bold text-white transition flex items-center gap-1.5 ${
                  quarantineTargetBatch.isQuarantined
                    ? 'bg-slate-800 hover:bg-slate-900'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {quarantining && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {quarantineTargetBatch.isQuarantined ? 'Xác nhận dỡ khóa' : 'Xác nhận phong tỏa'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
