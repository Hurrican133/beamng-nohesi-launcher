import { app } from 'electron';
import fs from 'fs';
import http from 'http';
import https from 'https';
import path from 'path';
import type { DownloadBeamMPServerResult, DownloadProgress } from '../../src/types/ipc';

const GITHUB_LATEST_RELEASE_URL =
  'https://api.github.com/repos/BeamMP/BeamMP-Server/releases/latest';
const USER_AGENT = 'BeamNG-NoHesi-Launcher';
const MAX_REDIRECTS = 10;
const REQUEST_TIMEOUT_MS = 30_000;
const MIN_VALID_EXE_BYTES = 50 * 1024;

interface GitHubAsset {
  name?: string;
  browser_download_url?: string;
  size?: number;
}

interface GitHubRelease {
  tag_name?: string;
  assets?: GitHubAsset[];
}

let isDownloading = false;

export function getManagedBeamMPServerPath(): string {
  return path.join(app.getPath('userData'), 'beammp-server', 'BeamMP-Server.exe');
}

function getClientForUrl(urlStr: string): typeof https | typeof http {
  const parsed = new URL(urlStr);
  return parsed.protocol === 'http:' ? http : https;
}

function fetchJson<T>(urlStr: string, redirectDepth = 0): Promise<T> {
  return new Promise((resolve, reject) => {
    if (redirectDepth > MAX_REDIRECTS) {
      reject(new Error('Demasiados redirecionamentos ao consultar o GitHub.'));
      return;
    }

    const client = getClientForUrl(urlStr);
    const req = client.get(
      urlStr,
      {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/vnd.github+json',
        },
        timeout: REQUEST_TIMEOUT_MS,
      },
      (res) => {
        const status = res.statusCode ?? 0;

        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          const nextUrl = new URL(res.headers.location, urlStr).toString();
          fetchJson<T>(nextUrl, redirectDepth + 1).then(resolve, reject);
          return;
        }

        if (status < 200 || status >= 300) {
          res.resume();
          if (status === 403 || status === 429) {
            reject(
              new Error(
                `Limite de pedidos da API do GitHub atingido (HTTP ${status}). Tenta novamente dentro de alguns minutos.`
              )
            );
            return;
          }
          reject(new Error(`Erro ao consultar GitHub Releases (HTTP ${status}).`));
          return;
        }

        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          try {
            const raw = Buffer.concat(chunks).toString('utf-8');
            resolve(JSON.parse(raw) as T);
          } catch (err) {
            reject(
              new Error(
                `Resposta inválida da API do GitHub: ${
                  err instanceof Error ? err.message : String(err)
                }`
              )
            );
          }
        });
        res.on('error', reject);
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Tempo limite excedido ao contactar o GitHub.'));
    });
    req.on('error', (err) => {
      reject(new Error(`Falha de ligação à internet: ${err.message}`));
    });
  });
}

function downloadFileWithRedirects(
  urlStr: string,
  tmpDestPath: string,
  fallbackTotalBytes: number,
  onChunk: (downloadedBytes: number, totalBytes: number) => void,
  redirectDepth = 0
): Promise<{ downloadedBytes: number; expectedBytes: number }> {
  return new Promise((resolve, reject) => {
    if (redirectDepth > MAX_REDIRECTS) {
      reject(new Error('Demasiados redirecionamentos durante a transferência.'));
      return;
    }

    const client = getClientForUrl(urlStr);
    const req = client.get(
      urlStr,
      {
        headers: {
          'User-Agent': USER_AGENT,
        },
        timeout: REQUEST_TIMEOUT_MS,
      },
      (res) => {
        const status = res.statusCode ?? 0;

        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          const nextUrl = new URL(res.headers.location, urlStr).toString();
          downloadFileWithRedirects(
            nextUrl,
            tmpDestPath,
            fallbackTotalBytes,
            onChunk,
            redirectDepth + 1
          ).then(resolve, reject);
          return;
        }

        if (status < 200 || status >= 300) {
          res.resume();
          reject(new Error(`Falha ao transferir BeamMP-Server.exe (HTTP ${status}).`));
          return;
        }

        const headerLen = Number.parseInt(String(res.headers['content-length'] ?? '0'), 10);
        const totalBytes =
          Number.isFinite(headerLen) && headerLen > 0 ? headerLen : fallbackTotalBytes;

        let downloadedBytes = 0;
        let settled = false;
        const fileStream = fs.createWriteStream(tmpDestPath);

        const fail = (err: Error) => {
          if (settled) return;
          settled = true;
          fileStream.destroy();
          res.destroy();
          reject(err);
        };

        res.on('data', (chunk: Buffer) => {
          downloadedBytes += chunk.length;
          onChunk(downloadedBytes, totalBytes);
        });

        res.on('error', (err) => fail(new Error(`Erro durante a transferência: ${err.message}`)));
        fileStream.on('error', (err) =>
          fail(new Error(`Erro ao gravar ficheiro em disco: ${err.message}`))
        );

        fileStream.on('finish', () => {
          if (settled) return;
          settled = true;
          fileStream.close(() => {
            resolve({
              downloadedBytes,
              expectedBytes: Number.isFinite(headerLen) && headerLen > 0 ? headerLen : 0,
            });
          });
        });

        res.pipe(fileStream);
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Tempo limite excedido durante a transferência do servidor.'));
    });
    req.on('error', (err) => {
      reject(new Error(`Falha de rede durante a transferência: ${err.message}`));
    });
  });
}

function safeUnlink(targetPath: string): void {
  try {
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
  } catch {
    // ignore cleanup errors
  }
}

export async function downloadBeamMPServer(
  onProgress?: (progress: DownloadProgress) => void
): Promise<DownloadBeamMPServerResult> {
  if (isDownloading) {
    return {
      ok: false,
      error: 'Já existe uma transferência do BeamMP-Server em curso.',
    };
  }

  isDownloading = true;
  const emit = (progress: DownloadProgress) => {
    try {
      onProgress?.(progress);
    } catch {
      // ignore listener errors
    }
  };

  const targetPath = getManagedBeamMPServerPath();
  const targetDir = path.dirname(targetPath);
  const tmpPath = `${targetPath}.tmp`;

  try {
    emit({
      percent: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      stage: 'resolving',
      message: 'A consultar a última versão oficial do BeamMP-Server...',
    });

    const release = await fetchJson<GitHubRelease>(GITHUB_LATEST_RELEASE_URL);
    const assets = Array.isArray(release.assets) ? release.assets : [];

    const exactAsset = assets.find(
      (a) => typeof a.name === 'string' && a.name.toLowerCase() === 'beammp-server.exe'
    );
    const patternAsset = assets.find(
      (a) => typeof a.name === 'string' && /^BeamMP-Server.*\.exe$/i.test(a.name)
    );
    const anyExeAsset = assets.find(
      (a) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.exe')
    );

    const chosenAsset = exactAsset || patternAsset || anyExeAsset;
    if (!chosenAsset?.browser_download_url) {
      throw new Error(
        'Não foi encontrado o executável Windows (BeamMP-Server.exe) na última release oficial do GitHub.'
      );
    }

    const versionTag = release.tag_name ? ` (${release.tag_name})` : '';
    const fallbackSize = typeof chosenAsset.size === 'number' && chosenAsset.size > 0 ? chosenAsset.size : 0;

    fs.mkdirSync(targetDir, { recursive: true });
    safeUnlink(tmpPath);

    emit({
      percent: 0,
      downloadedBytes: 0,
      totalBytes: fallbackSize,
      stage: 'downloading',
      message: `A transferir ${chosenAsset.name || 'BeamMP-Server.exe'}${versionTag}...`,
    });

    let lastEmitAt = 0;
    let lastPercent = -1;

    const { downloadedBytes, expectedBytes } = await downloadFileWithRedirects(
      chosenAsset.browser_download_url,
      tmpPath,
      fallbackSize,
      (downloaded, total) => {
        const now = Date.now();
        const percent = total > 0 ? Math.min(99, Math.round((downloaded / total) * 100)) : 0;
        if (now - lastEmitAt >= 80 || percent !== lastPercent) {
          lastEmitAt = now;
          lastPercent = percent;
          emit({
            percent,
            downloadedBytes: downloaded,
            totalBytes: total,
            stage: 'downloading',
            message: `A transferir BeamMP-Server.exe${versionTag}...`,
          });
        }
      }
    );

    if (downloadedBytes < MIN_VALID_EXE_BYTES) {
      throw new Error('O ficheiro transferido parece incompleto ou corrompido.');
    }
    if (expectedBytes > 0 && downloadedBytes !== expectedBytes) {
      throw new Error(
        `Transferência incompleta (${downloadedBytes} de ${expectedBytes} bytes recebidos).`
      );
    }

    try {
      fs.renameSync(tmpPath, targetPath);
    } catch (renameErr) {
      const code = (renameErr as NodeJS.ErrnoException)?.code;
      if (code === 'EPERM' || code === 'EBUSY') {
        throw new Error(
          'Não foi possível substituir o BeamMP-Server.exe porque está em execução. Para o servidor primeiro e tenta novamente.'
        );
      }
      throw renameErr;
    }

    emit({
      percent: 100,
      downloadedBytes,
      totalBytes: downloadedBytes,
      stage: 'done',
      message: `BeamMP-Server.exe${versionTag} instalado com sucesso!`,
    });

    return {
      ok: true,
      path: targetPath,
    };
  } catch (err) {
    safeUnlink(tmpPath);
    const errorMsg = err instanceof Error ? err.message : String(err);
    emit({
      percent: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      stage: 'error',
      message: errorMsg,
    });
    return {
      ok: false,
      error: errorMsg,
    };
  } finally {
    isDownloading = false;
  }
}
