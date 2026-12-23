using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace ExileLedger;

// The card game runs in its own web view, stacked over SSE's in the same
// window. A long pack opening or 3D scene can't hold up SSE, and SSE's work
// can't make the game stutter. Their pages talk only through "cards-link".
sealed partial class TrackerWindow
{
    WebView2? _cards;
    bool _cardsShown;
    // Questions the game asked. Their answers go back to the game's page.
    readonly HashSet<string> _cardAsks = [];

    string CardsPagePath => Path.Combine(Path.GetDirectoryName(_indexPage) ?? "", "cards.html");
    WebView2 FrontView => _cardsShown && _cards is not null ? _cards : _web;

    bool IsCardsPage(string uri) => Uri.TryCreate(uri, UriKind.Absolute, out var source)
        && source.IsFile && SamePath(source.LocalPath, CardsPagePath);
    bool IsOwnPage(string uri) => IsCompanionPage(uri) || IsCardsPage(uri);

    // The game gets artwork, sounds and rewards. Prices, trade, settings and
    // game reading stay with SSE.
    static bool CardsMessageAllowed(string? type) => type is "cards-link" or "window-drag" or "poe2-items"
        or "poe2-card-index" or "poe2-card-alert" or "poe2-card-rewards" or "poe2-raid" or "poe2-pack-art" or "poe2-unique-art"
        or "cards-keep" or "cards-kept";

    async Task StartCardsAsync()
    {
        if (_env is null || _indexPage.Length == 0) return;
        if (_cards is not null)
        {
            // SSE's page started again. The game starts again with it.
            if (_cards.CoreWebView2 is not { } running) return;
            ShowCards(false);
            _cardAsks.Clear();
            running.Reload();
            return;
        }
        var view = _cards = new WebView2
        {
            Dock = DockStyle.Fill,
            Visible = false,
            DefaultBackgroundColor = Color.FromArgb(12, 10, 8),
        };
        Controls.Add(view);
        view.SendToBack();
        try
        {
            await view.EnsureCoreWebView2Async(_env);
            if (IsDisposed || Disposing || _cards != view) return;
            var core = view.CoreWebView2;
            view.ZoomFactor = _web.ZoomFactor;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.IsWebMessageEnabled = true;
            core.DownloadStarting += (_, ev) => ev.Handled = true;
            core.NavigationStarting += (_, ev) => ev.Cancel = !IsCardsPage(ev.Uri);
            core.NewWindowRequested += (_, ev) =>
            {
                ev.Handled = true;
                if (!BetaAccess) OpenTradeUrl(ev.Uri);
            };
            core.ProcessFailed += (_, ev) =>
            {
                // Only the game stopped. Step aside, start it again and let SSE
                // send it everything once more. The collection is on disk.
                if (ev.ProcessFailedKind != CoreWebView2ProcessFailedKind.RenderProcessExited) return;
                BeginInvoke(() =>
                {
                    if (_cards != view) return;
                    ShowCards(false);
                    _cardAsks.Clear();
                    core.Reload();
                });
            };
            core.WebMessageReceived += OnWebMessage;
            await core.AddScriptToExecuteOnDocumentCreatedAsync(CompanionStartupScript());
            core.Navigate(new Uri(CardsPagePath).AbsoluteUri);
        }
        catch (Exception) when (_cards != view || IsDisposed || Disposing)
        {
            // It was switched off or closed while it started.
        }
        catch (Exception)
        {
            StopCards();
            PushJson(new { type = "cards-link", msg = new { failed = true } });
        }
    }

    void StopCards()
    {
        if (_cards is not { } view) return;
        ShowCards(false);
        _cards = null;
        _cardAsks.Clear();
        Controls.Remove(view);
        view.Dispose();
    }

    // Let the game draw behind SSE first, so it never appears half finished.
    void PrepareCards()
    {
        if (_cards is null || _cardsShown) return;
        _cards.SendToBack();
        _cards.Visible = !_renderingParked;
    }

    void ShowCards(bool show)
    {
        if (_cards is null) { _cardsShown = false; return; }
        var focused = FrontView.ContainsFocus;
        _cardsShown = show;
        if (show)
        {
            _cards.Visible = !_renderingParked;
            _cards.BringToFront();
        }
        else
        {
            _cards.SendToBack();
            _cards.Visible = false;
        }
        if (focused) FrontView.Focus();
    }

    void PostToCards(string json)
    {
        if (_cards?.CoreWebView2 is { } core) core.PostWebMessageAsJson(json);
    }

    // True when the message was part of the connection and is dealt with.
    bool HandleCardsMessage(string? type, string? id, JsonElement root, bool fromCards, string json)
    {
        if (type == "cards-keep")
        {
            var cards = root.GetProperty("json").GetString() ?? "";
            _ = Task.Run(() => CardResetBackup.Keep(AppDataDir(), cards));
            return true;
        }
        if (type == "cards-kept")
        {
            if (fromCards && id is not null) _cardAsks.Add(id);
            var kept = CardResetBackup.ReadKept(AppDataDir());
            Reply(id ?? "", kept is not null, kept is null ? 404 : 200, kept ?? "{\"error\":\"No card file\"}");
            return true;
        }
        if (fromCards)
        {
            if (type == "cards-link")
            {
                _web.CoreWebView2?.PostWebMessageAsJson(json);
                return true;
            }
            if (id is not null) _cardAsks.Add(id);
            return false;
        }
        switch (type)
        {
            case "cards-link":
                PostToCards(json);
                return true;
            case "cards-start":
                BeginInvoke(async () => await StartCardsAsync());
                return true;
            case "cards-stop":
                BeginInvoke(StopCards);
                return true;
            case "cards-view":
                var show = root.TryGetProperty("visible", out var visible) && visible.ValueKind == JsonValueKind.True;
                var prepare = root.TryGetProperty("prepare", out var early) && early.ValueKind == JsonValueKind.True;
                BeginInvoke(() => { if (prepare) PrepareCards(); else ShowCards(show); });
                return true;
            case "cards-backup":
                try
                {
                    var folder = Path.Combine(AppDataDir(), "card-backups");
                    Directory.CreateDirectory(folder);
                    var backup = CardResetBackup.Save(folder, root.GetProperty("json").GetString() ?? "");
                    Reply(id ?? "", true, 200, JsonSerializer.Serialize(new { name = backup.Name }));
                }
                catch (Exception)
                {
                    Reply(id ?? "", false, 500, "{\"error\":\"The card backup could not be saved\"}");
                }
                return true;
            default:
                return false;
        }
    }
}
