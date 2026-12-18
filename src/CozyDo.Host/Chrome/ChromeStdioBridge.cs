using System.Buffers.Binary;
using System.IO.Pipes;
using System.Text;
using System.Text.Json;
using CozyDo.Host.Native;
using Microsoft.Win32.SafeHandles;

namespace CozyDo.Host.Chrome;

/// <summary>
/// Lightweight Native Messaging stdio relay invoked when Chrome launches CozyDo.exe with
/// "chrome-extension://..." (or "--chrome-bridge"). Bridges Chrome's 4-byte length-prefixed
/// stdin/stdout JSON frames to CozyDo's running desktop host over a local Named Pipe without
/// flashing a console window.
/// </summary>
internal static class ChromeStdioBridge
{
    private const int MaxNativeMessageBytes = 1024 * 1024; // Chrome's 1 MB Native Messaging limit
    private static readonly UTF8Encoding Utf8NoBom = new(encoderShouldEmitUTF8Identifier: false);

    public static bool IsNativeMessagingInvocation(string[] args)
    {
        foreach (string arg in args)
        {
            if (arg.StartsWith("chrome-extension://", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(arg, "--chrome-bridge", StringComparison.OrdinalIgnoreCase))
            {
                return true;
            }
        }
        return false;
    }

    public static int Run(string[] args)
    {
        try
        {
            RunAsync(args).GetAwaiter().GetResult();
            return 0;
        }
        catch
        {
            return 1;
        }
    }

    private static async Task RunAsync(string[] args)
    {
        using var cts = new CancellationTokenSource();
        using Stream? stdin = OpenRawStdStream(isInput: true);
        using Stream? stdout = OpenRawStdStream(isInput: false);

        if (stdin is null || stdout is null)
        {
            return;
        }

        using var stdoutLock = new SemaphoreSlim(1, 1);
        using var pipeLock = new SemaphoreSlim(1, 1);

        NamedPipeClientStream? activePipe = null;
        StreamWriter? activePipeWriter = null;
        string? latestHelloJson = null;

        async Task WriteToChromeAsync(string json)
        {
            byte[] payload = Utf8NoBom.GetBytes(json);
            if (payload.Length == 0 || payload.Length > MaxNativeMessageBytes) return;

            byte[] header = new byte[4];
            BinaryPrimitives.WriteInt32LittleEndian(header, payload.Length);

            await stdoutLock.WaitAsync(cts.Token).ConfigureAwait(false);
            try
            {
                await stdout.WriteAsync(header, cts.Token).ConfigureAwait(false);
                await stdout.WriteAsync(payload, cts.Token).ConfigureAwait(false);
                await stdout.FlushAsync(cts.Token).ConfigureAwait(false);
            }
            finally
            {
                stdoutLock.Release();
            }
        }

        async Task<bool> ForwardToHostPipeAsync(string lineJson)
        {
            await pipeLock.WaitAsync(cts.Token).ConfigureAwait(false);
            try
            {
                if (activePipeWriter is not null && activePipe is { IsConnected: true })
                {
                    await activePipeWriter.WriteLineAsync(lineJson).ConfigureAwait(false);
                    return true;
                }
                return false;
            }
            catch
            {
                return false;
            }
            finally
            {
                pipeLock.Release();
            }
        }

        // Background task: continuously maintain connection to CozyDo's Named Pipe server
        // so that even if Chrome starts before CozyDo (or CozyDo restarts), they sync automatically.
        var pipeLoopTask = Task.Run(async () =>
        {
            while (!cts.IsCancellationRequested)
            {
                NamedPipeClientStream? client = null;
                try
                {
                    client = new NamedPipeClientStream(
                        ".",
                        NativeMessagingRegistrar.PipeName,
                        PipeDirection.InOut,
                        PipeOptions.Asynchronous);

                    await client.ConnectAsync(1500, cts.Token).ConfigureAwait(false);

                    using var reader = new StreamReader(client, Utf8NoBom, detectEncodingFromByteOrderMarks: false, bufferSize: 16384, leaveOpen: true);
                    using var writer = new StreamWriter(client, Utf8NoBom, bufferSize: 16384, leaveOpen: true) { AutoFlush = true };

                    await pipeLock.WaitAsync(cts.Token).ConfigureAwait(false);
                    try
                    {
                        activePipe = client;
                        activePipeWriter = writer;
                    }
                    finally
                    {
                        pipeLock.Release();
                    }

                    await WriteToChromeAsync("{\"type\":\"host.status\",\"hostConnected\":true}").ConfigureAwait(false);

                    if (!string.IsNullOrWhiteSpace(latestHelloJson))
                    {
                        await ForwardToHostPipeAsync(latestHelloJson).ConfigureAwait(false);
                    }

                    while (!cts.IsCancellationRequested && client.IsConnected)
                    {
                        string? line = await reader.ReadLineAsync(cts.Token).ConfigureAwait(false);
                        if (line is null) break;
                        if (!string.IsNullOrWhiteSpace(line))
                        {
                            await WriteToChromeAsync(line).ConfigureAwait(false);
                        }
                    }
                }
                catch (OperationCanceledException)
                {
                    break;
                }
                catch
                {
                    // CozyDo desktop host is not running yet; retry quietly
                }
                finally
                {
                    bool wasConnected = false;
                    await pipeLock.WaitAsync().ConfigureAwait(false);
                    try
                    {
                        if (activePipe is not null)
                        {
                            wasConnected = true;
                            activePipe = null;
                            activePipeWriter = null;
                        }
                    }
                    finally
                    {
                        pipeLock.Release();
                    }

                    client?.Dispose();

                    if (wasConnected && !cts.IsCancellationRequested)
                    {
                        try
                        {
                            await WriteToChromeAsync("{\"type\":\"host.status\",\"hostConnected\":false}").ConfigureAwait(false);
                        }
                        catch
                        {
                            // stdout closed
                        }
                    }
                }

                if (!cts.IsCancellationRequested)
                {
                    try
                    {
                        await Task.Delay(1800, cts.Token).ConfigureAwait(false);
                    }
                    catch (OperationCanceledException)
                    {
                        break;
                    }
                }
            }
        }, cts.Token);

        // Foreground loop: read Chrome's 4-byte length-prefixed stdin messages until Chrome closes the port
        byte[] lenBuf = new byte[4];
        try
        {
            while (!cts.IsCancellationRequested)
            {
                bool gotHeader = await ReadExactAsync(stdin, lenBuf, cts.Token).ConfigureAwait(false);
                if (!gotHeader)
                {
                    // Chrome closed stdin -> terminate bridge cleanly
                    break;
                }

                int msgLen = BinaryPrimitives.ReadInt32LittleEndian(lenBuf);
                if (msgLen <= 0 || msgLen > 8 * 1024 * 1024)
                {
                    break;
                }

                byte[] payload = new byte[msgLen];
                bool gotBody = await ReadExactAsync(stdin, payload, cts.Token).ConfigureAwait(false);
                if (!gotBody) break;

                string rawJson = Utf8NoBom.GetString(payload);
                // Compact to single-line JSON for newline-delimited Named Pipe framing
                string singleLineJson = CompactSingleLineJson(rawJson, out string? msgType);

                if (msgType is "ext.hello" or "ext.windows")
                {
                    latestHelloJson = singleLineJson;
                }

                if (msgType == "ext.ping")
                {
                    bool pipeUp = activePipe is { IsConnected: true };
                    await WriteToChromeAsync(pipeUp
                        ? "{\"type\":\"host.pong\",\"hostConnected\":true}"
                        : "{\"type\":\"host.pong\",\"hostConnected\":false}").ConfigureAwait(false);
                    continue;
                }

                bool sent = await ForwardToHostPipeAsync(singleLineJson).ConfigureAwait(false);
                if (!sent && msgType == "ext.hello")
                {
                    await WriteToChromeAsync("{\"type\":\"host.status\",\"hostConnected\":false}").ConfigureAwait(false);
                }
            }
        }
        finally
        {
            cts.Cancel();
            try
            {
                await pipeLoopTask.ConfigureAwait(false);
            }
            catch
            {
                // Ignore shutdown cancellation
            }
        }
    }

    private static Stream? OpenRawStdStream(bool isInput)
    {
        IntPtr handle = Win32Interop.GetStdHandle(isInput ? Win32Interop.STD_INPUT_HANDLE : Win32Interop.STD_OUTPUT_HANDLE);
        if (handle != IntPtr.Zero && handle != new IntPtr(-1))
        {
            var safeHandle = new SafeFileHandle(handle, ownsHandle: false);
            if (!safeHandle.IsInvalid)
            {
                try
                {
                    return new FileStream(
                        safeHandle,
                        isInput ? FileAccess.Read : FileAccess.Write,
                        bufferSize: 16384,
                        isAsync: false);
                }
                catch
                {
                    // Fall back to managed Console stream
                }
            }
        }

        Stream fallback = isInput ? Console.OpenStandardInput() : Console.OpenStandardOutput();
        return ReferenceEquals(fallback, Stream.Null) ? null : fallback;
    }

    private static async Task<bool> ReadExactAsync(Stream stream, byte[] buffer, CancellationToken ct)
    {
        int offset = 0;
        while (offset < buffer.Length)
        {
            int read = await stream.ReadAsync(buffer.AsMemory(offset, buffer.Length - offset), ct).ConfigureAwait(false);
            if (read <= 0)
            {
                return false;
            }
            offset += read;
        }
        return true;
    }

    private static string CompactSingleLineJson(string rawJson, out string? messageType)
    {
        messageType = null;
        try
        {
            using var doc = JsonDocument.Parse(rawJson);
            if (doc.RootElement.ValueKind == JsonValueKind.Object &&
                doc.RootElement.TryGetProperty("type", out var t) &&
                t.ValueKind == JsonValueKind.String)
            {
                messageType = t.GetString();
            }
            return JsonSerializer.Serialize(doc.RootElement);
        }
        catch
        {
            return rawJson.Replace("\r", " ").Replace("\n", " ");
        }
    }
}
