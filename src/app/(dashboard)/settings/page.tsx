"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { PlanLimitDialog } from "@/components/billing/PlanLimitDialog";
import { StatusTag } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { InputField, SelectField } from "@/components/ui/Input";
import { Card, ErrorBanner, LoadingSkeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/ToastRegion";
import { ApiClientError, useApiClient } from "@/hooks/useApiClient";
import type { BankAccountDto, WorkspaceDto, WorkspaceMemberDto } from "@/shared/types/api";

export default function SettingsPage() {
  const router = useRouter();
  const { request } = useApiClient();
  const { notify } = useToast();

  const [workspace, setWorkspace] = useState<WorkspaceDto | null>(null);
  const [members, setMembers] = useState<WorkspaceMemberDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Profile & bank form
  const [name, setName] = useState("");
  const [businessWhatsapp, setBusinessWhatsapp] = useState("");
  const [timezone, setTimezone] = useState("Asia/Jakarta");
  const [invoicePrefix, setInvoicePrefix] = useState("KT");
  const [bankAccounts, setBankAccounts] = useState<BankAccountDto[]>([]);
  const [byoGatewayProvider, setByoGatewayProvider] = useState<string>("");
  const [byoGatewaySecret, setByoGatewaySecret] = useState("");
  const [byoWabaToken, setByoWabaToken] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Team invite form
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviting, setInviting] = useState(false);
  const [removingMemberId, setRemovingMemberId] = useState<string | null>(null);

  // Delete workspace confirmation
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deletingWorkspace, setDeletingWorkspace] = useState(false);

  const [limitDialogMessage, setLimitDialogMessage] = useState<string | null>(null);

  const [reloadTick, setReloadTick] = useState(0);

  const loadSettings = useCallback(() => {
    setLoading(true);
    setError(null);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      request<{ data: WorkspaceDto }>("/api/v1/workspaces/current"),
      request<{ data: WorkspaceMemberDto[] }>("/api/v1/workspaces/current/members"),
    ])
      .then(([wsRes, membersRes]) => {
        if (!active) return;
        const ws = wsRes.data;
        setWorkspace(ws);
        setMembers(membersRes.data);
        setName(ws.name);
        setBusinessWhatsapp(ws.businessWhatsapp ?? "");
        setTimezone(ws.timezone);
        setInvoicePrefix(ws.invoicePrefix);
        setBankAccounts(Array.isArray(ws.bankAccounts) ? ws.bankAccounts : []);
        setByoGatewayProvider(ws.byoGatewayProvider ?? "");
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active || (err instanceof DOMException && err.name === "AbortError")) return;
        setError(err instanceof ApiClientError ? err.message : "Gagal memuat pengaturan workspace.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [request, reloadTick]);

  const isOwner = workspace?.role === "OWNER";

  function addBankAccount() {
    if (bankAccounts.length >= 5) return;
    setBankAccounts((prev) => [
      ...prev,
      { bankName: "", accountNumber: "", accountHolder: name || "" },
    ]);
  }

  function updateBankAccount(idx: number, patch: Partial<BankAccountDto>) {
    setBankAccounts((prev) => prev.map((b, i) => (i === idx ? { ...b, ...patch } : b)));
  }

  function removeBankAccount(idx: number) {
    setBankAccounts((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSaveWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isOwner) return;

    setSavingProfile(true);
    try {
      const cleanBanks = bankAccounts
        .filter((b) => b.bankName.trim() && b.accountNumber.trim() && b.accountHolder.trim())
        .map((b) => ({
          bankName: b.bankName.trim(),
          accountNumber: b.accountNumber.trim(),
          accountHolder: b.accountHolder.trim(),
        }));

      const payload: Record<string, unknown> = {
        name: name.trim(),
        businessWhatsapp: businessWhatsapp.trim() || null,
        timezone,
        invoicePrefix: invoicePrefix.trim().toUpperCase(),
        bankAccounts: cleanBanks,
      };

      if (byoGatewayProvider) {
        payload.byoGatewayProvider = byoGatewayProvider;
      }
      if (byoGatewaySecret.trim()) {
        payload.byoGatewaySecret = byoGatewaySecret.trim();
      }
      if (byoWabaToken.trim()) {
        payload.byoWabaToken = byoWabaToken.trim();
      }

      const res = await request<{ data: WorkspaceDto }>("/api/v1/workspaces/current", {
        method: "PATCH",
        body: payload,
      });

      setWorkspace(res.data);
      setByoGatewaySecret("");
      setByoWabaToken("");
      notify("Pengaturan workspace berhasil disimpan.", "success");
    } catch (err: unknown) {
      if (
        err instanceof ApiClientError &&
        (err.code === "PLAN_UPGRADE_REQUIRED" || err.code === "PLAN_LIMIT_REACHED")
      ) {
        setLimitDialogMessage(err.message);
      } else {
        notify(err instanceof ApiClientError ? err.message : "Gagal menyimpan pengaturan.", "error");
      }
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleInviteMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isOwner) return;
    if (inviteName.trim().length < 2 || !inviteEmail.includes("@")) {
      notify("Masukkan nama dan email anggota tim yang valid.", "error");
      return;
    }

    setInviting(true);
    try {
      await request("/api/v1/workspaces/current/members", {
        method: "POST",
        body: {
          name: inviteName.trim(),
          email: inviteEmail.trim().toLowerCase(),
          role: "FINANCE",
        },
      });
      setInviteName("");
      setInviteEmail("");
      notify("Anggota tim Finance berhasil ditambahkan.", "success");
      void loadSettings();
    } catch (err: unknown) {
      if (
        err instanceof ApiClientError &&
        (err.code === "PLAN_UPGRADE_REQUIRED" || err.code === "PLAN_LIMIT_REACHED")
      ) {
        setLimitDialogMessage(err.message);
      } else {
        notify(err instanceof ApiClientError ? err.message : "Gagal mengundang anggota.", "error");
      }
    } finally {
      setInviting(false);
    }
  }

  async function handleRemoveMember(memberId: string) {
    setRemovingMemberId(memberId);
    try {
      await request(`/api/v1/workspaces/current/members/${memberId}`, { method: "DELETE" });
      notify("Anggota tim telah dihapus dari workspace.", "info");
      void loadSettings();
    } catch (err: unknown) {
      notify(err instanceof ApiClientError ? err.message : "Gagal menghapus anggota.", "error");
    } finally {
      setRemovingMemberId(null);
    }
  }

  async function handleDeleteWorkspace() {
    if (!workspace || deleteConfirmText.trim() !== workspace.name) {
      notify("Ketik nama workspace persis untuk mengonfirmasi penghapusan.", "error");
      return;
    }
    setDeletingWorkspace(true);
    try {
      await request("/api/v1/workspaces/current", { method: "DELETE" });
      notify("Workspace dijadwalkan untuk dihapus (retensi 30 hari).", "info");
      setDeleteDialogOpen(false);
      router.push("/login");
    } catch (err: unknown) {
      notify(err instanceof ApiClientError ? err.message : "Gagal menghapus workspace.", "error");
    } finally {
      setDeletingWorkspace(false);
    }
  }

  if (loading) {
    return <LoadingSkeleton rows={6} />;
  }

  if (error || !workspace) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight text-text">Pengaturan Workspace</h1>
        <ErrorBanner message={error ?? "Gagal memuat workspace."} onRetry={() => void loadSettings()} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text">Pengaturan Workspace</h1>
          <p className="mt-1 text-sm text-text-muted">
            Kelola identitas usaha, rekening penerima transfer, integrasi pembayaran, dan anggota tim.
          </p>
        </div>
        <StatusTag tone="primary">Peran: {workspace.role}</StatusTag>
      </div>

      {!isOwner && (
        <div
          role="status"
          className="rounded-[12px] border border-warning/45 bg-surface p-4 text-sm text-text-muted"
        >
          Anda masuk dengan peran <strong className="text-text">FINANCE</strong> (hanya baca untuk
          pengaturan usaha). Hubungi Owner workspace untuk melakukan perubahan.
        </div>
      )}

      {/* Workspace Profile + Bank Accounts + Integrations */}
      <Card>
        <form onSubmit={handleSaveWorkspace} className="space-y-6">
          <div>
            <h2 className="text-base font-bold text-text">Profil usaha & penomoran</h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <InputField
                label="Nama usaha"
                requiredMark
                disabled={!isOwner}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <InputField
                label="Nomor WhatsApp usaha"
                disabled={!isOwner}
                value={businessWhatsapp}
                onChange={(e) => setBusinessWhatsapp(e.target.value)}
                placeholder="081234567890"
              />
              <SelectField
                label="Zona waktu"
                disabled={!isOwner}
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              >
                <option value="Asia/Jakarta">WIB (Asia/Jakarta)</option>
                <option value="Asia/Makassar">WITA (Asia/Makassar)</option>
                <option value="Asia/Jayapura">WIT (Asia/Jayapura)</option>
              </SelectField>
              <InputField
                label="Prefix nomor invoice"
                disabled={!isOwner}
                value={invoicePrefix}
                onChange={(e) => setInvoicePrefix(e.target.value.toUpperCase())}
                hint="2-8 huruf kapital/angka"
              />
            </div>
          </div>

          <div className="border-t border-border pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-text">Rekening bank penerima</h2>
                <p className="text-xs text-text-muted">
                  Maksimal 5 rekening ditampilkan pada halaman tagihan publik klien.
                </p>
              </div>
              {isOwner && bankAccounts.length < 5 && (
                <Button variant="secondary" size="sm" onClick={addBankAccount}>
                  + Tambah Rekening
                </Button>
              )}
            </div>

            <div className="mt-4 space-y-3">
              {bankAccounts.length === 0 ? (
                <p className="text-sm text-text-muted">Belum ada rekening bank tersimpan.</p>
              ) : (
                bankAccounts.map((bank, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 gap-3 rounded-[10px] border border-border bg-bg p-3 sm:grid-cols-12 sm:items-end"
                  >
                    <div className="sm:col-span-3">
                      <InputField
                        label="Bank"
                        disabled={!isOwner}
                        value={bank.bankName}
                        onChange={(e) => updateBankAccount(idx, { bankName: e.target.value })}
                        placeholder="BCA"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <InputField
                        label="Nomor rekening"
                        disabled={!isOwner}
                        value={bank.accountNumber}
                        onChange={(e) => updateBankAccount(idx, { accountNumber: e.target.value })}
                        className="font-mono"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <InputField
                        label="Atas nama"
                        disabled={!isOwner}
                        value={bank.accountHolder}
                        onChange={(e) => updateBankAccount(idx, { accountHolder: e.target.value })}
                      />
                    </div>
                    <div className="sm:col-span-1">
                      {isOwner && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => removeBankAccount(idx)}
                          aria-label={`Hapus rekening ${idx + 1}`}
                          className="w-full text-danger"
                        >
                          ×
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="border-t border-border pt-5">
            <h2 className="text-base font-bold text-text">Integrasi lanjutan (Pro & Bisnis)</h2>
            <p className="mt-1 text-xs text-text-muted">
              Kredensial dienkripsi di server menggunakan AES-256-GCM dan tidak pernah ditampilkan
              ulang.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <SelectField
                label="BYO-Gateway pembayaran (Pro+)"
                disabled={!isOwner}
                value={byoGatewayProvider}
                onChange={(e) => setByoGatewayProvider(e.target.value)}
              >
                <option value="">Belum dipilih</option>
                <option value="mayar">Mayar</option>
                <option value="midtrans">Midtrans</option>
                <option value="xendit">Xendit</option>
              </SelectField>

              <InputField
                label="Webhook Secret BYO-Gateway"
                type="password"
                disabled={!isOwner}
                value={byoGatewaySecret}
                onChange={(e) => setByoGatewaySecret(e.target.value)}
                placeholder={
                  workspace.hasByoGatewayCredentials
                    ? "Tersimpan (isi untuk mengganti)"
                    : "Masukkan secret key gateway Anda"
                }
              />

              <div className="sm:col-span-2">
                <InputField
                  label="Token BYO-WABA Meta Cloud API (Bisnis)"
                  type="password"
                  disabled={!isOwner}
                  value={byoWabaToken}
                  onChange={(e) => setByoWabaToken(e.target.value)}
                  placeholder={
                    workspace.hasByoWabaCredentials
                      ? "Tersimpan (isi untuk mengganti)"
                      : "Masukkan token WhatsApp Business API milik agensi Anda"
                  }
                />
              </div>
            </div>
          </div>

          {isOwner && (
            <div className="flex justify-end border-t border-border pt-4">
              <Button
                type="submit"
                variant="primary"
                loading={savingProfile}
                loadingLabel="Menyimpan..."
              >
                Simpan Pengaturan
              </Button>
            </div>
          )}
        </form>
      </Card>

      {/* Team Members */}
      <Card className="space-y-4">
        <div>
          <h2 className="text-base font-bold text-text">Anggota tim workspace</h2>
          <p className="mt-1 text-xs text-text-muted">
            Paket Bisnis mendukung hingga 5 anggota (Owner + staff Finance untuk kelola tagihan dan
            verifikasi transfer).
          </p>
        </div>

        <ul className="divide-y divide-border rounded-[10px] border border-border">
          {members.map((member) => (
            <li
              key={member.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
            >
              <div>
                <p className="font-semibold text-text">{member.name}</p>
                <p className="text-xs text-text-muted">{member.email}</p>
              </div>
              <div className="flex items-center gap-2">
                <StatusTag tone={member.role === "OWNER" ? "primary" : "neutral"}>
                  {member.role}
                </StatusTag>
                {isOwner && member.role !== "OWNER" && (
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={removingMemberId === member.id}
                    onClick={() => void handleRemoveMember(member.id)}
                    className="text-danger"
                  >
                    Hapus
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>

        {isOwner && (
          <form
            onSubmit={handleInviteMember}
            className="grid grid-cols-1 gap-3 border-t border-border pt-4 sm:grid-cols-12 sm:items-end"
          >
            <div className="sm:col-span-4">
              <InputField
                label="Nama staf Finance"
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder="Contoh: Dina Finance"
              />
            </div>
            <div className="sm:col-span-5">
              <InputField
                label="Email staf"
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="dina@studioanda.id"
              />
            </div>
            <div className="sm:col-span-3">
              <Button
                type="submit"
                variant="secondary"
                loading={inviting}
                loadingLabel="Mengundang..."
                className="w-full"
              >
                Undang Finance
              </Button>
            </div>
          </form>
        )}
      </Card>

      {/* Danger Zone */}
      {isOwner && (
        <Card className="border-danger/40">
          <h2 className="text-base font-bold text-danger">Hapus workspace</h2>
          <p className="mt-1 text-sm text-text-muted">
            Menghapus workspace akan menghentikan seluruh pengingat terjadwal dan menonaktifkan
            tautan tagihan publik. Data dijadwalkan bersih permanen setelah 30 hari.
          </p>
          <div className="mt-4">
            <Button variant="danger" onClick={() => setDeleteDialogOpen(true)}>
              Hapus Workspace Ini
            </Button>
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={deleteDialogOpen}
        title="Hapus workspace secara permanen?"
        description={`Ketik "${workspace.name}" untuk mengonfirmasi penghapusan workspace ini.`}
        confirmLabel="Ya, Hapus Workspace"
        confirmVariant="danger"
        loading={deletingWorkspace}
        onConfirm={() => void handleDeleteWorkspace()}
        onClose={() => {
          setDeleteDialogOpen(false);
          setDeleteConfirmText("");
        }}
      >
        <InputField
          label="Konfirmasi nama workspace"
          value={deleteConfirmText}
          onChange={(e) => setDeleteConfirmText(e.target.value)}
          placeholder={workspace.name}
        />
      </ConfirmDialog>

      <PlanLimitDialog
        open={Boolean(limitDialogMessage)}
        message={limitDialogMessage ?? ""}
        onClose={() => setLimitDialogMessage(null)}
      />
    </div>
  );
}
