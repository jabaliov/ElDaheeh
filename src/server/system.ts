import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const quiet = (cmd: string, args: string[], env = process.env) => execFile(cmd, args, { env }, () => {});

/** تنبيه من النظام نفسه، يوصل حتى لو نافذة التطبيق مقفلة. النص يمر كوسيط لا كشيفرة. */
export function notify(title: string, body: string) {
  if (process.env.ELDAHEEH_QUIET) return;
  if (process.platform === 'darwin')
    quiet('osascript', ['-e', 'on run a', '-e', 'display notification (item 2 of a) with title (item 1 of a)', '-e', 'end run', title, body]);
  else if (process.platform === 'win32')
    quiet('powershell', ['-NoProfile', '-Command', `
      [void][Windows.UI.Notifications.ToastNotificationManager,Windows.UI.Notifications,ContentType=WindowsRuntime]
      $x=[Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent(1)
      $t=$x.GetElementsByTagName('text'); $t[0].InnerText=$env:HT; $t[1].InnerText=$env:HB
      [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('ElDaheeh').Show([Windows.UI.Notifications.ToastNotification]::new($x))`],
      { ...process.env, HT: title, HB: body });
  else quiet('notify-send', ['--app-name=الدحيح', title, body]);
}

/** يفتح التطبيق كنافذة مستقلة في متصفح المستخدم، عشان يستفيد من تسجيل دخوله في يوتيوب */
export function openWindow(url: string) {
  if (process.env.ELDAHEEH_QUIET) return;
  const run = (cmd: string, args: string[]) => spawn(cmd, args, { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
  if (process.platform === 'darwin') {
    const app = ['Google Chrome', 'Microsoft Edge', 'Brave Browser', 'Chromium'].find(a =>
      ['/Applications', path.join(os.homedir(), 'Applications')].some(d => fs.existsSync(path.join(d, `${a}.app`))));
    return app ? run('open', ['-na', app, '--args', `--app=${url}`]) : run('open', [url]);
  }
  if (process.platform === 'win32') {
    const roots = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean) as string[];
    const exe = ['Google\\Chrome\\Application\\chrome.exe', 'Microsoft\\Edge\\Application\\msedge.exe', 'BraveSoftware\\Brave-Browser\\Application\\brave.exe']
      .flatMap(p => roots.map(r => path.join(r, p))).find(f => fs.existsSync(f));
    return exe ? run(exe, [`--app=${url}`]) : run('cmd', ['/c', 'start', '', url]);
  }
  const bin = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser']
    .flatMap(b => (process.env.PATH ?? '').split(':').map(d => path.join(d, b))).find(f => fs.existsSync(f));
  return bin ? run(bin, [`--app=${url}`]) : run('xdg-open', [url]);
}

/** التشغيل مع بداية الجهاز، في الخلفية وبدون نافذة، عشان التنبيهات */
export function setAutostart(on: boolean, node: string, script: string) {
  const home = os.homedir();
  const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const [file, content] = process.platform === 'darwin'
    ? [path.join(home, 'Library/LaunchAgents/io.github.jabaliov.eldaheeh.plist'),
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>Label</key><string>io.github.jabaliov.eldaheeh</string>
<key>ProgramArguments</key><array><string>${xml(node)}</string><string>${xml(script)}</string><string>--background</string></array>
<key>RunAtLoad</key><true/></dict></plist>\n`]
    : process.platform === 'win32'
      ? [path.join(process.env.APPDATA ?? home, 'Microsoft\\Windows\\Start Menu\\Programs\\Startup\\ElDaheeh.vbs'),
        `CreateObject("WScript.Shell").Run """${node}"" ""${script}"" --background", 0, False\r\n`]
      : [path.join(home, '.config/autostart/eldaheeh.desktop'),
        `[Desktop Entry]\nType=Application\nName=الدحيح\nExec="${node}" "${script}" --background\nX-GNOME-Autostart-enabled=true\n`];
  if (on) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, content); }
  else fs.rmSync(file, { force: true });
}

export function lanAddress(): string {
  for (const list of Object.values(os.networkInterfaces()))
    for (const a of list ?? [])
      if (a.family === 'IPv4' && !a.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)) return a.address;
  return '';
}
