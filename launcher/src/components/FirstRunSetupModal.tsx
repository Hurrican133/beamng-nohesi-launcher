import React from 'react';
import {
  Download,
  FolderSearch,
  HardDrive,
  ScanSearch,
  Settings,
} from 'lucide-react';
import type { AppPaths } from '../types/ipc';
import { useAppStore } from '../store/useAppStore';
import { ActionButton, NoHesiModal, StatusDot } from './ui';

interface SetupPathItem {
  field: keyof AppPaths;
  title: string;
  required: boolean;
  kind: 'file' | 'folder';
  dialogTitle: string;
  hint: string;
}

const SETUP_PATH_ITEMS: ReadonlyArray<SetupPathItem> = [
  {
    field: 'beamngInstallDir',
    title: 'BeamNG.drive (Instalação)',
    required: true,
    kind: 'folder',
    dialogTitle: 'Selecionar pasta de instalação do BeamNG.drive',
    hint: 'Pasta onde se encontra o BeamNG.drive.exe',
  },
  {
    field: 'beamngUserDir',
    title: 'BeamNG.drive (Utilizador)',
    required: true,
    kind: 'folder',
    dialogTitle: 'Selecionar Pasta de Utilizador do BeamNG.drive',
    hint: 'Pasta de perfil com a subpasta mods/',
  },
  {
    field: 'beammpLauncherExe',
    title: 'BeamMP-Launcher.exe',
    required: false,
    kind: 'file',
    dialogTitle: 'Selecionar BeamMP-Launcher.exe',
    hint: 'Necessário para entrar em salas multiplayer',
  },
  {
    field: 'beammpServerExe',
    title: 'BeamMP-Server.exe',
    required: false,
    kind: 'file',
    dialogTitle: 'Selecionar BeamMP-Server.exe',
    hint: 'Necessário para alojar o teu servidor NoHesi',
  },
];

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const FirstRunSetupModal: React.FC = () => {
  const isInitialized = useAppStore((s) => s.isInitialized);
  const isPreviewMode = useAppStore((s) => s.isPreviewMode);
  const firstRunDismissed = useAppStore((s) => s.firstRunDismissed);
  const detection = useAppStore((s) => s.detection);
  const config = useAppStore((s) => s.config);
  const isBusy = useAppStore((s) => s.isBusy);
  const beammpDownloadProgress = useAppStore((s) => s.beammpDownloadProgress);

  const dismissFirstRun = useAppStore((s) => s.dismissFirstRun);
  const autoDetectPaths = useAppStore((s) => s.autoDetectPaths);
  const browseAndSetPath = useAppStore((s) => s.browseAndSetPath);
  const downloadBeamMPServer = useAppStore((s) => s.downloadBeamMPServer);
  const openSettingsTab = useAppStore((s) => s.openSettingsTab);

  const criticalReady =
    detection.beamngInstallDir.found && detection.beamngUserDir.found;

  const shouldOpen =
    isInitialized && !isPreviewMode && !firstRunDismissed && !criticalReady;

  const foundCount = Object.values(detection).filter((d) => d.found).length;

  const handleOpenFullSetup = () => {
    dismissFirstRun();
    openSettingsTab('setup');
  };

  return (
    <NoHesiModal
      open={shouldOpen}
      onClose={dismissFirstRun}
      closeOnBackdrop={false}
      kicker="CONFIGURAÇÃO INICIAL · NOHESI LAUNCHER"
      title="Configurar Caminhos do BeamNG & BeamMP"
      subtitle="Faltam caminhos essenciais do BeamNG.drive. Usa Auto-Detetar ou seleciona manualmente as pastas para desbloquear o Mod NoHesi."
      maxWidth="lg"
      footer={
        <>
          <ActionButton variant="ghost" size="sm" onClick={dismissFirstRun}>
            Configurar depois
          </ActionButton>

          <div className="flex items-center gap-2">
            <ActionButton
              variant="secondary"
              size="sm"
              icon={<Settings className="h-3.5 w-3.5" />}
              onClick={handleOpenFullSetup}
            >
              Definições → Caminhos &amp; Setup
            </ActionButton>

            {criticalReady && (
              <ActionButton variant="primary" size="sm" onClick={dismissFirstRun}>
                Continuar
              </ActionButton>
            )}
          </div>
        </>
      }
    >
      <div className="space-y-4">
        {/* Readiness & Auto-Detect Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-white/[0.08] bg-[#0B0E13] px-3.5 py-3">
          <div className="flex items-center gap-2.5">
            <StatusDot status={criticalReady ? 'online' : 'warning'} size="md" />
            <div>
              <div className="telemetry-num text-[12px] font-bold text-[#F4F6F8]">
                {foundCount}/4 caminhos detetados
              </div>
              <div className="text-[11px] text-[#94A3B8]">
                Instalação e Pasta de Utilizador do BeamNG.drive são obrigatórias.
              </div>
            </div>
          </div>

          <ActionButton
            variant="primary"
            size="sm"
            loading={isBusy.detecting}
            icon={<ScanSearch className="h-3.5 w-3.5" />}
            onClick={() => void autoDetectPaths()}
          >
            Auto-Detetar
          </ActionButton>
        </div>

        {/* 2x2 Path Grid */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {SETUP_PATH_ITEMS.map((item) => {
            const status = detection[item.field];
            const currentVal = config.paths[item.field] || status.path;
            const isServerField = item.field === 'beammpServerExe';

            return (
              <div
                key={item.field}
                className="flex flex-col justify-between rounded-[9px] border border-white/[0.08] bg-[#0F1218] p-3.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <HardDrive className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
                      <span className="truncate text-[12.5px] font-bold text-[#F4F6F8]">
                        {item.title}
                      </span>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        status.found
                          ? 'border-[#10B981]/35 bg-[#10B981]/10 text-[#34D399]'
                          : item.required
                            ? 'border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#FBBF24]'
                            : 'border-white/[0.08] bg-[#141821] text-[#94A3B8]'
                      }`}
                    >
                      <StatusDot
                        status={
                          status.found ? 'online' : item.required ? 'warning' : 'idle'
                        }
                      />
                      <span>{status.found ? 'OK' : item.required ? 'Obrigatório' : 'Opcional'}</span>
                    </span>
                  </div>

                  <p className="mt-1 text-[11px] text-[#94A3B8]">{item.hint}</p>

                  <div
                    title={currentVal || undefined}
                    className="telemetry-num selectable mt-2.5 truncate rounded-[6px] border border-white/[0.08] bg-[#0B0E13] px-2.5 py-1.5 text-[11px] text-[#CBD5E1]"
                  >
                    {currentVal || 'Não definido'}
                  </div>

                  {isServerField && (isBusy.downloadingBeamMP || beammpDownloadProgress) && (
                    <div className="mt-2.5 rounded-[6px] border border-white/[0.08] bg-[#0B0E13] p-2">
                      <div className="flex items-center justify-between gap-2 text-[10.5px]">
                        <span className="truncate text-[#CBD5E1]">
                          {beammpDownloadProgress?.message || 'A descarregar BeamMP-Server...'}
                        </span>
                        <span className="telemetry-num shrink-0 font-bold text-[#FFFFFF]">
                          {beammpDownloadProgress?.stage === 'resolving'
                            ? '...'
                            : `${beammpDownloadProgress?.percent ?? 0}%`}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[#141821]">
                        <div
                          className={`h-full rounded-full transition-all duration-150 ${
                            beammpDownloadProgress?.stage === 'error'
                              ? 'bg-[#E11D48]'
                              : beammpDownloadProgress?.stage === 'done'
                                ? 'bg-[#10B981]'
                                : 'bg-[#FFFFFF]'
                          }`}
                          style={{
                            width: `${Math.max(4, Math.min(100, beammpDownloadProgress?.percent ?? 0))}%`,
                          }}
                        />
                      </div>
                      {beammpDownloadProgress && beammpDownloadProgress.totalBytes > 0 && (
                        <div className="telemetry-num mt-1 text-[10px] text-[#64748B]">
                          {formatBytes(beammpDownloadProgress.downloadedBytes)} /{' '}
                          {formatBytes(beammpDownloadProgress.totalBytes)}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-end gap-1.5">
                  {isServerField && (
                    <ActionButton
                      variant={status.found ? 'secondary' : 'primary'}
                      size="xs"
                      loading={isBusy.downloadingBeamMP}
                      icon={<Download className="h-3 w-3" />}
                      onClick={() => void downloadBeamMPServer()}
                    >
                      Descarregar BeamMP-Server
                    </ActionButton>
                  )}

                  <ActionButton
                    variant="secondary"
                    size="xs"
                    disabled={isServerField && isBusy.downloadingBeamMP}
                    icon={<FolderSearch className="h-3 w-3" />}
                    onClick={() =>
                      void browseAndSetPath(item.field, item.kind, item.dialogTitle)
                    }
                  >
                    Procurar...
                  </ActionButton>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </NoHesiModal>
  );
};
