using System.Net;
using System.Net.Http;
using System.Text.Json;

namespace ExileLedger;

// Only the trade2 routes use this gate. The desktop bridge and its continuations
// run on the UI thread. Never block that thread while waiting for a response.
internal sealed class Poe2TradeGate
{
    static readonly string[] Routes = ["search", "fetch", "exchange", "data"];
    readonly Func<DateTimeOffset> clock;
    readonly Func<TimeSpan, CancellationToken, Task> delay;
    readonly SemaphoreSlim sending = new(1, 1);
    readonly Dictionary<string, string> policies = new();
    readonly Dictionary<(string Policy, string Rule, int Period, int Cap), UsageWindow> windows = new();

    // The server can report many hits from other clients at once. Keep one
    // timestamp per observation so a counter can't stall the UI thread.
    sealed class UsageWindow
    {
        readonly Queue<(DateTimeOffset At, int Hits)> samples = new();
        public int Count { get; private set; }

        public void Record(DateTimeOffset now, int hits = 1)
        {
            hits = Math.Min(hits, int.MaxValue - Count);
            if (hits <= 0) return;
            samples.Enqueue((now, hits));
            Count += hits;
        }

        public DateTimeOffset? ReadyAt(DateTimeOffset now, TimeSpan lifetime, int cap)
        {
            while (samples.TryPeek(out var first) && first.At + lifetime <= now)
                Count -= samples.Dequeue().Hits;
            var remaining = Count;
            if (remaining < cap) return null;
            foreach (var sample in samples)
            {
                remaining -= sample.Hits;
                if (remaining < cap) return sample.At + lifetime;
            }
            return null;
        }
    }
    DateTimeOffset penaltyUntil, nextSend, nextOverlaySearch;
    Check? lastOverlaySearch;
    string penaltyRoute = "search";
    TaskCompletionSource? idle;
    readonly HashSet<Check> active = new();
    int foreground;

    internal Poe2TradeGate(Func<DateTimeOffset>? clock = null, Func<TimeSpan, CancellationToken, Task>? delay = null)
    {
        this.clock = clock ?? (() => DateTimeOffset.UtcNow);
        this.delay = delay ?? Task.Delay;
    }

    internal static string? Route(string url)
    {
        const string prefix = "https://www.pathofexile.com/api/trade2/";
        if (!url.StartsWith(prefix, StringComparison.Ordinal)) return null;
        return url[prefix.Length..].Split('/', 2)[0];
    }

    // A foreground price check owns priority across search, fetches and fallbacks.
    // Its lifetime is shorter than the WebView timeout so abandoned work cannot
    // wake up after a cooldown and consume more slots.
    internal sealed class Check : IDisposable
    {
        readonly Poe2TradeGate gate;
        readonly CancellationTokenSource budget;
        internal bool Background { get; }
        internal bool CardPrice { get; init; }
        internal bool Overlay { get; init; }
        internal bool Deferred { get; set; }
        // Every listing was read and none had a price a card can use.
        internal bool Unpriced { get; set; }
        internal Action<string>? Progress { get; set; }
        internal CancellationToken Token => budget.Token;

        internal Check(Poe2TradeGate gate, bool background, int seconds)
        {
            this.gate = gate;
            Background = background;
            budget = new(TimeSpan.FromSeconds(seconds));
            gate.active.Add(this);
            if (!background && ++gate.foreground == 1)
                gate.idle = new(TaskCreationOptions.RunContinuationsAsynchronously);
        }

        internal void Cancel() => budget.Cancel();

        public void Dispose()
        {
            if (!gate.active.Remove(this)) return;
            if (gate.lastOverlaySearch == this) gate.lastOverlaySearch = null;
            budget.Dispose();
            if (!Background && --gate.foreground == 0)
            {
                gate.idle!.TrySetResult();
                gate.idle = null;
            }
        }
    }

    internal Check BeginCheck(bool background, int seconds = 40, bool cardPrice = false, bool overlay = false) =>
        new(this, background, seconds) { CardPrice = background || cardPrice, Overlay = overlay && !background && !cardPrice };

    internal const int ListingTarget = 10;

    // Cache compact prices only. A rare's generated name isn't part of its
    // search. League and the actual POST body are the server's query identity.
    internal sealed class ListingCache<T>(Func<DateTimeOffset> clock)
    {
        internal sealed record Page(string League, string Body, string QueryId, string[] Ids,
            int Total, IReadOnlyList<T> Rows, DateTimeOffset At);
        readonly List<Page> pages = new();
        static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(1);

        public Page? Find(string league, string body, string[]? ids = null)
        {
            var now = clock();
            pages.RemoveAll(p => now < p.At || now - p.At >= Lifetime);
            return pages.FindLast(p => p.League == league &&
                (ids == null ? p.Body == body : p.Ids.SequenceEqual(ids)));
        }

        public void Remember(Page page)
        {
            if (page.Total <= 0 || page.QueryId.Length == 0 ||
                page.Ids.Length != Math.Min(ListingTarget, page.Total) ||
                page.Rows.Count != page.Ids.Length) return;
            pages.RemoveAll(p => p.League == page.League && p.Body == page.Body);
            if (pages.Count >= 32) pages.RemoveAt(0);
            pages.Add(page);
        }
    }

    internal static bool StopAfterBatch(string fetchRoot, Check? check, IEnumerable<string> currencies)
    {
        if (Route(fetchRoot) != "fetch") return false;
        // The overlay always stops after the first batch, even if listings sold.
        if (check?.Overlay == true) return true;
        if (check?.CardPrice != true) return currencies.Any();
        return CardCurrency(currencies);
    }

    static bool CardCurrency(IEnumerable<string> currencies) =>
        currencies.Any(c => c.StartsWith("divine", StringComparison.OrdinalIgnoreCase) ||
            c.StartsWith("exalt", StringComparison.OrdinalIgnoreCase) ||
            c.StartsWith("chaos", StringComparison.OrdinalIgnoreCase) ||
            c.Equals("mirror", StringComparison.OrdinalIgnoreCase));

    // A failed or partial read proves nothing, so the card is tried again.
    internal static bool NoCardPrice(Check? check, int wanted, int read, bool listed, IEnumerable<string> currencies) =>
        check?.CardPrice == true && wanted > 0 && read == wanted && listed && !CardCurrency(currencies);

    // A listing sold since the search comes back as null.
    internal static (int Read, bool Listed) CountListings(string json)
    {
        using var page = JsonDocument.Parse(json);
        if (page.RootElement.ValueKind != JsonValueKind.Object ||
            !page.RootElement.TryGetProperty("result", out var rows) || rows.ValueKind != JsonValueKind.Array) return (0, false);
        return (rows.GetArrayLength(), rows.EnumerateArray().Any(row => row.ValueKind == JsonValueKind.Object &&
            row.TryGetProperty("listing", out var listing) && listing.ValueKind == JsonValueKind.Object));
    }

    internal void CancelChecks()
    {
        foreach (var check in active.ToArray()) check.Cancel();
    }

    string Policy(string route) => policies.GetValueOrDefault(route, route);

    DateTimeOffset Ready(string policy, DateTimeOffset now, bool reserveManual)
    {
        var ready = penaltyUntil;
        // Keep the existing safety margin even though the overlay needs only one fetch.
        var reserve = reserveManual
            ? (policy == Policy("fetch") ? 2 : 0) + (policy == Policy("search") ? 1 : 0)
            : 0;
        foreach (var (key, hits) in windows)
        {
            if (key.Policy != policy) continue;
            var lifetime = TimeSpan.FromSeconds(key.Period + 2d);
            var cap = Math.Max(1, key.Cap - reserve);
            if (hits.ReadyAt(now, lifetime, cap) is { } expires && expires > ready) ready = expires;
        }
        return ready;
    }

    internal (int WaitMs, bool Limited, string Route, int Hits, int Max, int Window, long CardReadyAt, long ListingReadyAt) Status()
    {
        var now = clock();
        var route = penaltyUntil > now ? penaltyRoute : "search";
        var ready = Ready(Policy(route), now, false);
        foreach (var other in Routes)
        {
            var until = Ready(Policy(other), now, false);
            if (until > ready) (route, ready) = (other, until);
        }
        var wait = (int)Math.Clamp(Math.Ceiling((ready - now).TotalMilliseconds), 0, int.MaxValue);
        int used = 0, max = 0, period = 0;
        foreach (var (key, hits) in windows)
        {
            if (key.Policy != Policy(route) || (max > 0 && (long)hits.Count * max <= (long)used * key.Cap)) continue;
            (used, max, period) = (hits.Count, key.Cap, key.Period);
        }
        // Let the Cards queue sleep before starting another search if it
        // couldn't fetch the results without taking the manual slot.
        var cardReady = Math.Max(Ready(Policy("search"), now, true).ToUnixTimeMilliseconds(),
            Ready(Policy("fetch"), now, true).ToUnixTimeMilliseconds());
        // A separate exchange or catalog window doesn't block an item search.
        // Ready still includes server penalties and any shared policies.
        var listingReady = Math.Max(Ready(Policy("search"), now, false).ToUnixTimeMilliseconds(),
            Ready(Policy("fetch"), now, false).ToUnixTimeMilliseconds());
        return (wait, penaltyUntil > now, route, used, max, period, Math.Max(0, cardReady), Math.Max(0, listingReady));
    }

    internal async Task<HttpResponseMessage?> SendAsync(string route, Check? check,
        Func<CancellationToken, Task<HttpResponseMessage>> send)
    {
        var background = check?.Background == true;
        var token = check?.Token ?? CancellationToken.None;
        var report = check?.Progress;
        if (sending.CurrentCount == 0) report?.Invoke("queue");
        while (true)
        {
            if (background && idle is { } busy) await busy.Task.WaitAsync(token);
            await sending.WaitAsync(token);
            TimeSpan pause;
            try
            {
                if (background && foreground > 0) continue;
                token.ThrowIfCancellationRequested();
                var now = clock();
                var policy = Policy(route);
                var ready = Ready(policy, now, background);
                if (route == "search" && check?.Overlay == true && nextOverlaySearch > ready)
                    ready = nextOverlaySearch;
                // Return available offers on a long wait. Do not retry a 429.
                if (penaltyUntil > now || ready > now.AddSeconds(3))
                {
                    if (check != null) check.Deferred = true;
                    return null;
                }
                // The search already waited for the preceding send. Only its own
                // first fetch can follow immediately, on a confirmed separate
                // budget with spare capacity. Never shorten a server wait.
                var independentFetch = route == "fetch" && check != null && lastOverlaySearch == check
                    && policies.TryGetValue("search", out var searchPolicy)
                    && policies.TryGetValue("fetch", out var fetchPolicy) && searchPolicy != fetchPolicy
                    && windows.Keys.Any(k => k.Policy == fetchPolicy)
                    && Ready(fetchPolicy, now, reserveManual:true) <= now;
                pause = (independentFetch || ready > nextSend ? ready : nextSend) - now;
                if (pause <= TimeSpan.Zero)
                {
                    // Preserve the previous search cadence even with one fewer fetch.
                    if (route == "search" && check?.Overlay == true)
                        nextOverlaySearch = now.AddMilliseconds(1500);
                    lastOverlaySearch = null;
                    var learned = false;
                    foreach (var (key, hits) in windows)
                    {
                        if (key.Policy != policy) continue;
                        hits.Record(now);
                        learned = true;
                    }
                    // Pace individual HTTP requests even before rules arrive.
                    nextSend = now.AddMilliseconds(learned ? 500 : 1000);
                    report?.Invoke(route);
                    var response = await send(token);
                    Observe(route, response, clock());
                    if (check?.Overlay == true && response.IsSuccessStatusCode && windows.Keys.Any(k => k.Policy == Policy(route)))
                    {
                        // Apply newly learned pacing to this response as well.
                        if (!learned) nextSend = now.AddMilliseconds(500);
                        if (route == "search") lastOverlaySearch = check;
                    }
                    return response;
                }
            }
            finally { sending.Release(); }
            // Never hold the send lock while a background request sleeps.
            report?.Invoke("queue");
            await delay(pause, token);
        }
    }

    void Observe(string route, HttpResponseMessage response, DateTimeOffset now)
    {
        string[] Header(string name) => response.Headers.TryGetValues(name, out var values)
            ? string.Join(",", values).Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            : [];
        var previousPolicy = Policy(route);
        if (Header("X-Rate-Limit-Policy").FirstOrDefault() is { } policy) policies[route] = policy;
        var currentPolicy = Policy(route);
        if (currentPolicy != previousPolicy)
        {
            // A route's first response may identify a policy already used by another route.
            foreach (var (key, hits) in windows)
                if (key.Policy == currentPolicy) hits.Record(now);
        }
        var retry = response.Headers.RetryAfter;
        var wait = retry?.Delta ?? (retry?.Date - now) ?? TimeSpan.Zero;
        foreach (var rule in Header("X-Rate-Limit-Rules"))
        {
            var limits = Header("X-Rate-Limit-" + rule);
            var states = Header("X-Rate-Limit-" + rule + "-State");
            for (int i = 0; i < limits.Length; i++)
            {
                var limit = limits[i].Split(':');
                if (limit.Length < 2 || !int.TryParse(limit[0], out var cap) || cap <= 0 ||
                    !int.TryParse(limit[1], out var period) || period <= 0) continue;
                var key = (Policy: currentPolicy, Rule: rule.ToLowerInvariant(), Period: period, Cap: cap);
                if (!windows.TryGetValue(key, out var hits))
                {
                    // A changed cap supersedes the old one for the same rule and period.
                    var old = windows.Keys.FirstOrDefault(k => k.Policy == key.Policy && k.Rule == key.Rule && k.Period == period);
                    if (!windows.Remove(old, out hits))
                    {
                        hits = new();
                        hits.Record(now);
                    }
                    windows[key] = hits;
                }
                if (i >= states.Length) continue;
                var state = states[i].Split(':');
                if (state.Length >= 3 && int.TryParse(state[2], out var seconds) && seconds > wait.TotalSeconds)
                    wait = TimeSpan.FromSeconds(seconds);
                if (state.Length < 2 || !int.TryParse(state[1], out var interval) || interval != period ||
                    !int.TryParse(state[0], out var used)) continue;
                // Other clients can consume quota. Their timestamps are unknown.
                if (used > hits.Count) hits.Record(now, Math.Min(used, cap) - hits.Count);
            }
        }
        if (response.StatusCode == HttpStatusCode.TooManyRequests && wait <= TimeSpan.Zero)
            wait = TimeSpan.FromMinutes(1);
        if (wait > TimeSpan.Zero)
        {
            penaltyRoute = route;
            penaltyUntil = now + wait + TimeSpan.FromSeconds(1);
        }
    }
}
