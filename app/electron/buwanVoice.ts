import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { app } from 'electron';

export const buwanBaseUrl = 'http://127.0.0.1:18080/v1';
export const buwanModel = 'word-isekai-realtime';

let tunnel: { child: ChildProcessWithoutNullStreams; key: Promise<string> } | undefined;

export function connectBuwanVoice() {
  if (tunnel) return tunnel.key;

  const child = spawn('ssh', [
    '-T', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=8', '-o', 'StrictHostKeyChecking=yes',
    '-o', 'ExitOnForwardFailure=yes', '-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=2',
    '-L', '127.0.0.1:18080:127.0.0.1:18080', '-L', '127.0.0.1:22442:127.0.0.1:22442', 'buwan-3090',
    'cat "$HOME/word-isekai-voice/api-key" && exec sleep 86400',
  ], { windowsHide: true, stdio: 'pipe' });
  child.stdin.end();
  child.stderr.resume();

  const key = new Promise<string>((resolve, reject) => {
    let output = '';
    const timer = setTimeout(() => child.kill(), 12000);
    const disconnect = () => {
      clearTimeout(timer);
      if (tunnel?.child === child) tunnel = undefined;
      reject(new Error('无法连接 buwan-3090。请检查 Tailscale、SSH 登录和本机端口 18080。'));
    };
    child.once('error', disconnect);
    child.once('close', disconnect);
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', function readKey(chunk: string) {
      output += chunk;
      const line = output.split(/\r?\n/).find((value) => /^[0-9a-f]{64}$/.test(value));
      if (line) {
        clearTimeout(timer);
        child.stdout.off('data', readKey);
        child.stdout.resume();
        resolve(line);
      } else if (output.length > 4096) {
        child.kill();
      }
    });
  });
  tunnel = { child, key };
  return key;
}

app.once('will-quit', () => { tunnel?.child.kill(); });
