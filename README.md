# CozyDo — 3D Meadow Desktop Workspace for Windows 11

CozyDo replaces **only your Windows desktop background surface** (what you see when minimizing apps or pressing `Win+D`) across **all connected monitors** with a cozy, interactive **3D Meadow**—without altering `explorer.exe`, the Start menu, taskbar, system tray, or your real files.

## Quick Start

Build both the React Three Fiber 3D Meadow frontend and the `.NET 11` Win32 + WebView2 multi-monitor desktop host (and launch immediately):

```powershell
.\build.ps1 -Run
```

Or run the compiled standalone executable directly after building:

```powershell
.\src\CozyDo.Host\bin\Release\net11.0-windows\CozyDo.exe
```

### Hot-Reload Development Mode

```powershell
# Terminal 1: Start Vite dev server on http://localhost:5173
cd src\cozydo-web
npm run dev

# Terminal 2: Launch CozyDo host connected to Vite
dotnet run --project src\CozyDo.Host -- --dev
```

## Controls & Safety Escape Hatches

- **`Win + D`**: Reveals your CozyDo 3D Meadow across every monitor.
- **`Win + Alt + D`** (or **Peek Windows Desktop** button / System Tray menu): Temporarily hides CozyDo so you can peek at your untouched native Windows wallpaper and desktop shortcut icons; press `Win + Alt + D` again to return to your Meadow.
- **System Tray Icon (`CozyDo`)**: Right-click anytime to **Peek Native Windows Desktop**, **Re-anchor Meadow Surfaces**, **Open CozyDo Data Folder** (`%LocalAppData%\CozyDo`), or **Quit CozyDo**.
- **`Esc`**: Blurs active text inputs, or glides the monitor's camera smoothly back out to the full **Meadow Overview**.

## 5-Point Windows 11 Acceptance Checklist

1. **`Win+D` Reveal:** With ordinary apps open, press `Win+D`. CozyDo's 3D Meadow appears immediately across all monitors without showing in the taskbar or `Alt+Tab`.
2. **Focus Without Covering Open Apps:** Keep a half-screen window (like File Explorer) open on one side of a monitor, click **Honey Hill -> Field Notes** on the exposed side, and type. CozyDo receives native keyboard focus while File Explorer stays on top.
3. **Non-Destructive File & Folder Drag-and-Drop:** Drag any local file or folder from File Explorer onto a meadow clearing. CozyDo saves only its absolute path (`dropEffect = 'link'`). Click the saved reference to open it in its default Windows app—your original file never moves.
4. **Normal OS Coexistence:** Open a saved URL, use the Windows Start menu, taskbar, and `Alt+Tab`, then press `Win+D` to return to the Meadow.
5. **Explorer Restart Recovery:** Restart Windows Explorer (`Stop-Process -Name explorer`); CozyDo automatically re-anchors to the new `Progman`/`SHELLDLL_DefView` shell layer and restores its tray icon with all data intact.
