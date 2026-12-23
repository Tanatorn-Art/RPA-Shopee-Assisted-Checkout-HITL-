import { exec } from 'node:child_process';

export class Notifier {
  async alertHumanCheck(sound: boolean, desktopNotification: boolean): Promise<void> {
    if (sound) {
      this.playBeep(2);
    }
    if (desktopNotification) {
      this.sendDesktopNotification(
        'Shopee HITL — ต้องการการยืนยันตัวตน',
        'กรุณากดยืนยันตัวตน (CAPTCHA/Verification) บนหน้าจอเบราว์เซอร์'
      );
    }
  }

  async alertSuccess(sound: boolean, desktopNotification: boolean, message: string): Promise<void> {
    if (sound) {
      this.playBeep(1);
    }
    if (desktopNotification) {
      this.sendDesktopNotification('Shopee HITL — สำเร็จ', message);
    }
  }

  private playBeep(count: number): void {
    // Terminal bell fallback
    process.stdout.write('\x07');

    if (process.platform === 'win32') {
      const beeps = Array.from({ length: count }, () => '[console]::beep(880,220)').join('; Start-Sleep -Milliseconds 120; ');
      exec(`powershell -NoProfile -Command "${beeps}"`, () => {});
    }
  }

  private sendDesktopNotification(title: string, message: string): void {
    if (process.platform === 'win32') {
      const safeTitle = title.replace(/'/g, "''");
      const safeMsg = message.replace(/'/g, "''");
      const psScript = `
        Add-Type -AssemblyName System.Windows.Forms;
        $n = New-Object System.Windows.Forms.NotifyIcon;
        $n.Icon = [System.Drawing.SystemIcons]::Information;
        $n.Visible = $true;
        $n.ShowBalloonTip(5000, '${safeTitle}', '${safeMsg}', [System.Windows.Forms.ToolTipIcon]::Info);
        Start-Sleep -Seconds 5;
        $n.Dispose();
      `.replace(/\n/g, ' ');
      exec(`powershell -NoProfile -Command "${psScript}"`, () => {});
    }
  }
}
