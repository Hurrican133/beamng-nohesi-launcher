import { app } from 'electron';
import fs from 'fs';
import type http from 'http';
import https from 'https';
import path from 'path';
import type { DownloadBeamMPServerResult, DownloadProgress } from '../../src/types/ipc';

const GITHUB_LATEST_RELEASE_URL =
  'https://api.github.com/repos/BeamMP/BeamMP-Server/releases/latest';
const USER_AGENT = 'BeamNG-NoHesi-Launcher';
const MAX_REDIRECTS = 10;
const REQUEST_TIMEOUT_MS = 30_000;
const MAX_JSON_RESPONSE_BYTES = 2 * 1024 * 1024; // 2 MB
const MIN_VALID_EXE_BYTES = 50 * 1024;
const MAX_SERVER_DOWNLOAD_BYTES = 256 * 1024 * 1024; // 256 MB hard cap

const ALLOWED_GITHUB_HOSTS = new Set([
  'github.com',
  'api.github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'raw.githubusercontent.com',
  'codeload.github.com',
]);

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

function validateTrustedGitHubHttpsUrl(urlStr: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    throw new Error('URL de transferência inválido.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Apenas ligações HTTPS seguras são permitidas.');
  }
  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_GITHUB_HOSTS.has(host)) {
    throw new Error(`Host não autorizado para transferência: ${host}`);
  }
  return parsed;
}

function fetchJson<T>(urlStr: string, redirectDepth = 0): Promise<T> {
  return new Promise((resolve, reject) => {
    if (redirectDepth > MAX_REDIRECTS) {
      reject(new Error('Demasiados redirecionamentos ao consultar o GitHub.'));
      return;
    }

    let parsed: URL;
    try {
      parsed = validateTrustedGitHubHttpsUrl(urlStr);
    } catch (err) {
      reject(err instanceof Error ? err : new Error(String(err)));
      return;
    }

    let settled = false;
    const finishResolve = (val: T) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    const finishReject = (err: Error) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    const req = https.get(
      parsed,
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
          let nextUrl: string;
          try {
            nextUrl = new URL(res.headers.location, parsed.toString()).toString();
          } catch {
            finishReject(new Error('Cabeçalho de redirecionamento inválido recebido do GitHub.'));
            return;
          }
          fetchJson<T>(nextUrl, redirectDepth + 1).then(finishResolve, finishReject);
          return;
        }

        if (status < 200 || status >= 300) {
          res.resume();
          if (status === 403 || status === 429) {
            finishReject(
              new Error(
                `Limite de pedidos da API do GitHub atingido (HTTP ${status}). Tenta novamente dentro de alguns minutos.`
              )
            );
            return;
          }
          finishReject(new Error(`Erro ao consultar GitHub Releases (HTTP ${status}).`));
          return;
        }

        const chunks: Buffer[] = [];
        let totalBytes = 0;
        res.on('data', (chunk: Buffer) => {
          if (settled) return;
          totalBytes += chunk.length;
          if (totalBytes > MAX_JSON_RESPONSE_BYTES) {
            res.destroy();
            req.destroy();
            finishReject(new Error('Resposta da API do GitHub excedeu o limite máximo permitido.'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('aborted', () => {
          finishReject(new Error('Ligação ao GitHub interrompida inesperadamente.'));
        });
        res.on('end', () => {
          try {
            const raw = Buffer.concat(chunks).toString('utf-8');
            finishResolve(JSON.parse(raw) as T);
          } catch (err) {
            finishReject(
              new Error(
                `Resposta inválida da API do GitHub: ${
                  err instanceof Error ? err.message : String(err)
                }`
              )
            );
          }
        });
        res.on('error', (err) => finishReject(err));
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Tempo limite excedido ao contactar o GitHub.'));
    });
    req.on('error', (err) => {
      finishReject(new Error(`Falha de ligação à internet: ${err.message}`));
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

    let parsed: URL;
    try {
      parsed = validateTrustedGitHubHttpsUrl(urlStr);
    } catch (err) {
      reject(err instanceof Error ? err : new Error(String(err)));
      return;
    }

    let settled = false;
    let activeRes: http.IncomingMessage | null = null;
    let fileStream: fs.WriteStream | null = null;

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      try {
        activeRes?.destroy();
      } catch {
        // ignore
      }
      const stream = fileStream;
      fileStream = null;
      if (stream && !stream.closed) {
        let rejected = false;
        const done = () => {
          if (rejected) return;
          rejected = true;
          clearTimeout(fallbackTimer);
          reject(err);
        };
        const fallbackTimer = setTimeout(done, 1000);
        fallbackTimer.unref();
        stream.once('close', done);
        try {
          stream.destroy();
        } catch {
          done();
        }
      } else {
        reject(err);
      }
    };

    const req = https.get(
      parsed,
      {
        headers: {
          'User-Agent': USER_AGENT,
        },
        timeout: REQUEST_TIMEOUT_MS,
      },
      (res) => {
        activeRes = res;
        const status = res.statusCode ?? 0;

        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          let nextUrl: string;
          try {
            nextUrl = new URL(res.headers.location, parsed.toString()).toString();
          } catch {
            fail(
              new Error('Cabeçalho de redirecionamento inválido recebido durante a transferência.')
            );
            return;
          }
          downloadFileWithRedirects(
            nextUrl,
            tmpDestPath,
            fallbackTotalBytes,
            onChunk,
            redirectDepth + 1
          ).then(
            (result) => {
              if (!settled) {
                settled = true;
                resolve(result);
              }
            },
            (err) => {
              fail(err instanceof Error ? err : new Error(String(err)));
            }
          );
          return;
        }

        if (status < 200 || status >= 300) {
          res.resume();
          fail(new Error(`Falha ao transferir BeamMP-Server.exe (HTTP ${status}).`));
          return;
        }

        const headerLen = Number.parseInt(String(res.headers['content-length'] ?? '0'), 10);
        if (Number.isFinite(headerLen) && headerLen > MAX_SERVER_DOWNLOAD_BYTES) {
          res.resume();
          fail(
            new Error(
              'O ficheiro BeamMP-Server.exe excede o limite máximo permitido de segurança (256 MB).'
            )
          );
          return;
        }

        const totalBytes =
          Number.isFinite(headerLen) && headerLen > 0 ? headerLen : fallbackTotalBytes;

        let downloadedBytes = 0;
        const stream = fs.createWriteStream(tmpDestPath);
        fileStream = stream;

        res.on('data', (chunk: Buffer) => {
          if (settled) return;
          downloadedBytes += chunk.length;
          if (downloadedBytes > MAX_SERVER_DOWNLOAD_BYTES) {
            req.destroy();
            fail(
              new Error(
                'Transferência cancelada: o ficheiro excedeu o limite máximo permitido (256 MB).'
              )
            );
            return;
          }
          onChunk(downloadedBytes, totalBytes);
        });

        res.on('aborted', () => {
          fail(new Error('Transferência interrompida inesperadamente pelo servidor.'));
        });

        res.on('error', (err) => fail(new Error(`Erro durante a transferência: ${err.message}`)));
        stream.on('error', (err) =>
          fail(new Error(`Erro ao gravar ficheiro em disco: ${err.message}`))
        );

        stream.on('finish', () => {
          if (settled) return;
          settled = true;
          fileStream = null;
          stream.close(() => {
            resolve({
              downloadedBytes,
              expectedBytes: Number.isFinite(headerLen) && headerLen > 0 ? headerLen : 0,
            });
          });
        });

        res.pipe(stream);
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Tempo limite excedido durante a transferência do servidor.'));
    });
    req.on('error', (err) => {
      fail(new Error(`Falha de rede durante a transferência: ${err.message}`));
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
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;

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

    const chosenAsset = exactAsset || patternAsset;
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
