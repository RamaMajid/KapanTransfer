"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { InputField, TextareaField } from "@/components/ui/Input";
import { EmptyState, ErrorBanner, LoadingSkeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/ToastRegion";
import { ApiClientError, useApiClient } from "@/hooks/useApiClient";
import type { ClientDto } from "@/shared/types/api";

interface ClientFormState {
  name: string;
  companyName: string;
  email: string;
  whatsappNumber: string;
  internalNotes: string;
}

const EMPTY_FORM: ClientFormState = {
  name: "",
  companyName: "",
  email: "",
  whatsappNumber: "",
  internalNotes: "",
};

export default function ClientsPage() {
  const { request } = useApiClient();
  const { notify } = useToast();

  const [clients, setClients] = useState<ClientDto[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<ClientDto | null>(null);
  const [form, setForm] = useState<ClientFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ClientDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadClients = useCallback(
    async (queryText: string) => {
      setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams({ limit: "50" });
        if (queryText.trim()) qs.set("q", queryText.trim());
        const res = await request<{ data: { items: ClientDto[] } }>(
          `/api/v1/clients?${qs.toString()}`,
        );
        setClients(res.data.items);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof ApiClientError ? err.message : "Gagal memuat daftar klien.");
      } finally {
        setLoading(false);
      }
    },
    [request],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadClients(search);
    }, 200);
    return () => clearTimeout(timer);
  }, [search, loadClients]);

  function openCreateModal() {
    setEditingClient(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setModalOpen(true);
  }

  function openEditModal(client: ClientDto) {
    setEditingClient(client);
    setForm({
      name: client.name,
      companyName: client.companyName ?? "",
      email: client.email ?? "",
      whatsappNumber: client.whatsappNumber,
      internalNotes: client.internalNotes ?? "",
    });
    setFieldErrors({});
    setModalOpen(true);
  }

  async function handleSave(event?: FormEvent) {
    event?.preventDefault();
    const errs: Record<string, string> = {};
    if (form.name.trim().length < 2) errs.name = "Nama klien minimal 2 karakter.";
    if (!form.whatsappNumber.trim()) errs.whatsappNumber = "Nomor WhatsApp klien wajib diisi.";
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setSaving(true);
    setFieldErrors({});
    try {
      const payload = {
        name: form.name.trim(),
        companyName: form.companyName.trim() || null,
        email: form.email.trim() || null,
        whatsappNumber: form.whatsappNumber.trim(),
        internalNotes: form.internalNotes.trim() || null,
      };

      if (editingClient) {
        await request(`/api/v1/clients/${editingClient.id}`, {
          method: "PATCH",
          body: payload,
        });
        notify("Data klien berhasil diperbarui.", "success");
      } else {
        await request("/api/v1/clients", {
          method: "POST",
          body: payload,
        });
        notify("Klien baru berhasil ditambahkan.", "success");
      }
      setModalOpen(false);
      void loadClients(search);
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        const mapped: Record<string, string> = {};
        for (const [k, v] of Object.entries(err.fields)) {
          if (v[0]) mapped[k] = v[0];
        }
        setFieldErrors(mapped);
        notify(err.message, "error");
      } else {
        notify("Gagal menyimpan data klien.", "error");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await request(`/api/v1/clients/${deleteTarget.id}`, { method: "DELETE" });
      notify(`Klien ${deleteTarget.name} dihapus.`, "info");
      setDeleteTarget(null);
      void loadClients(search);
    } catch (err: unknown) {
      notify(err instanceof ApiClientError ? err.message : "Gagal menghapus klien.", "error");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text">Direktori Klien</h1>
          <p className="mt-1 text-sm text-text-muted">
            Simpan kontak WhatsApp dan email klien agar pembuatan tagihan berikutnya cukup 1 klik.
          </p>
        </div>
        <Button variant="primary" onClick={openCreateModal}>
          Tambah Klien
        </Button>
      </div>

      <div className="max-w-md">
        <InputField
          label="Cari klien"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama, perusahaan, WA, atau email..."
        />
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void loadClients(search)} />}

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : clients.length === 0 ? (
        <EmptyState
          title={search ? "Tidak ada klien yang cocok" : "Belum ada data klien"}
          description={
            search
              ? "Coba kata kunci lain atau tambahkan kontak klien baru."
              : "Tambahkan klien pertama Anda lengkap dengan nomor WhatsApp untuk pengiriman pengingat."
          }
          action={
            <Button variant="primary" onClick={openCreateModal}>
              Tambah Klien Pertama
            </Button>
          }
        />
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-hidden rounded-[14px] border border-border bg-surface md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-elevated text-xs font-semibold text-text-muted">
                <tr>
                  <th className="px-4 py-3">Nama & Perusahaan</th>
                  <th className="px-4 py-3">WhatsApp</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {clients.map((client) => (
                  <tr key={client.id} className="hover:bg-surface-elevated/50">
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-text">{client.name}</p>
                      {client.companyName && (
                        <p className="text-xs text-text-muted">{client.companyName}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-text tabular-nums">
                      +{client.whatsappNumber}
                    </td>
                    <td className="px-4 py-3.5 text-text-muted">{client.email ?? "-"}</td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Button variant="secondary" size="sm" onClick={() => openEditModal(client)}>
                          Ubah
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeleteTarget(client)}
                          className="text-danger hover:text-danger"
                        >
                          Hapus
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {clients.map((client) => (
              <article
                key={client.id}
                className="rounded-[14px] border border-border bg-surface p-4"
              >
                <p className="font-bold text-text">{client.name}</p>
                {client.companyName && (
                  <p className="text-xs text-text-muted">{client.companyName}</p>
                )}
                <dl className="mt-3 space-y-1 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-text-muted">WhatsApp</dt>
                    <dd className="font-mono font-medium text-text tabular-nums">
                      +{client.whatsappNumber}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-text-muted">Email</dt>
                    <dd className="truncate text-text">{client.email ?? "-"}</dd>
                  </div>
                </dl>
                <div className="mt-4 flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openEditModal(client)}
                    className="flex-1"
                  >
                    Ubah
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeleteTarget(client)}
                    className="text-danger"
                  >
                    Hapus
                  </Button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {/* Add/Edit Dialog */}
      <ConfirmDialog
        open={modalOpen}
        title={editingClient ? "Ubah data klien" : "Tambah klien baru"}
        confirmLabel={editingClient ? "Simpan Perubahan" : "Simpan Klien"}
        loading={saving}
        onConfirm={() => void handleSave()}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <InputField
            label="Nama kontak klien"
            requiredMark
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            error={fieldErrors.name}
            placeholder="Contoh: Ibu Ratna"
          />
          <InputField
            label="Nama perusahaan / instansi"
            value={form.companyName}
            onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
            error={fieldErrors.companyName}
            placeholder="Opsional, contoh: PT Sinar Karya"
          />
          <InputField
            label="Nomor WhatsApp"
            requiredMark
            value={form.whatsappNumber}
            onChange={(e) => setForm((f) => ({ ...f, whatsappNumber: e.target.value }))}
            error={fieldErrors.whatsappNumber}
            hint="Otomatis dinormalisasi ke format 628..."
            placeholder="081234567890"
          />
          <InputField
            label="Email"
            type="email"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            error={fieldErrors.email}
            placeholder="Opsional, untuk pengingat Auto-Email"
          />
          <TextareaField
            label="Catatan internal"
            rows={2}
            value={form.internalNotes}
            onChange={(e) => setForm((f) => ({ ...f, internalNotes: e.target.value }))}
            placeholder="Tidak ditampilkan ke klien"
          />
        </form>
      </ConfirmDialog>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus klien dari daftar?"
        description={
          deleteTarget
            ? `Klien ${deleteTarget.name} akan disembunyikan dari daftar aktif. Riwayat tagihan lama tetap terjaga.`
            : undefined
        }
        confirmLabel="Ya, Hapus Klien"
        confirmVariant="danger"
        loading={deleting}
        onConfirm={() => void handleDeleteConfirm()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
